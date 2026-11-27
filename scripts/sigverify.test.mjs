// Signature verification against signatures made by OpenSSL (an independent implementation),
// using a throwaway test CA. Skipped where the openssl command is not available.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { X509Certificate } from 'node:crypto';
import { verifyPdf, findSignatures, defaultAnchors } from '../assets/js/sigverify/verify.mjs';

const hasOpenssl = spawnSync('openssl', ['version']).status === 0;
const opts = { skip: hasOpenssl ? false : 'openssl is not installed' };
let dir, rootDer, otherRootDer;

const at = (f) => path.join(dir, f);
const ssl = (...args) => execFileSync('openssl', args, { cwd: dir, stdio: ['ignore', 'pipe', 'pipe'] });

function makeCa(name, cn) {
  ssl('req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', `${name}.key`, '-out', `${name}.pem`, '-days', '3650', '-subj', `/C=IN/O=Test/CN=${cn}`, '-addext', 'basicConstraints=critical,CA:TRUE', '-addext', 'keyUsage=critical,keyCertSign,cRLSign');
}
function issue(name, cn, issuer, ca, { usage = 'digitalSignature', serial } = {}) {
  ssl('req', '-newkey', 'rsa:2048', '-nodes', '-keyout', `${name}.key`, '-out', `${name}.csr`, '-subj', `/C=IN/O=Test/CN=${cn}`);
  const ext = ca
    ? 'basicConstraints=critical,CA:TRUE\nkeyUsage=critical,keyCertSign\n'
    : `basicConstraints=critical,CA:FALSE\n${usage ? `keyUsage=critical,${usage}\n` : ''}`;
  fs.writeFileSync(at(`${name}.ext`), ext);
  ssl('x509', '-req', '-in', `${name}.csr`, '-CA', `${issuer}.pem`, '-CAkey', `${issuer}.key`, ...(serial ? ['-set_serial', serial] : ['-CAcreateserial']), '-out', `${name}.pem`, '-days', '1000', '-extfile', `${name}.ext`);
}
const der = (name) => new Uint8Array(new X509Certificate(fs.readFileSync(at(`${name}.pem`))).raw);

before(() => {
  if (!hasOpenssl) return;
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ts-sig-'));
  makeCa('root', 'Test Root');
  makeCa('other', 'Other Root');
  issue('inter', 'Test Issuing CA', 'root', true);
  issue('leaf', 'Test Signer', 'inter', false);
  issue('forged', 'Forged Signer', 'leaf', false); // issued by an ordinary certificate
  issue('encrypt', 'Encryption Only', 'inter', false, { usage: 'keyEncipherment' });
  issue('nousage', 'No Key Usage', 'inter', false, { usage: '' });
  // A forger's own authority whose name differs from the real issuing CA only in letter case,
  // and a certificate from it carrying the genuine signer's serial number.
  makeCa('fakeca', 'TEST ISSUING CA');
  const leafSerial = '0x' + new X509Certificate(fs.readFileSync(at('leaf.pem'))).serialNumber;
  issue('twin', 'Forger', 'fakeca', false, { serial: leafSerial });
  fs.writeFileSync(at('chain.pem'), fs.readFileSync(at('inter.pem')));
  fs.writeFileSync(at('twin-chain.pem'), Buffer.concat([fs.readFileSync(at('leaf.pem')), fs.readFileSync(at('inter.pem'))]));
  fs.writeFileSync(at('forged-chain.pem'), Buffer.concat([fs.readFileSync(at('leaf.pem')), fs.readFileSync(at('inter.pem'))]));
  rootDer = der('root');
  otherRootDer = der('other');
});
after(() => { if (dir) fs.rmSync(dir, { recursive: true, force: true }); });

// A minimal PDF-shaped file with a real signature over its byte range.
function signedPdf({ signer = 'leaf', certfile = 'chain.pem', sha1Style = false, patchSignature = (cms) => cms, prefix = Buffer.alloc(0) } = {}) {
  const HOLE = 12000;
  const pad = (n) => String(n).padStart(10, '0');
  const head = '%PDF-1.7\n1 0 obj\n<< /Type /Sig /Filter /Adobe.PPKLite /ByteRange [0 BBBBBBBBBB CCCCCCCCCC DDDDDDDDDD] /Contents ';
  const tail = ' >>\nendobj\nVisible text: amount 100\n%%EOF\n';
  // `prefix` is an earlier revision, so the new signature covers it too.
  const b = prefix.length + head.length;
  const c = b + HOLE + 2;
  const filled = head.replace('BBBBBBBBBB', pad(b)).replace('CCCCCCCCCC', pad(c)).replace('DDDDDDDDDD', pad(tail.length));
  const signedBytes = Buffer.concat([prefix, Buffer.from(filled + tail, 'latin1')]);
  if (sha1Style) {
    fs.writeFileSync(at('content.bin'), execFileSync('openssl', ['dgst', '-sha1', '-binary'], { input: signedBytes }));
  } else {
    fs.writeFileSync(at('content.bin'), signedBytes);
  }
  ssl('cms', '-sign', '-binary', '-in', 'content.bin', '-signer', `${signer}.pem`, '-inkey', `${signer}.key`, '-certfile', certfile, '-outform', 'DER', '-out', 'sig.der', '-md', 'sha256', ...(sha1Style ? ['-nodetach'] : []));
  const hex = patchSignature(fs.readFileSync(at('sig.der'))).toString('hex').padEnd(HOLE, '0');
  return new Uint8Array(Buffer.concat([prefix, Buffer.from(`${filled}<${hex}>${tail}`, 'latin1')]));
}
const edit = (bytes, from, to) => new Uint8Array(Buffer.from(Buffer.from(bytes).toString('latin1').replace(from, to), 'latin1'));

test('the CCA India root certificates load', () => {
  const roots = defaultAnchors();
  assert.equal(roots.length, 7);
});

test('an untouched signed file from a trusted chain passes', opts, async () => {
  const r = await verifyPdf(signedPdf(), { anchors: [rootDer] });
  assert.equal(r.verdict, 'pass', JSON.stringify(r.signatures));
  const s = r.signatures[0];
  assert.deepEqual([s.integrity, s.signatureValid, s.trusted, s.coversWholeFile, s.validWhenSigned], [true, true, true, true, true]);
  assert.equal(s.signer, 'Test Signer');
  assert.deepEqual(s.chain.map((c) => c.name), ['Test Signer', 'Test Issuing CA', 'Test Root']);
});

test('the older adbe.pkcs7.sha1 form also verifies', opts, async () => {
  const r = await verifyPdf(signedPdf({ sha1Style: true }), { anchors: [rootDer] });
  assert.equal(r.verdict, 'pass', JSON.stringify(r.signatures));
});

test('changing a signed byte fails, in both forms', opts, async () => {
  for (const sha1Style of [false, true]) {
    const r = await verifyPdf(edit(signedPdf({ sha1Style }), 'amount 100', 'amount 900'), { anchors: [rootDer] });
    assert.equal(r.verdict, 'fail', `sha1Style=${sha1Style}`);
    assert.equal(r.signatures[0].integrity, false);
  }
});

test('content appended after signing fails', opts, async () => {
  const base = signedPdf();
  const extra = Buffer.from('2 0 obj\n(new amount 900)\nendobj\n%%EOF\n');
  const r = await verifyPdf(new Uint8Array(Buffer.concat([base, extra])), { anchors: [rootDer] });
  assert.equal(r.verdict, 'fail');
  assert.equal(r.signatures[0].coversWholeFile, false);
  assert.equal(r.signatures[0].integrity, true);
});

test('a signer under an unknown root is only a warning, never a pass', opts, async () => {
  const r = await verifyPdf(signedPdf(), { anchors: [otherRootDer] });
  assert.equal(r.verdict, 'warn');
  assert.equal(r.signatures[0].trusted, false);
  const real = await verifyPdf(signedPdf());
  assert.equal(real.verdict, 'warn', 'a test CA must not be trusted by the CCA roots');
});

test('an ordinary certificate cannot issue a trusted signer', opts, async () => {
  const r = await verifyPdf(signedPdf({ signer: 'forged', certfile: 'forged-chain.pem' }), { anchors: [rootDer] });
  assert.equal(r.signatures[0].trusted, false);
  assert.notEqual(r.verdict, 'pass');
});

test('extra content hidden inside the unsigned gap is not accepted as a signature', opts, async () => {
  const bad = edit(signedPdf(), /0{40}>/, '0'.repeat(10) + ' (hidden object) ' + '0'.repeat(13) + '>');
  assert.equal(findSignatures(bad).length, 0);
});

test('files without a signature report none, and junk signatures fail cleanly', async () => {
  const plain = new TextEncoder().encode('%PDF-1.7\nhello\n%%EOF\n');
  assert.equal((await verifyPdf(plain)).verdict, 'none');
  const head = '%PDF-1.7\n<< /ByteRange [0 60 70 0] /Contents ';
  const junk = head.replace('[0 60 70 0]', `[0 ${head.length} ${head.length + 8} 0]`);
  const body = `${junk.padEnd(head.length)}<abcdef>`;
  const r = await verifyPdf(new TextEncoder().encode(body));
  assert.ok(['fail', 'none'].includes(r.verdict), r.verdict);
});

test('a forger cannot borrow a genuine signer name by supplying a look-alike certificate', opts, async () => {
  // Point the signature's signer reference (the last copy of the name) at the genuine certificate.
  const pointAtGenuine = (cms) => {
    const out = Buffer.from(cms);
    out.write('Test Issuing CA', out.lastIndexOf('TEST ISSUING CA'), 'latin1');
    return out;
  };
  const forged = signedPdf({ signer: 'twin', certfile: 'twin-chain.pem', patchSignature: pointAtGenuine });
  const r = await verifyPdf(forged, { anchors: [rootDer] });
  assert.notEqual(r.verdict, 'pass', JSON.stringify(r.signatures));
  assert.equal(r.signatures[0].signatureValid, false, 'the signature must be checked with the very certificate that is shown');
});

test('a certificate that was not issued for signing never passes', opts, async () => {
  const r = await verifyPdf(signedPdf({ signer: 'encrypt' }), { anchors: [rootDer] });
  assert.equal(r.verdict, 'warn', JSON.stringify(r.signatures));
  assert.equal(r.signatures[0].usageAllowsSigning, false);
});

test('a signer certificate without a key usage field is accepted', opts, async () => {
  const r = await verifyPdf(signedPdf({ signer: 'nousage' }), { anchors: [rootDer] });
  assert.equal(r.verdict, 'pass', JSON.stringify(r.signatures));
});

test('content changed and re-signed after the first signature is never a plain pass', opts, async () => {
  // Both signers are trusted: a holder of any valid certificate must not be able to turn
  // an edited copy of someone else's signed file into a green result.
  const first = Buffer.from(signedPdf());
  const both = signedPdf({ signer: 'nousage', prefix: first });
  const r = await verifyPdf(both, { anchors: [rootDer] });
  assert.equal(r.signatures.length, 2);
  assert.deepEqual(r.signatures.map((x) => x.signer), ['Test Signer', 'No Key Usage']);
  assert.deepEqual(r.signatures.map((x) => x.coversWholeFile), [false, true]);
  assert.equal(r.verdict, 'warn', JSON.stringify(r.signatures));
});
