// The /print-shop/ hub: counter tools plus the step-by-step guide for ToolShoppy Print.
import { head, header, breadcrumbNav, breadcrumbSchema, faqSchema, scripts, esc } from './render.mjs';
import { siteFooter } from '../lib/page-policy.mjs';

const REPO = 'cridorainfo/toolshoppy';
// The installer lives on the `downloads` branch. Update these three with every new build
// (the app's `npm run package` prints them). See docs/print-shop-launch.md.
const VERSION = '1.4.0';
const SIZE_MB = 55;
const SHA256 = '38e43ca5e4b1f626460749f2d614d1ff6915b5d9a953e715c36aaa5e58cd3399';
export const DOWNLOAD_URL = `https://github.com/${REPO}/raw/downloads/ToolShoppy-Print.zip`;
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

const ONBOARDING = [
  ['vendor-download', '1. Download and install', 'On your Windows 10 or 11 (64-bit) shop PC, <a href="#download">download ToolShoppy Print</a>. Extract the ZIP, open the ToolShoppy-Print folder and run <strong>Install.cmd</strong>. Start the desktop app and create your admin password. No vendor signup is needed.'],
  ['vendor-payment', '2. Add your shop and UPI', 'In <strong>Settings</strong>, enter your shop name, UPI ID, payee name and prices per page. Payments go directly to your UPI account. Keep <strong>Test mode</strong> on for the first practice order and press <strong>Save settings</strong>.'],
  ['vendor-printers', '3. Assign your printers', 'Install each printer in Windows first. In Settings, choose your <strong>Black &amp; white printer</strong>, <strong>Colour printer</strong> and optional <strong>Duplex printer</strong>. You can select the same printer for all three. Leave duplex unassigned to use the B&amp;W / colour printer for both sides. Enable duplex colour support only if that printer supports it. Set paper size, tray and scaling, then save.'],
  ['vendor-qr', '4. Get your online QR', 'Keep the app running and connect the PC to the internet. In Settings, enable <strong>Accept online orders</strong>, leave <strong>Pause online orders</strong> off and save. Wait for a connected status, then choose <strong>Print online QR poster</strong>. Use this QR for customers on mobile data or any Wi-Fi. The separate Wi-Fi poster works only on the shop network.'],
  ['vendor-test', '5. Test an order, then open', 'With <strong>Test mode</strong> still on, scan your online QR with your phone and upload a sample PDF or photo. Choose copies and sides, check the price and press <strong>Continue to payment</strong>. For this practice order only, use <strong>Mark paid (cash)</strong> in the shop dashboard, then <strong>Approve &amp; print</strong>. The phone should show <strong>Ready to collect</strong> and a test-mode notice; no money or paper is needed. Next, turn Test mode off, save and use the printer test buttons to check actual output, including the two-page duplex test. Check that the payment screen shows your UPI recipient before displaying the online poster for customers.'],
];

// [anchor, short label, heading, [steps]]
const GUIDE = [
  ['need', 'What you need', 'What you need', [
    'A computer with <strong>Windows 10 or 11 (64-bit)</strong> that stays on while the shop is open.',
    'A printer that already prints from that computer. A scanner is optional.',
    'Internet on the shop PC for online orders, or shop Wi-Fi for local orders.',
    'A UPI ID to receive payments.',
  ]],
  ['install', 'Install', '1. Install', [
    'Print a Windows test page first, so you know the printer works.',
    'Press <strong>Download ToolShoppy Print</strong> above. In your Downloads folder, right-click the ZIP and choose <strong>Extract all</strong>.',
    'Open the extracted folder, then the <strong>ToolShoppy-Print</strong> folder inside it, and double-click <strong>Install.cmd</strong>.',
    'If Windows shows “Windows protected your PC”, choose <strong>More info</strong>, then <strong>Run anyway</strong>. If it asks whether to run the file, choose <strong>Run</strong>. The program is not code-signed yet.',
    'Answer <strong>y</strong> or <strong>n</strong> when asked about starting with Windows. Wait for “Installed.”, then press any key to close the window.',
    'Double-click <strong>ToolShoppy Print</strong> on the desktop. When Windows Firewall asks, allow <strong>Private networks</strong>.',
  ]],
  ['setup', 'Set up', '2. Set up your shop', [
    'On the same computer, create the admin password on the page that opens.',
    'Open <strong>Settings</strong> and enter your UPI ID, shop name and prices per page.',
    'Under <strong>Printers found on this computer</strong>, press <strong>Use these</strong> or pick the black &amp; white and colour printers yourself. Leave colour on “No colour printing” if you have no colour printer.',
    'Choose a dedicated <strong>Duplex printer</strong> for both-sides jobs, or leave it empty to use the B&amp;W / colour printer. You can select the same printer in all three assignments. Set paper, tray and scaling for each; enable duplex colour support only for a colour-capable printer.',
    '<strong>Test mode</strong> is on at first, and nothing is sent to the printer while it is on. Untick it, then press each test button. A page must come out of the right printer.',
    'Press <strong>Save settings</strong>.',
  ]],
  ['open', 'Open', '3. Open for customers', [
    'For online orders, turn on <strong>Accept online orders</strong> in Settings and wait for <strong>Relay connected</strong>. Online orders always need approval. Use <strong>Pause online orders</strong> to stop new uploads.',
    'Print the separate <strong>online QR poster</strong>. Customers can use mobile data or any Wi-Fi. Use <strong>Get a new link</strong> if the QR is abused; the old QR stops accepting new orders.',
    'For local Wi-Fi orders, connect the computer to the shop Wi-Fi.',
    'Open the <strong>QR code</strong> tab, print the poster and put it on the counter with the Wi-Fi name and password.',
    'Complete the <a href="#vendor-test">practice order and physical printer checks</a> before serving customers. For real orders, verify that payment arrived in your UPI app before approving.',
    'Try each UPI app your customers use. Some apps limit payment links to personal UPI IDs; the QR code on the payment screen is the fallback.',
  ]],
  ['daily', 'Every day', '4. Every day', [
    'Start ToolShoppy Print and keep its black window open.',
    'When an order appears under <strong>Needs approval</strong>, <strong>check your UPI app</strong> for that amount and note, then press <strong>Approve &amp; print</strong>.',
    'For cash, find the order under “Customer is paying” and press <strong>Mark paid (cash)</strong>.',
    'If a print fails, fix the printer and press <strong>Print again</strong>. It reprints the whole order.',
    'Give a helper the optional staff PIN: they can approve and print but cannot change settings.',
  ]],
  ['scan', 'Scanning', '5. Scanning and copies', [
    'Open the <strong>Scan</strong> tab, choose your scanner, glass or feeder, and press <strong>Scan</strong>.',
    'Add more pages if needed, then save the PDF or print copies.',
    'If no scanner is listed, install its Windows driver and check that the Windows Scan app can use it.',
  ]],
  ['verify', 'Verifications', '6. Verifications and other counter jobs', [
    'Open <a href="/tools/pdf/verify-signature/">Verify PDF Signature</a> and choose the customer’s original PDF.',
    'Read the result: it shows whether the file changed after signing, who signed it and whether the signer links to a CCA India root. It does <strong>not</strong> check revocation.',
    'Check the <strong>signer name</strong>. A passed result does not by itself mean a government office signed the file.',
    'For anything important, also verify on the issuing department’s website.',
    'Ask the customer before opening identity documents, and delete copies from the counter computer afterwards.',
  ]],
  ['apps', 'Apps', '7. Install the apps', [
    '<strong>Dashboard:</strong> on the shop computer, press <strong>Install app</strong> in the dashboard (Chrome or Edge) to get its own window and icon.',
    '<strong>ToolShoppy on a phone or PC:</strong> open toolshoppy.com and choose <strong>Install app</strong> or <strong>Add to Home screen</strong> in the browser menu.',
    'The dashboard can be installed only on the shop computer itself. Phones on the shop Wi-Fi use it in the browser.',
  ]],
  ['help', 'Help', 'If something goes wrong', [
    '<strong>Wi-Fi QR will not open:</strong> check the phone is on the shop Wi-Fi, the black window is open, and the firewall allows Private networks. Some routers block devices from seeing each other (“AP isolation”). For the online QR, check the PC internet connection and that online orders are enabled and not paused.',
    '<strong>The QR opens the wrong address:</strong> in Settings choose the network address of your shop Wi-Fi and reprint the poster.',
    '<strong>Shows “Printed” but nothing came out:</strong> the app hands the job to Windows. Check the printer queue, paper and power.',
    '<strong>Relay unavailable:</strong> check the PC internet connection. Wi-Fi orders still work. Online uploads are blocked while the shop is offline or paused.',
    '<strong>Word or Excel files are refused:</strong> online orders accept PDF, JPG, PNG and WebP only, up to 25 MB per file and 10 files per order. Wi-Fi mode can use LibreOffice for Office documents.',
    '<strong>Update:</strong> close the black window, download again, extract and run Install.cmd. Settings stay.',
    '<strong>Remove:</strong> run Uninstall.cmd in the folder %LOCALAPPDATA%\\Programs\\ToolShoppyPrint.',
  ]],
];

const FAQS = [
  ['Is ToolShoppy Print really free?', 'Yes. There are no paid plans, no per-page commission and no account. Your own paper, ink, internet and any payment charges are separate.'],
  ['Do customer files go to ToolShoppy?', 'Online orders pass through the ToolShoppy relay server on Railway to the shop PC using HTTPS. Files and order details expire 6 hours after upload. If the PC is off, it deletes expired files before accepting work at next start. Wi-Fi orders go directly to the shop and keep their existing retention setting. Copies a shop saves or prints itself are outside automatic deletion.'],
  ['Does it confirm UPI payments automatically?', 'No. A personal UPI ID cannot tell the app that money arrived. Check your UPI app before approving each order.'],
  ['Can customers print from mobile data or from home?', 'Yes. Enable Accept online orders and print the online QR poster. The shop computer must be running and connected to the internet. The separate Wi-Fi QR still works without an internet connection.'],
  ['Which printers are supported?', 'Printers that print from Windows. The app lists them and shows what Windows reports about colour and both-sides support. Test yours before opening to customers.'],
  ['Does it work on Mac, Linux or Android?', 'The shop software runs on 64-bit Windows only. Customers can use any phone with a browser, and the ToolShoppy web tools work on phones and computers.'],
];

const FEATURES = [
  'Separate online and Wi-Fi QR codes for customer uploads',
  'Separate B&W, colour and duplex printer assignments, or one printer for all',
  'You approve each paid order before it prints',
  'Scan and copy with your Windows scanner',
  'No account, no paid plans, no commission',
];

const svg = (id, cls = 'icon-svg') => `<svg class="${cls}" width="24" height="24" aria-hidden="true"><use href="/assets/icons/sprite.svg#${id}"></use></svg>`;

export default function renderPrintShop() {
  const trail = [{ name: 'Print Shop' }];
  const app = {
    '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: 'ToolShoppy Print', url: `https://toolshoppy.com${PATH}`,
    description: DESCRIPTION, applicationCategory: 'BusinessApplication', operatingSystem: 'Windows 10, Windows 11',
    softwareVersion: VERSION, fileSize: `${SIZE_MB} MB`,
    downloadUrl: DOWNLOAD_URL, offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' },
  };
  return `${head({ title: TITLE, description: DESCRIPTION, path: PATH, adFree: true, keywords: 'print shop software free, qr code printing, cyber cafe print software, upi print shop, akshaya centre tools', schemas: [app, breadcrumbSchema(trail, PATH), faqSchema(FAQS)] })}
<body class="tool-experience">
${header()}
<main class="tool-page container">
  ${breadcrumbNav(trail)}
  <div class="hero ps-hero">
    <span class="hero-badge">${svg('sparkles')} Free for every shop · No signup</span>
    <h1>Free <span class="hero-accent">Print Shop Software</span> and Counter Tools</h1>
    <p>For print shops, cyber cafes and Akshaya centres. Customers scan, upload and pay by UPI; you approve and print.</p>
    <div class="ps-hero-actions">
      <a class="btn ps-btn-light" href="#download">${svg('download')} Download for Windows</a>
      <a class="btn ps-btn-ghost" href="#vendor-guide">Set up your shop</a>
    </div>
  </div>

  <section class="tool-card-main ps-download" id="download">
    <div class="ps-download-head">
      <span class="icon-tile icon-tile--lg icon-tile--rose">${svg('qrcode')}</span>
      <div>
        <h2>ToolShoppy Print for Windows</h2>
        <ul class="ps-meta">
          <li>Version ${VERSION}</li>
          <li>About ${SIZE_MB} MB</li>
          <li>Windows 10 or 11, 64-bit</li>
          <li>Free</li>
        </ul>
      </div>
    </div>
    <a class="btn btn-primary btn-block ps-download-btn" id="psDownload" href="${DOWNLOAD_URL}">${svg('download')} Download ToolShoppy Print</a>
    <p class="ct-help ps-center">One ZIP file from GitHub with everything inside. Then follow the <a href="#install">install steps</a>.</p>
    <ul class="ps-features">
${FEATURES.map((f) => `      <li>${svg('check')} <span>${esc(f)}</span></li>`).join('\n')}
    </ul>
    <p class="ps-note">${svg('info-circle')} <span><strong>Before you serve customers:</strong> print test pages on your own printer. The app cannot confirm that a payment arrived, and Windows warns you because it is not code-signed yet.</span></p>
    <details class="ps-sha">
      <summary>Check the file (SHA-256)</summary>
      <p>In PowerShell, run <code>Get-FileHash ToolShoppy-Print.zip</code> and compare:</p>
      <code>${SHA256}</code>
    </details>
    <div class="trust-badge">${svg('lock')} Online files pass through ToolShoppy and expire 6 hours after upload</div>
  </section>

  <section class="content-section" id="vendor-guide" aria-labelledby="vendor-guide-title">
    <h2 id="vendor-guide-title">Start taking orders: a guide for shop owners</h2>
    <p>You need a Windows PC, a working printer, internet and a UPI ID. No account, registration form or commission.</p>
    <div class="ps-guide">
${ONBOARDING.map(([id, title, body]) => `      <div class="ps-step-card" id="${id}"><h3>${esc(title)}</h3><p>${body}</p></div>`).join('\n')}
    </div>
    <p class="ps-note">${svg('info-circle')} <span><strong>For every real order:</strong> check your UPI app before approving. “I have paid” is a customer claim, not payment confirmation. Keep the app and internet running; pause online orders when you cannot accept new work.</span></p>
    <p class="ct-help">Online files pass through ToolShoppy and expire 6 hours after upload. An offline shop PC deletes expired files when it next starts. <a href="/privacy/">Read the privacy policy</a>. Need more detail? <a href="#guide">See the full setup guide and troubleshooting</a>.</p>
  </section>

  <section class="content-section" id="guide">
    <h2>Setup guide for shop owners</h2>
    <nav class="chip-row ps-toc" aria-label="Guide sections">
${GUIDE.map(([id, label]) => `      <a class="chip" href="#${id}">${esc(label)}</a>`).join('\n')}
    </nav>
    <div class="ps-guide">
${GUIDE.map(([id, , title, steps]) => `      <div class="ps-step-card" id="${id}">
        <h3>${esc(title)}</h3>
        <ol class="ps-steps">
${steps.map((s) => `          <li>${s}</li>`).join('\n')}
        </ol>
      </div>`).join('\n')}
    </div>
  </section>

  <section class="content-section">
    <h2>For customers</h2>
    <div class="ps-step-card">
      <ol class="ps-steps">
        <li>Scan the shop’s online QR using mobile data or any Wi-Fi. For its Wi-Fi QR, join the shop network first.</li>
        <li>Add your files, choose colour, sides and copies, and check the price.</li>
        <li>Pay by UPI, return to the page and press <strong>I have paid</strong>.</li>
        <li>Wait for <strong>Ready to collect</strong> and show your order code.</li>
      </ol>
    </div>
    <p class="ct-help">Need to shrink, merge or scan a file first? Use the tools below on your own phone.</p>
  </section>

  <section class="content-section">
    <h2>Counter tools, free in your browser</h2>
    <div class="related-tools">
${TOOLS.map(([href, icon, tile, title, desc]) => `      <a href="${href}">
        <span class="icon-tile icon-tile--sm icon-tile--${tile}">${svg(icon)}</span>
        ${esc(title)}
        <span class="related-desc">${esc(desc)}</span>
      </a>`).join('\n')}
    </div>
  </section>

  <div class="content-section seo-faq">
    <h2>Frequently asked questions</h2>
${FAQS.map(([q, a]) => `    <div class="faq-item"><h3>${esc(q)}</h3><p>${esc(a)}</p></div>`).join('\n')}
  </div>

  <section class="content-section">
    <h2>Software credits</h2>
    <p class="ct-help">ToolShoppy Print includes Node.js, and uses SumatraPDF (GNU GPL v3, <a href="https://github.com/sumatrapdfreader/sumatrapdf" rel="noopener">source code</a>) to send pages to the printer. Licence notices are in the <code>licences</code> folder of the download.</p>
  </section>
</main>
${siteFooter(2026)}
${scripts({})}
</body>
</html>
`;
}
