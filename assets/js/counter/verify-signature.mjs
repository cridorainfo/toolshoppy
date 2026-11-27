// Page behaviour for "Verify PDF Signature". Loaded as a module; the file never leaves the tab.
import { verifyPdf } from '../sigverify/verify.mjs';

const $ = (id) => document.getElementById(id);
const MAX_BYTES = 30 * 1024 * 1024;

const say = (text, isError) => {
  $('vsMsg').textContent = text || '';
  $('vsMsg').classList.toggle('is-error', !!isError);
};
const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};
const date = (d) => (d ? d.toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'not stated');

const VERDICTS = {
  pass: ['vs-pass', 'Signature checks passed', 'The file is unchanged since this signer signed it, and the signer links to a CCA India root. Revocation was not checked.'],
  warn: ['vs-warn', 'Check carefully: not fully verified', 'The signatures match their signed parts, but at least one check below needs attention. Do not rely on this file without confirming with the issuer.'],
  fail: ['vs-fail', 'Do not trust this file', 'The file was changed after signing, or the signature does not match. Get a fresh copy from the issuer.'],
  none: ['vs-warn', 'No digital signature found', 'This PDF carries no signature that can be checked. Scans, photos, printouts and re-saved copies lose it.'],
};

function line(list, state, text) {
  const li = el('li');
  const labels = { pass: 'PASSED', warn: 'NOTE', fail: 'FAILED' };
  li.append(el('span', `vs-tag vs-tag-${state}`, labels[state]), el('span', '', text));
  list.append(li);
}

function signatureCard(sig, index, total) {
  const card = el('div', 'vs-card');
  card.append(el('strong', '', total > 1 ? `Signature ${index + 1} of ${total}` : 'Signature details'));
  if (sig.error) {
    card.append(el('p', '', sig.error));
    return card;
  }
  card.append(el('p', '', `Signed by: ${sig.signer}`), el('p', 'vs-chain', `Certificate issued by ${sig.issuer} · signing time ${date(sig.signingTime)}`));
  const list = el('ul', 'vs-checks');
  line(list, sig.integrity ? 'pass' : 'fail', sig.integrity ? 'The signed bytes are unchanged.' : 'The file content does not match what was signed.');
  line(list, sig.signatureValid ? 'pass' : 'fail', sig.signatureValid ? 'The signer’s key produced this signature.' : 'The signature does not verify with the signer’s certificate.');
  if (sig.coversWholeFile) line(list, 'pass', 'The signature covers the whole file.');
  else if (index === total - 1) line(list, 'fail', 'Content was added to the file after signing. What you see may differ from what was signed.');
  else line(list, 'warn', 'A later signature or change was added after this one.');
  line(list, sig.trusted ? 'pass' : 'warn', sig.trusted ? 'The certificate chain reaches a CCA India root.' : 'The signer does not link to a CCA India root certificate.');
  line(list, sig.validWhenSigned ? 'pass' : 'warn', sig.validWhenSigned
    ? (sig.expiredNow ? 'The certificate was valid at the stated signing time. It has since expired.' : 'The certificate was valid at the stated signing time.')
    : 'The certificate chain was not valid at the stated signing time.');
  if (!sig.usageAllowsSigning) line(list, 'warn', 'This certificate was not issued for signing documents.');
  line(list, 'warn', 'Revocation was not checked.');
  card.append(list);
  card.append(el('p', 'vs-chain', `Chain: ${sig.chain.map((c) => c.name).join(' → ')}`));
  return card;
}

function render(report, fileName) {
  const box = $('vsResult');
  box.textContent = '';
  const [cls, title, text] = VERDICTS[report.verdict];
  const summary = el('div', `vs-card ${cls}`);
  summary.append(el('span', 'vs-verdict', title), el('p', '', text));
  const signers = report.signatures.map((s) => s.signer).filter(Boolean);
  if (signers.length) {
    // A pass says who signed, not that it was the right office: anyone can buy a signing certificate.
    summary.append(el('p', '', `Signed by: ${signers.join(', ')}`),
      el('p', '', 'Make sure this is the person or office that should have issued the document. Anyone holding an Indian signing certificate can sign a file.'));
  }
  summary.append(el('p', 'vs-chain', `File: ${fileName}`));
  box.append(summary);
  report.signatures.forEach((sig, i) => box.append(signatureCard(sig, i, report.signatures.length)));
  summary.tabIndex = -1;
  summary.focus({ preventScroll: true });
  summary.scrollIntoView({ block: 'nearest' });
}

let latest = 0;
async function check(files) {
  const file = files[0];
  const run = ++latest;
  $('vsResult').textContent = '';
  if (!file) return;
  if (file.size > MAX_BYTES) return say('This file is over 30 MB.', true);
  say('Checking on your device…');
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (new TextDecoder('latin1').decode(bytes.subarray(0, 1024)).indexOf('%PDF-') === -1) return say('This is not a PDF file.', true);
    const report = await verifyPdf(bytes);
    if (run !== latest) return;
    render(report, file.name);
    say('');
  } catch (e) {
    if (run === latest) say(`Could not check this file: ${e.message}`, true);
  }
}

$('vsFile').addEventListener('click', () => { $('vsFile').value = ''; });
window.TS.setupDropZone($('vsDrop'), $('vsFile'), check, { preview: false });
