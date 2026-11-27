// The /print-shop/ hub: counter tools plus the step-by-step guide for ToolShoppy Print.
import { head, header, breadcrumbNav, breadcrumbSchema, faqSchema, scripts, esc } from './render.mjs';
import { siteFooter } from '../lib/page-policy.mjs';

const REPO = 'cridorainfo/toolshoppy';
export const DOWNLOAD_URL = `https://github.com/${REPO}/releases/latest/download/ToolShoppy-Print.zip`;
const PATH = '/print-shop/';
const TITLE = 'Free Print Shop Software with QR Code Printing | ToolShoppy Print';
const DESCRIPTION = 'Free Windows software for print shops, cyber cafes and Akshaya centres: customers scan a QR code, upload and pay by UPI, you approve and print. Plus free counter tools.';

const TOOLS = [
  ['/tools/pdf/verify-signature/', 'shield-lock', 'emerald', 'Verify PDF Signature', 'e-Aadhaar and certificates'],
  ['/tools/pdf/scan-to-pdf/', 'scan', 'teal', 'Scan to PDF', 'Phone camera to PDF'],
  ['/tools/pdf/id-card-print/', 'id', 'blue', 'ID Card on A4', 'Front and back on one page'],
  ['/tools/image/passport-photo-sheet/', 'photo', 'cyan', 'Passport Photo Sheet', 'Many photos per print'],
  ['/tools/image/signature-cleaner/', 'signature', 'indigo', 'Signature Cleaner', 'For online forms'],
  ['/tools/image/govt-photo/', 'id', 'teal', 'Govt Photo Resizer', 'PSC, UPSC, PAN'],
  ['/tools/pdf/pages-per-sheet/', 'stack-2', 'amber', 'Pages per Sheet', 'Save paper'],
  ['/tools/pdf/compress/', 'file-zip', 'orange', 'Compress PDF', 'For portal size limits'],
  ['/tools/pdf/merge/', 'link', 'amber', 'Merge PDF', 'Combine documents'],
  ['/tools/finance/bill-maker/', 'receipt', 'green', 'Bill Maker', 'Bills with UPI QR'],
  ['/tools/misc/resume-maker/', 'file-text', 'violet', 'Resume Maker', 'Resume to PDF'],
  ['/akshaya/', 'building-bank', 'slate', 'Akshaya Work Desk', 'Application workflows'],
];

// [heading, [steps]]
const GUIDE = [
  ['What you need', [
    'A computer with <strong>Windows 10 or 11 (64-bit)</strong> that stays on while the shop is open.',
    'A printer that already prints from that computer. A scanner is optional.',
    'Shop Wi-Fi that customers can join.',
    'A UPI ID to receive payments.',
  ]],
  ['1. Install', [
    'Print a Windows test page first, so you know the printer works.',
    'Press <strong>Download ToolShoppy Print</strong> above. In your Downloads folder, right-click the ZIP and choose <strong>Extract all</strong>.',
    'Open the extracted folder and double-click <strong>Install.cmd</strong>.',
    'If Windows shows “Windows protected your PC”, choose <strong>More info</strong>, then <strong>Run anyway</strong>. The program is not code-signed yet.',
    'Double-click <strong>ToolShoppy Print</strong> on the desktop. When Windows Firewall asks, allow <strong>Private networks</strong>.',
  ]],
  ['2. Set up your shop', [
    'On the same computer, create the admin password on the page that opens.',
    'Open <strong>Settings</strong> and enter your UPI ID, shop name and prices per page.',
    'Under <strong>Printers found on this computer</strong>, press <strong>Use these</strong> or pick the black &amp; white and colour printers yourself. Leave colour on “No colour printing” if you have no colour printer.',
    'For each printer set paper size, tray, scaling and whether to offer both sides. Press <strong>Save settings</strong>.',
    'Press the test buttons. When test mode is off, a test page must come out of the right printer. Then keep <strong>Test mode</strong> off and save.',
  ]],
  ['3. Open for customers', [
    'Connect the computer to the shop Wi-Fi.',
    'Open the <strong>QR code</strong> tab, print the poster and put it on the counter with the Wi-Fi name and password.',
    'Test the whole journey with your own phone: scan, upload, pay ₹1 or more to your own UPI ID, then approve.',
    'Try each UPI app your customers use. Some apps limit payment links to personal UPI IDs; the QR code on the payment screen is the fallback.',
  ]],
  ['4. Every day', [
    'Start ToolShoppy Print and keep its black window open.',
    'When an order appears under <strong>Needs approval</strong>, <strong>check your UPI app</strong> for that amount and note, then press <strong>Approve &amp; print</strong>.',
    'For cash, find the order under “Customer is paying” and press <strong>Mark paid (cash)</strong>.',
    'If a print fails, fix the printer and press <strong>Print again</strong>. It reprints the whole order.',
    'Give a helper the optional staff PIN: they can approve and print but cannot change settings.',
  ]],
  ['5. Scanning and copies', [
    'Open the <strong>Scan</strong> tab, choose your scanner, glass or feeder, and press <strong>Scan</strong>.',
    'Add more pages if needed, then save the PDF or print copies.',
    'If no scanner is listed, install its Windows driver and check that the Windows Scan app can use it.',
  ]],
  ['6. Verifications and other counter jobs', [
    'Open <a href="/tools/pdf/verify-signature/">Verify PDF Signature</a> and choose the customer’s original PDF.',
    'Read the result: it shows whether the file changed after signing, who signed it and whether the signer links to a CCA India root. It does <strong>not</strong> check revocation.',
    'Check the <strong>signer name</strong>. A passed result does not by itself mean a government office signed the file.',
    'For anything important, also verify on the issuing department’s website.',
    'Ask the customer before opening identity documents, and delete copies from the counter computer afterwards.',
  ]],
  ['7. Install the apps', [
    '<strong>Dashboard:</strong> on the shop computer, press <strong>Install app</strong> in the dashboard (Chrome or Edge) to get its own window and icon.',
    '<strong>ToolShoppy on a phone or PC:</strong> open toolshoppy.com and choose <strong>Install app</strong> or <strong>Add to Home screen</strong> in the browser menu.',
    'The dashboard can be installed only on the shop computer itself. Phones on the shop Wi-Fi use it in the browser.',
  ]],
  ['If something goes wrong', [
    '<strong>Customers cannot open the page:</strong> check they are on the shop Wi-Fi, the black window is open, and the firewall allows Private networks. Some routers block devices from seeing each other (“AP isolation”).',
    '<strong>The QR opens the wrong address:</strong> in Settings choose the network address of your shop Wi-Fi and reprint the poster.',
    '<strong>Shows “Printed” but nothing came out:</strong> the app hands the job to Windows. Check the printer queue, paper and power.',
    '<strong>Word or Excel files are refused:</strong> install LibreOffice (free) on the computer.',
    '<strong>Update:</strong> close the black window, download again and run Install.cmd. Settings stay.',
    '<strong>Remove:</strong> run Uninstall.cmd in the folder %LOCALAPPDATA%\\Programs\\ToolShoppyPrint.',
  ]],
];

const FAQS = [
  ['Is ToolShoppy Print really free?', 'Yes. There are no paid plans, no per-page commission and no account. Your own paper, ink, internet and any payment charges are separate.'],
  ['Do customer files go to ToolShoppy?', 'No. Files go from the customer’s phone to the shop computer over the shop network, and are deleted automatically after the time you set.'],
  ['Does it confirm UPI payments automatically?', 'No. A personal UPI ID cannot tell the app that money arrived. Check your UPI app before approving each order.'],
  ['Can customers print from mobile data or from home?', 'Not by default. They must be on the same network as the shop computer, unless you set up your own secure internet tunnel.'],
  ['Which printers are supported?', 'Printers that print from Windows. The app lists them and shows what Windows reports about colour and both-sides support. Test yours before opening to customers.'],
  ['Does it work on Mac, Linux or Android?', 'The shop software runs on 64-bit Windows only. Customers can use any phone with a browser, and the ToolShoppy web tools work on phones and computers.'],
];

const DOWNLOAD_SCRIPT = `<script>
(function () {
  var link = document.getElementById('psDownload'), info = document.getElementById('psRelease');
  if (!window.fetch) return;
  fetch('https://api.github.com/repos/${REPO}/releases/latest').then(function (r) {
    if (r.status === 404) {
      link.removeAttribute('href');
      link.setAttribute('aria-disabled', 'true');
      info.textContent = 'The installer is being prepared. Please check back soon.';
      return null;
    }
    return r.ok ? r.json() : null;
  }).then(function (release) {
    if (!release) return;
    var zip = (release.assets || []).filter(function (a) { return a.name === 'ToolShoppy-Print.zip'; })[0];
    if (zip) info.textContent = 'Version ' + String(release.tag_name).replace(/^.*?v/, '') + ' · ' + Math.round(zip.size / 1048576) + ' MB · Windows 10 or 11, 64-bit';
  }).catch(function () { /* keep the plain link */ });
})();
</script>`;

export default function renderPrintShop() {
  const trail = [{ name: 'Print Shop' }];
  const app = {
    '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: 'ToolShoppy Print', url: `https://toolshoppy.com${PATH}`,
    description: DESCRIPTION, applicationCategory: 'BusinessApplication', operatingSystem: 'Windows 10, Windows 11',
    downloadUrl: DOWNLOAD_URL, offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' },
  };
  return `${head({ title: TITLE, description: DESCRIPTION, path: PATH, adFree: true, keywords: 'print shop software free, qr code printing, cyber cafe print software, upi print shop, akshaya centre tools', schemas: [app, breadcrumbSchema(trail, PATH), faqSchema(FAQS)] })}
<body class="tool-experience">
${header()}
<main class="tool-page container">
  ${breadcrumbNav(trail)}
  <div class="tool-header">
    <div class="icon-tile icon-tile--lg icon-tile--rose"><svg class="icon-svg" width="24" height="24" aria-hidden="true"><use href="/assets/icons/sprite.svg#qrcode"></use></svg></div>
    <h1>Free Print Shop Software and Counter Tools</h1>
    <p>For print shops, cyber cafes and Akshaya centres. Customers scan, upload and pay by UPI; you approve and print. No plans, no signup, no commission.</p>
  </div>

  <div class="tool-card-main ps-download">
    <h2>ToolShoppy Print for Windows</h2>
    <p><a class="btn btn-accent" id="psDownload" href="${DOWNLOAD_URL}">Download ToolShoppy Print</a></p>
    <p class="ct-help" id="psRelease">Free · Windows 10 or 11, 64-bit · about 55 MB · nothing else to install</p>
    <ul>
      <li>Customers scan a QR code and upload from their phone</li>
      <li>Finds your printers; set paper, tray and both-sides per printer</li>
      <li>You approve each paid order before it prints</li>
      <li>Scan and copy with your Windows scanner</li>
      <li>Files stay on your computer and are deleted automatically</li>
    </ul>
    <p class="ct-help"><strong>New software:</strong> run it in test mode and print test pages on your own printer before serving customers. It cannot confirm that a payment arrived.</p>
  </div>

  <section class="content-section">
    <h2>Counter tools, free in your browser</h2>
    <div class="related-tools">
${TOOLS.map(([href, icon, tile, title, desc]) => `      <a href="${href}">
        <span class="icon-tile icon-tile--sm icon-tile--${tile}"><svg class="icon-svg" width="24" height="24" aria-hidden="true"><use href="/assets/icons/sprite.svg#${icon}"></use></svg></span>
        ${esc(title)}
        <span class="related-desc">${esc(desc)}</span>
      </a>`).join('\n')}
    </div>
  </section>

  <div class="content-section">
    <h2>Setup guide for shop owners</h2>
${GUIDE.map(([title, steps]) => `    <h3>${esc(title)}</h3>
    <ul class="guide-list">
${steps.map((s) => `      <li>${s}</li>`).join('\n')}
    </ul>`).join('\n')}
  </div>

  <section class="content-section">
    <h2>For customers</h2>
    <ol>
      <li>Join the shop Wi-Fi and scan the QR code on the counter.</li>
      <li>Add your files, choose colour, sides and copies, and check the price.</li>
      <li>Pay by UPI, return to the page and press <strong>I have paid</strong>.</li>
      <li>Wait for <strong>Ready to collect</strong> and show your order code.</li>
    </ol>
    <p>Need to shrink, merge or scan a file first? Use the tools above on your own phone.</p>
  </section>

  <div class="content-section seo-faq">
    <h2>Frequently asked questions</h2>
${FAQS.map(([q, a]) => `    <div class="faq-item"><h3>${esc(q)}</h3><p>${esc(a)}</p></div>`).join('\n')}
  </div>

  <section class="content-section">
    <h2>Software credits</h2>
    <p>ToolShoppy Print includes Node.js, and uses SumatraPDF (GNU GPL v3, <a href="https://github.com/sumatrapdfreader/sumatrapdf" rel="noopener">source code</a>) to send pages to the printer. Licence notices are in the <code>licences</code> folder of the download.</p>
  </section>
</main>
${siteFooter(2026)}
${scripts({ extra: [DOWNLOAD_SCRIPT] })}
</body>
</html>
`;
}
