// Checks the digital signatures inside a PDF. Runs in the browser and under `node --test`.
//
// What is proven: the signed bytes are unchanged, the signer's key made the signature, and the
// certificate chain links to one of the given trust anchors. NOT checked: revocation.
import { pkijs, asn1js } from '../../libs/pkijs.bundle.mjs';
import ccaRoots from './cca-roots.mjs';

const OID = {
  signingTime: '1.2.840.113549.1.9.5',
  messageDigest: '1.2.840.113549.1.9.4',
  basicConstraints: '2.5.29.19',
  keyUsage: '2.5.29.15',
  signedData: '1.2.840.113549.1.7.2',
};
const NAMES = { '2.5.4.3': 'CN', '2.5.4.10': 'O', '2.5.4.11': 'OU', '2.5.4.6': 'C' };
const HASHES = { '1.3.14.3.2.26': 'SHA-1', '2.16.840.1.101.3.4.2.1': 'SHA-256', '2.16.840.1.101.3.4.2.2': 'SHA-384', '2.16.840.1.101.3.4.2.3': 'SHA-512' };
const MAX_SIGNATURES = 10;
const MAX_CHAIN = 8;

const subtle = () => globalThis.crypto.subtle;
const latin1 = (bytes) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return s;
};
const bytesEqual = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const fromBase64 = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const buffer = (u8) => u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);

function parseCertificate(der) {
  const asn = asn1js.fromBER(buffer(der));
  if (asn.offset === -1) throw new Error('Unreadable certificate.');
  return new pkijs.Certificate({ schema: asn.result });
}

const encoded = (cert) => new Uint8Array(cert.toSchema().toBER(false));
const nameDer = (name) => new Uint8Array(name.toSchema().toBER(false));
const sameName = (a, b) => bytesEqual(nameDer(a), nameDer(b));

export function describeName(name) {
  const parts = {};
  for (const t of name.typesAndValues) {
    const key = NAMES[t.type];
    if (key && !parts[key]) parts[key] = String(t.value.valueBlock.value || '');
  }
  return parts.CN || parts.OU || parts.O || 'Unnamed';
}

// First byte of the Key Usage bits, or null when the certificate does not restrict its use.
function keyUsageBits(cert) {
  const usage = (cert.extensions || []).find((e) => e.extnID === OID.keyUsage);
  if (!usage) return null;
  const value = usage.parsedValue?.valueBlock;
  return value ? new Uint8Array(value.valueHexView || value.valueHex)[0] || 0 : 0;
}

// A certificate may only issue other certificates if it says it is a CA. Without this check
// anyone holding an ordinary certificate could mint "trusted" signers.
function isCa(cert) {
  const ext = (cert.extensions || []).find((e) => e.extnID === OID.basicConstraints);
  if (!ext || !ext.parsedValue || ext.parsedValue.cA !== true) return false;
  const bits = keyUsageBits(cert);
  return bits === null || !!(bits & 0x04); // keyCertSign
}

// digitalSignature or nonRepudiation. An encryption-only certificate must not vouch for a document.
function allowsSigning(cert) {
  const bits = keyUsageBits(cert);
  return bits === null || !!(bits & 0xc0);
}

function pathLengthAllows(cert, casBelow) {
  const ext = cert.extensions.find((e) => e.extnID === OID.basicConstraints);
  const limit = ext.parsedValue.pathLenConstraint;
  if (limit === undefined) return true;
  const n = typeof limit === 'number' ? limit : limit.valueBlock.valueDec;
  return casBelow <= n;
}

const validAt = (cert, when) => when >= cert.notBefore.value && when <= cert.notAfter.value;

async function issuedBy(child, issuer) {
  if (!sameName(child.issuer, issuer.subject)) return false;
  try { return await child.verify(issuer); } catch { return false; }
}

async function buildChain(signer, embedded, anchors) {
  const chain = [signer];
  let current = signer;
  for (let depth = 0; depth < MAX_CHAIN; depth++) {
    // The certificate itself may already be an anchor.
    if (anchors.some((a) => bytesEqual(encoded(a), encoded(current)))) return { chain, trusted: true };
    for (const anchor of anchors) {
      if (await issuedBy(current, anchor)) { chain.push(anchor); return { chain, trusted: true }; }
    }
    let parent = null;
    for (const candidate of embedded) {
      if (chain.includes(candidate) || !isCa(candidate) || !pathLengthAllows(candidate, chain.length - 1)) continue;
      if (await issuedBy(current, candidate)) { parent = candidate; break; }
    }
    if (!parent) return { chain, trusted: false };
    chain.push(parent);
    current = parent;
  }
  return { chain, trusted: false };
}

// Every /ByteRange whose gap is exactly one hex string. That gap is the signature itself, so
// requiring it to be nothing but hex stops extra content hiding inside the unsigned hole.
export function findSignatures(bytes) {
  const text = latin1(bytes);
  const out = [];
  const re = /\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/g;
  let m;
  while ((m = re.exec(text)) && out.length < MAX_SIGNATURES) {
    const [a, b, c, d] = m.slice(1, 5).map(Number);
    if (!(a === 0 && b > 0 && c > b && d >= 0 && c + d <= bytes.length)) continue;
    const gap = text.slice(b, c);
    if (gap[0] !== '<' || gap[gap.length - 1] !== '>' || !/^[0-9A-Fa-f\s]+$/.test(gap.slice(1, -1))) continue;
    let hex = gap.slice(1, -1).replace(/\s+/g, '');
    if (hex.length % 2) hex += '0';
    const contents = new Uint8Array(hex.length / 2);
    for (let i = 0; i < contents.length; i++) contents[i] = parseInt(hex.substr(i * 2, 2), 16);
    const end = c + d;
    out.push({ b, c, end, contents, coversWholeFile: /^[\s\0]*$/.test(text.slice(end)) });
  }
  return out.sort((x, y) => x.end - y.end);
}

function attribute(signerInfo, type) {
  return signerInfo.signedAttrs?.attributes.find((a) => a.type === type)?.values[0];
}

function findSigner(signedData, signerInfo, certs) {
  const sid = signerInfo.sid;
  if (sid && sid.serialNumber) {
    return certs.find((c) => bytesEqual(new Uint8Array(c.serialNumber.valueBlock.valueHexView), new Uint8Array(sid.serialNumber.valueBlock.valueHexView)) && sameName(c.issuer, sid.issuer));
  }
  return certs.length === 1 ? certs[0] : undefined;
}

async function checkOne(bytes, sig, anchors) {
  const result = { coversWholeFile: sig.coversWholeFile, integrity: false, signatureValid: false, trusted: false, validWhenSigned: false, usageAllowsSigning: false, signer: null, issuer: null, chain: [], signingTime: null, expiredNow: false, error: null };
  const asn = asn1js.fromBER(buffer(sig.contents));
  if (asn.offset === -1) throw new Error('The signature block could not be read.');
  const info = new pkijs.ContentInfo({ schema: asn.result });
  if (info.contentType !== OID.signedData) throw new Error('Unsupported signature format.');
  const signedData = new pkijs.SignedData({ schema: info.content });
  const signerInfo = signedData.signerInfos[0];
  if (!signerInfo) throw new Error('The signature has no signer.');

  const signedBytes = new Uint8Array(sig.b + (sig.end - sig.c));
  signedBytes.set(bytes.subarray(0, sig.b), 0);
  signedBytes.set(bytes.subarray(sig.c, sig.end), sig.b);

  const hashName = HASHES[signerInfo.digestAlgorithm.algorithmId];
  if (!hashName) throw new Error('This signature uses a hash method that cannot be checked here.');

  // adbe.pkcs7.sha1 signs a SHA-1 of the file; the usual detached form signs the bytes directly.
  const econtent = signedData.encapContentInfo.eContent;
  let content = signedBytes;
  let embeddedDigestMatches = true;
  if (econtent) {
    content = new Uint8Array(econtent.getValue ? econtent.getValue() : econtent.valueBlock.valueHexView);
    const sha1 = new Uint8Array(await subtle().digest('SHA-1', signedBytes));
    embeddedDigestMatches = bytesEqual(content, sha1);
  }

  const certs = (signedData.certificates || []).filter((c) => c instanceof pkijs.Certificate);
  const signer = findSigner(signedData, signerInfo, certs);
  if (!signer) throw new Error('The signer’s certificate is not included in the file.');

  const digestAttr = attribute(signerInfo, OID.messageDigest);
  if (signerInfo.signedAttrs) {
    const actual = new Uint8Array(await subtle().digest(hashName, content));
    result.integrity = embeddedDigestMatches && !!digestAttr && bytesEqual(new Uint8Array(digestAttr.valueBlock.valueHexView), actual);
  }

  // The library picks a certificate by a loose name match (it ignores letter case). Give it only
  // the certificate that is shown and chain-checked, or a look-alike could supply the key.
  signedData.certificates = [signer];
  try {
    const verified = await signedData.verify({ signer: 0, data: econtent ? undefined : buffer(signedBytes), checkChain: false, extendedMode: false });
    result.signatureValid = verified === true;
  } catch {
    result.signatureValid = false;
  }
  // Without signed attributes the signature is directly over the content.
  if (!signerInfo.signedAttrs) result.integrity = embeddedDigestMatches && result.signatureValid;

  const timeAttr = attribute(signerInfo, OID.signingTime);
  result.signingTime = timeAttr ? timeAttr.toDate() : null;

  const { chain, trusted } = await buildChain(signer, certs.filter((c) => c !== signer), anchors);
  result.trusted = trusted;
  result.usageAllowsSigning = allowsSigning(signer);
  result.signer = describeName(signer.subject);
  result.issuer = describeName(signer.issuer);
  result.chain = chain.map((c) => ({ name: describeName(c.subject), from: c.notBefore.value, to: c.notAfter.value }));
  const when = result.signingTime || new Date();
  result.validWhenSigned = chain.every((c) => validAt(c, when));
  result.expiredNow = !validAt(signer, new Date());
  return result;
}

export function defaultAnchors() {
  return ccaRoots.map((r) => parseCertificate(fromBase64(r.der)));
}

/**
 * @param {Uint8Array} bytes the PDF
 * @param {{ anchors?: Uint8Array[] }} [options] DER trust anchors; defaults to the CCA India roots
 * @returns {{ verdict: 'none'|'pass'|'warn'|'fail', signatures: object[] }}
 */
export async function verifyPdf(bytes, options = {}) {
  const anchors = options.anchors ? options.anchors.map(parseCertificate) : defaultAnchors();
  const found = findSignatures(bytes);
  if (!found.length) return { verdict: 'none', signatures: [] };
  const signatures = [];
  for (const sig of found) {
    try {
      signatures.push(await checkOne(bytes, sig, anchors));
    } catch (e) {
      signatures.push({ coversWholeFile: sig.coversWholeFile, integrity: false, signatureValid: false, trusted: false, validWhenSigned: false, chain: [], signingTime: null, error: e.message || 'The signature could not be read.' });
    }
  }
  const intact = signatures.every((s) => s.integrity && s.signatureValid);
  // Only the newest signature can cover the whole file; if none does, something was added afterwards.
  const lastCovers = signatures[signatures.length - 1].coversWholeFile;
  // An earlier signature that stops short of the end means the file changed after that signer
  // signed. A later signature does not vouch for it: anyone with a certificate can add one.
  const changedBetween = signatures.some((s) => !s.coversWholeFile);
  let verdict = 'pass';
  if (!intact || !lastCovers) verdict = 'fail';
  else if (changedBetween || !signatures.every((s) => s.trusted && s.validWhenSigned && s.usageAllowsSigning)) verdict = 'warn';
  return { verdict, signatures };
}
