// Page copy and markup for the counter tools. Rendered by scripts/build-counter-tools.mjs;
// each tool's behaviour lives in assets/js/counter/<file>.js. Edit here, then rebuild.

const icon = (id, size = 24) => `<svg class="icon-svg" width="${size}" height="${size}" aria-hidden="true"><use href="/assets/icons/sprite.svg#${id}"></use></svg>`;

const drop = (id, tile, cta, hint, accept, multiple = false) => `      <div class="drop-zone" id="${id}Drop">
        <div class="icon"><span class="icon-tile icon-tile--sm icon-tile--${tile}">${icon('upload')}</span></div>
        <div class="dz-cta">${cta}</div>
        <p>or drop here</p>
        <p class="drop-zone-hint">${hint}</p>
        <input type="file" id="${id}File" accept="${accept}"${multiple ? ' multiple' : ''}>
      </div>`;

const camera = (id) => `      <label class="btn btn-block ct-camera" for="${id}Camera">${icon('scan', 20)} Take a photo with the camera</label>
      <input type="file" id="${id}Camera" accept="image/*" capture="environment" class="ct-hidden-input">`;

const field = (id, label, control) => `          <div class="calc-field"><label for="${id}">${label}</label>
            ${control}</div>`;
const input = (id, label, attrs = 'type="text"') => field(id, label, `<input id="${id}" ${attrs}>`);
const select = (id, label, options) => field(id, label, `<select id="${id}">${options.map(([v, t, s]) => `<option value="${v}"${s ? ' selected' : ''}>${t}</option>`).join('')}</select>`);
const area = (id, label, rows = 3, ph = '') => field(id, label, `<textarea id="${id}" rows="${rows}" placeholder="${ph}"></textarea>`);
const msg = (id) => `        <p id="${id}" class="ct-msg" role="status"></p>`;

const R = {
  scan: { href: '/tools/pdf/scan-to-pdf/', title: 'Scan to PDF', desc: 'Camera photos to a clean PDF', icon: 'scan', tile: 'teal' },
  idcard: { href: '/tools/pdf/id-card-print/', title: 'ID Card on A4', desc: 'Front and back on one page', icon: 'id', tile: 'blue' },
  sheet: { href: '/tools/image/passport-photo-sheet/', title: 'Passport Photo Sheet', desc: 'Many photos on one print', icon: 'photo', tile: 'cyan' },
  sign: { href: '/tools/image/signature-cleaner/', title: 'Signature Cleaner', desc: 'Clean signature, no background', icon: 'signature', tile: 'indigo' },
  nup: { href: '/tools/pdf/pages-per-sheet/', title: 'Pages per Sheet', desc: '2 to 16 pages on one A4', icon: 'stack-2', tile: 'amber' },
  bill: { href: '/tools/finance/bill-maker/', title: 'Bill Maker', desc: 'Bills with a UPI QR code', icon: 'receipt', tile: 'green' },
  resume: { href: '/tools/misc/resume-maker/', title: 'Resume Maker', desc: 'Simple resume to PDF', icon: 'file-text', tile: 'violet' },
  verify: { href: '/tools/pdf/verify-signature/', title: 'Verify PDF Signature', desc: 'Check Indian digital signatures', icon: 'shield-lock', tile: 'emerald' },
  compress: { href: '/tools/image/compress/', title: 'Compress Image', desc: 'Reach an exact KB size', icon: 'arrows-minimize', tile: 'indigo' },
  pdfcompress: { href: '/tools/pdf/compress/', title: 'Compress PDF', desc: 'Reduce PDF file size', icon: 'file-zip', tile: 'orange' },
  merge: { href: '/tools/pdf/merge/', title: 'Merge PDF', desc: 'Combine PDFs into one', icon: 'link', tile: 'amber' },
  unlock: { href: '/tools/pdf/unlock/', title: 'Unlock PDF', desc: 'Remove a password you know', icon: 'lock-open', tile: 'rose' },
  passport: { href: '/tools/image/passport-photo/', title: 'Passport Photo Maker', desc: 'India, UAE, US & UK', icon: 'photo', tile: 'blue' },
  govt: { href: '/tools/image/govt-photo/', title: 'Govt Photo Resizer', desc: 'PSC, UPSC, PAN presets', icon: 'id', tile: 'teal' },
  bg: { href: '/tools/image/background-remove/', title: 'Remove Background', desc: 'Cut out the subject', icon: 'background', tile: 'violet' },
};
const rel = (...keys) => keys.map((k) => R[k]);

const IMG_TRAIL = [{ name: 'Image Tools', href: '/tools/image/' }];
const PDF_TRAIL = [{ name: 'PDF Tools', href: '/tools/pdf/' }];
const SHOP_BOX = `      <div class="info-box">
        <p><strong>Running a print shop?</strong></p>
        <p>Take customer uploads by QR code and print from your own laptop. <a href="/print-shop/">ToolShoppy Print is free</a>.</p>
      </div>`;
const box = (title, items) => `      <div class="info-box">
        <p><strong>${title}</strong></p>
        <ul>
${items.map((i) => `          <li>${i}</li>`).join('\n')}
        </ul>
      </div>
${SHOP_BOX}`;

const PDF_LIB = '/assets/libs/pdf-lib.min.js';

export default [
  {
    js: 'scan-to-pdf',
    catalog: { id: 'scan-to-pdf', cat: 'pdf', name: 'scan to pdf document scanner camera photo scan mobile', icon: 'scan', tile: 'teal', title: 'Scan to PDF', desc: 'Camera photos to a clean PDF', badge: 'New', akshaya: true },
    path: '/tools/pdf/scan-to-pdf/', trail: PDF_TRAIL, crumbName: 'Scan to PDF',
    title: 'Scan to PDF Online Free | Phone Camera Document Scanner | ToolShoppy',
    description: 'Turn phone photos of documents into a straight, clean A4 PDF. Drag the four corners, remove shadows, add more pages. Free, no signup, photos never leave your device.',
    name: 'Document Scanner', h1: 'Scan Documents to PDF',
    intro: 'Photograph a page, drag the four corners to its edges, and get a straight, clean A4 PDF. Add as many pages as you need. Everything happens on your device.',
    keywords: 'scan to pdf, document scanner online, phone camera scanner, scan document with phone, photo to scanned pdf',
    icon: 'scan', tile: 'teal', libs: [PDF_LIB],
    trust: 'Your photos never leave your device',
    tool: `${camera('scan')}
${drop('scan', 'teal', 'Choose document photos', 'JPG, PNG, WebP · several at once', 'image/*', true)}
      <div id="scanEdit" class="ct-panel" hidden>
        <p class="ct-help">Drag each red circle to a corner of the paper. <span id="scanQueue"></span></p>
        <div id="scanCorners"></div>
        <div class="ct-actions">
          <button type="button" class="btn" id="scanRotate">${icon('refresh', 18)} Rotate</button>
          <button type="button" class="btn" id="scanFull">Use whole photo</button>
          <button type="button" class="btn" id="scanSkip">Skip</button>
          <button type="button" class="btn btn-accent" id="scanAdd">Add page</button>
        </div>
      </div>
      <div id="scanPages" class="ct-panel" hidden>
        <ol id="scanList" class="ct-thumbs" aria-label="Scanned pages"></ol>
        <div class="calc-row">
${select('scanMode', 'Look', [['bright', 'Brighten', true], ['original', 'Original colours'], ['gray', 'Grayscale'], ['bw', 'Black &amp; white']])}
${select('scanPaper', 'Page', [['a4', 'A4 with margin', true], ['fit', 'Same shape as the scan']])}
        </div>
        <button type="button" class="btn btn-accent btn-block" id="scanDownload">Download PDF</button>
      </div>
${msg('scanMsg')}`,
    sidebar: box('For a sharp scan', ['Lay the page flat on a darker surface', 'Use daylight or two lamps to avoid shadows', 'Hold the phone straight above the page']),
    steps: ['Tap <strong>Take a photo</strong>, or choose photos you already have.', 'Drag the four circles to the corners of the page, then press <strong>Add page</strong>.', 'Repeat for every page. Reorder or remove pages in the list.', 'Pick a look and press <strong>Download PDF</strong>.'],
    sections: [
      ['Scanning with a phone instead of a scanner', '<p>A phone photo of a document is usually tilted, has the table around it and is darker on one side. This tool fixes all three: you mark the four corners, the page is stretched back into a rectangle, and the <strong>Brighten</strong> or <strong>Black &amp; white</strong> looks even out the paper. The corners are set by hand, so the result is predictable even with pale paper on a pale table.</p>'],
      ['Meeting a portal size limit', '<p>Many application portals accept only small PDFs. Black &amp; white and grayscale pages are smaller than colour ones. If the file is still too big, run it through <a href="/tools/pdf/compress/">Compress PDF</a> and open the result to confirm the text is still readable before you submit it.</p>'],
    ],
    faqs: [
      ['Are my documents uploaded?', 'No. The photos are processed and the PDF is built in your browser. Nothing is sent to ToolShoppy.'],
      ['Can I scan several pages into one PDF?', 'Yes. Add photos one by one or all together. Each becomes a page, and you can change the order before downloading.'],
      ['Does it work with my flatbed scanner?', 'A website cannot control a scanner. Scan with your scanner software and merge the files here, or use the Scan button in ToolShoppy Print on a Windows laptop.'],
      ['Does it work offline?', 'After you have opened the page once, the installed app or browser can usually load it again without a connection.'],
    ],
    related: rel('idcard', 'pdfcompress', 'merge', 'verify'),
  },
  {
    js: 'id-card-print',
    catalog: { id: 'id-card-print', cat: 'pdf', name: 'id card print front and back on a4 aadhaar pan voter id card copy', icon: 'id', tile: 'blue', title: 'ID Card on A4', desc: 'Front and back on one page', badge: 'New', akshaya: true },
    path: '/tools/pdf/id-card-print/', trail: PDF_TRAIL, crumbName: 'ID Card on A4',
    title: 'Print ID Card Front and Back on One A4 Page Free | ToolShoppy',
    description: 'Put the front and back of an ID card on one A4 page at real card size. Crop each side by its corners, then download a PDF. Free, private, nothing uploaded.',
    name: 'ID Card A4 Maker', h1: 'ID Card Front and Back on A4',
    intro: 'Photograph both sides of a card and get one A4 page with each side at real card size, ready to print and attach to an application.',
    keywords: 'id card front and back on one page, print aadhaar both sides, id card copy a4, voter id copy print',
    icon: 'id', tile: 'blue', libs: [PDF_LIB],
    trust: 'Card photos never leave your device',
    tool: `      <div class="ct-two">
        <div class="ct-slot">
          <h2 class="ct-slot-title">Front</h2>
          <label class="btn btn-block" for="idFrontFile">Choose or take photo</label>
          <input type="file" id="idFrontFile" accept="image/*" class="ct-hidden-input">
          <canvas id="idFrontView" class="ct-preview" hidden aria-label="Front side preview"></canvas>
        </div>
        <div class="ct-slot">
          <h2 class="ct-slot-title">Back</h2>
          <label class="btn btn-block" for="idBackFile">Choose or take photo</label>
          <input type="file" id="idBackFile" accept="image/*" class="ct-hidden-input">
          <canvas id="idBackView" class="ct-preview" hidden aria-label="Back side preview"></canvas>
        </div>
      </div>
      <div id="idEdit" class="ct-panel" hidden>
        <p class="ct-help">Drag the circles to the corners of the card (<strong id="idSide">front</strong>).</p>
        <div id="idCorners"></div>
        <div class="ct-actions">
          <button type="button" class="btn" id="idRotate">${icon('refresh', 18)} Rotate</button>
          <button type="button" class="btn" id="idFull">Use whole photo</button>
          <button type="button" class="btn btn-accent" id="idUse">Use this</button>
        </div>
      </div>
      <div class="calc-row">
${select('idMode', 'Colour', [['original', 'Colour', true], ['gray', 'Grayscale']])}
${select('idBorder', 'Outline', [['1', 'Thin cutting line', true], ['0', 'None']])}
      </div>
      <button type="button" class="btn btn-accent btn-block" id="idDownload" disabled>Download A4 PDF</button>
${msg('idMsg')}`,
    sidebar: box('Printing tips', ['Print at <strong>100%</strong> or “Actual size”', 'Do not choose “Fit to page”', 'Card size used: 85.6 × 54 mm']),
    steps: ['Add a photo of the front and mark the card’s four corners.', 'Do the same for the back.', 'Choose colour or grayscale.', 'Download the PDF and print it at actual size.'],
    sections: [
      ['Real card size, both sides together', '<p>Most Indian photo ID cards are the same size as a bank card, 85.6 × 54 mm. The page places the front above the back at exactly that size, so a copy looks like the card and fits the box on most application forms.</p>'],
      ['Handle ID copies carefully', '<p>An ID copy can be misused. Make only the copies you need, write the purpose and date across a copy where the receiving office allows it, and delete downloaded files from shared computers. For Aadhaar, ask whether a masked Aadhaar is accepted.</p>'],
    ],
    faqs: [
      ['Is my ID card uploaded anywhere?', 'No. Both photos are cropped and placed on the page inside your browser.'],
      ['Why is my printout smaller than the card?', 'The printer dialog was probably set to “Fit to page”. Print at 100% or Actual size.'],
      ['Can I print only one side?', 'Yes. Add just the front and download; the back area stays empty.'],
      ['Does this make a valid ID?', 'No. It is only a photocopy layout. It does not change or certify the card.'],
    ],
    related: rel('scan', 'sheet', 'verify', 'unlock'),
  },
  {
    js: 'passport-photo-sheet',
    catalog: { id: 'passport-photo-sheet', cat: 'image', name: 'passport photo sheet print 4x6 a4 multiple photos stamp size', icon: 'photo', tile: 'cyan', title: 'Passport Photo Sheet', desc: 'Many photos on one print', badge: 'New', akshaya: true },
    path: '/tools/image/passport-photo-sheet/', trail: IMG_TRAIL, crumbName: 'Passport Photo Sheet',
    title: 'Passport Photo Print Sheet 4x6 and A4 Free | ToolShoppy',
    description: 'Arrange passport or stamp size photos on a 4×6 inch or A4 sheet with cutting lines. Position the face, download a 300 DPI JPG or PDF. Free and private.',
    name: 'Passport Photo Sheet Maker', h1: 'Passport Photo Print Sheet',
    intro: 'Place one portrait as many copies on a 4×6 inch photo paper or an A4 sheet, with thin cutting lines, at 300 DPI.',
    keywords: 'passport photo sheet, 4x6 passport photo print, 8 passport photos on 4x6, passport photos on a4, stamp size photo print',
    icon: 'photo', tile: 'cyan', libs: [PDF_LIB],
    trust: 'Your photo never leaves your device',
    tool: `${drop('pp', 'cyan', 'Choose a portrait', 'JPG, PNG, WebP', 'image/*')}
      <div id="ppUi" class="ct-panel" hidden>
        <div class="calc-row">
${select('ppSize', 'Photo size', [['35x45', '35 × 45 mm (passport)', true], ['51x51', '2 × 2 inch'], ['25x35', '25 × 35 mm (stamp)'], ['35x35', '35 × 35 mm']])}
${select('ppSheet', 'Paper', [['4x6', '4 × 6 inch photo paper', true], ['a4', 'A4']])}
${input('ppCount', 'Copies (blank = fill)', 'type="number" min="1" max="60" inputmode="numeric"')}
        </div>
        <p class="ct-help">Drag the picture to position the face. Use the slider to zoom.</p>
        <canvas id="ppFrame" class="ct-frame" tabindex="0" aria-label="Photo position. Drag, or use arrow keys."></canvas>
        <div class="calc-field"><label for="ppZoom">Zoom</label><input type="range" id="ppZoom" min="100" max="300" value="100"></div>
        <canvas id="ppPreview" class="ct-preview" aria-label="Sheet preview"></canvas>
        <div class="ct-actions">
          <button type="button" class="btn btn-accent" id="ppJpg">Download JPG (300 DPI)</button>
          <button type="button" class="btn" id="ppPdf">Download PDF</button>
        </div>
      </div>
${msg('ppMsg')}`,
    sidebar: box('How many fit', ['35 × 45 mm: 8 on 4×6, 30 on A4', 'Print at 100%, no “fit to page”', 'Photo paper gives the best result']),
    steps: ['Choose a clear, front-facing portrait.', 'Pick the photo size and paper.', 'Drag and zoom until the face sits correctly in the frame.', 'Download the sheet and print it at actual size.'],
    sections: [
      ['What this tool does and does not do', '<p>It lays copies of your photo on a print sheet. It does not change the background, retouch the face or check the photo against an official rule. If you need a plain background first, use <a href="/tools/image/background-remove/">Remove Background</a>, and check head size and position against the current instructions of the office you are applying to.</p>'],
      ['Printing at a shop', '<p>The JPG is 300 dots per inch at the true paper size, which a photo lab or a shop printer can print directly. Ask for “actual size” or “no scaling”, otherwise each photo comes out a few millimetres off.</p>'],
    ],
    faqs: [
      ['How many passport photos fit on a 4×6 sheet?', 'Eight photos of 35 × 45 mm, or two of 2 × 2 inch with room to spare for cutting.'],
      ['Is my photo uploaded?', 'No. The sheet is drawn in your browser.'],
      ['Can I print fewer than a full sheet?', 'Yes. Type the number of copies. Leave it blank to fill the sheet.'],
      ['Will every office accept it?', 'Requirements differ. Check size, background and head position in the official instructions before printing.'],
    ],
    related: rel('passport', 'bg', 'govt', 'idcard'),
  },
  {
    js: 'signature-cleaner',
    catalog: { id: 'signature-cleaner', cat: 'image', name: 'signature cleaner remove background from signature transparent png sign photo', icon: 'signature', tile: 'indigo', title: 'Signature Cleaner', desc: 'Clean signature, no background', badge: 'New', akshaya: true },
    path: '/tools/image/signature-cleaner/', trail: IMG_TRAIL, crumbName: 'Signature Cleaner',
    title: 'Remove Background from Signature Online Free | ToolShoppy',
    description: 'Turn a phone photo of your signature into clean ink on a white or transparent background, trimmed and resized for forms. Free, private, no upload.',
    name: 'Signature Cleaner', h1: 'Clean Up a Signature Photo',
    intro: 'Photograph your signature on white paper and get just the ink, on white or transparent, trimmed to size for an application form.',
    keywords: 'remove background from signature, signature transparent png, signature for online form, clean signature photo',
    icon: 'signature', tile: 'indigo', libs: [],
    trust: 'Your signature never leaves your device',
    tool: `${drop('sg', 'indigo', 'Choose a photo of your signature', 'Dark pen on white paper works best', 'image/*')}
      <div id="sgEdit" class="ct-panel" hidden>
        <p class="ct-help">Drag the circles around the signature, leaving a little space.</p>
        <div id="sgCorners"></div>
        <div class="calc-row">
          <div class="calc-field"><label for="sgStrength">Keep faint strokes</label><input type="range" id="sgStrength" min="0" max="100" value="50"></div>
${select('sgInk', 'Ink', [['black', 'Black', true], ['blue', 'Blue'], ['original', 'As photographed']])}
${select('sgBg', 'Background', [['white', 'White', true], ['transparent', 'Transparent']])}
${input('sgWidth', 'Width in pixels', 'type="number" min="50" max="2000" value="600" inputmode="numeric"')}
        </div>
        <p class="ct-help">Result</p>
        <canvas id="sgOut" class="ct-preview ct-checker" aria-label="Cleaned signature"></canvas>
        <div class="ct-actions">
          <button type="button" class="btn btn-accent" id="sgPng">Download PNG</button>
          <button type="button" class="btn" id="sgJpg">Download JPG</button>
        </div>
      </div>
${msg('sgMsg')}`,
    sidebar: box('Best results', ['Black or blue pen, plain white paper', 'Even light, no shadow across the ink', 'Check the form’s pixel and KB limits']),
    steps: ['Sign on white paper and photograph it.', 'Mark the area around the signature.', 'Adjust the slider until the strokes are clean.', 'Download PNG or JPG.'],
    sections: [
      ['Sizing for application forms', '<p>Forms often ask for a signature of a set pixel width and a maximum file size. Set the width here. If the JPG is still above the limit, run it through the <a href="/tools/image/compress/">image compressor</a>.</p>'],
      ['A cleaned signature is not a digital signature', '<p>This produces a picture of your handwriting. It has no cryptographic proof and is different from the digital signature on government PDFs, which you can check with <a href="/tools/pdf/verify-signature/">Verify PDF Signature</a>. Share signature images only where you trust the recipient.</p>'],
    ],
    faqs: [
      ['Is my signature stored?', 'No. It is processed in your browser and is gone when you close the page.'],
      ['Which format should I choose?', 'JPG with a white background for most forms. Transparent PNG for placing on a document.'],
      ['Parts of my signature disappear. What can I do?', 'Move the “Keep faint strokes” slider to the right, or photograph it again in better light.'],
      ['Shadows turn black. What can I do?', 'Move the slider to the left, or retake the photo without a shadow.'],
    ],
    related: rel('compress', 'govt', 'verify', 'bg'),
  },
  {
    js: 'pages-per-sheet',
    catalog: { id: 'pages-per-sheet', cat: 'pdf', name: 'pages per sheet n-up pdf 2 4 6 9 16 pages on one a4 save paper mini print', icon: 'stack-2', tile: 'amber', title: 'Pages per Sheet', desc: '2 to 16 pages on one A4', badge: 'New', akshaya: true },
    path: '/tools/pdf/pages-per-sheet/', trail: PDF_TRAIL, crumbName: 'Pages per Sheet',
    title: 'Multiple Pages per Sheet PDF Free | 2, 4, 6, 9, 16 Up | ToolShoppy',
    description: 'Put 2, 4, 6, 9 or 16 PDF pages or photos on each A4 sheet to save paper. Text stays sharp. Free, no signup, files never leave your device.',
    name: 'Pages per Sheet', h1: 'Multiple Pages on One Sheet',
    intro: 'Combine 2 to 16 pages onto each A4 side to save paper and ink on notes, handouts and drafts.',
    keywords: 'multiple pages per sheet pdf, 4 pages on one page, n-up pdf, mini print pdf, 2 pages per sheet',
    icon: 'stack-2', tile: 'amber', libs: [PDF_LIB],
    trust: 'Your files never leave your device',
    tool: `${drop('np', 'amber', 'Choose PDFs or images', 'PDF, JPG, PNG · several at once', 'application/pdf,image/jpeg,image/png', true)}
      <div id="npUi" class="ct-panel" hidden>
        <ol id="npList" class="ct-files" aria-label="Files in print order"></ol>
        <div class="calc-row">
${select('npCount', 'Pages per sheet', [['2', '2'], ['4', '4', true], ['6', '6'], ['9', '9'], ['16', '16']])}
${select('npBorder', 'Frame', [['1', 'Thin frame', true], ['0', 'None']])}
        </div>
        <div class="stat-pills"><span class="stat-pill">Pages in<strong id="npIn">0</strong></span><span class="stat-pill">Sheets out<strong id="npOut">0</strong></span></div>
        <div class="ct-actions">
          <button type="button" class="btn btn-accent" id="npDownload">Download PDF</button>
          <button type="button" class="btn" id="npClear">Start again</button>
        </div>
      </div>
${msg('npMsg')}`,
    sidebar: box('Which number?', ['2 up: comfortable to read', '4 up: notes and slides', '9 or 16 up: quick revision, small text']),
    steps: ['Add one or more PDFs or images.', 'Choose how many pages go on each sheet.', 'Download the new PDF.', 'Print it, on both sides if you want to halve the paper again.'],
    sections: [
      ['Text stays sharp', '<p>PDF pages are placed as pages, not turned into pictures, so text remains crisp when printed. Two and six up use landscape sheets; four, nine and sixteen up use portrait sheets.</p>'],
      ['Password-protected files', '<p>Locked PDFs cannot be rearranged. If you know the password, remove it with <a href="/tools/pdf/unlock/">Unlock PDF</a> first.</p>'],
    ],
    faqs: [
      ['Are my files uploaded?', 'No. The new PDF is assembled in your browser.'],
      ['Can I mix PDFs and photos?', 'Yes. Pages follow the order of the files in the list.'],
      ['Will links and form fields work in the result?', 'No. The result is meant for printing; interactive parts are not carried over.'],
      ['How much paper does 4 up save?', 'A 40 page file fits on 10 sides, or 5 sheets if you print both sides.'],
    ],
    related: rel('merge', 'pdfcompress', 'unlock', 'scan'),
  },
  {
    js: 'bill-maker',
    catalog: { id: 'bill-maker', cat: 'finance', name: 'bill maker invoice generator shop receipt upi qr code gst', icon: 'receipt', tile: 'green', title: 'Bill Maker', desc: 'Bills with a UPI QR code', badge: 'New', akshaya: true },
    path: '/tools/finance/bill-maker/', trail: [{ name: 'Finance', href: '/tools/finance/' }], crumbName: 'Bill Maker',
    title: 'Free Bill Maker with UPI QR Code | Shop Receipt PDF | ToolShoppy',
    description: 'Make a shop bill or receipt with items, discount, tax and a UPI QR code for the exact total. Print or save as PDF. Free, no signup, stays on your device.',
    name: 'Bill Maker', h1: 'Bill Maker with UPI QR',
    intro: 'Type the items, add your UPI ID, and print a clear bill with a QR code that fills in the exact amount.',
    keywords: 'bill maker, free invoice generator india, bill with upi qr code, shop receipt maker, print bill online',
    icon: 'receipt', tile: 'green', libs: ['/assets/libs/qrcode-generator.min.js'],
    trust: 'Bill details stay on your device',
    tool: `      <div class="ct-panel">
        <h2 class="ct-slot-title">Your shop</h2>
        <div class="calc-row">
${input('blShop', 'Shop name', 'type="text" maxlength="60" autocomplete="organization"')}
${input('blPhone', 'Phone', 'type="tel" maxlength="30"')}
${input('blVpa', 'UPI ID (optional)', 'type="text" maxlength="80" placeholder="name@bank" autocomplete="off"')}
        </div>
${area('blAddress', 'Address', 2)}
${input('blGstin', 'GSTIN (optional)', 'type="text" maxlength="20"')}
        <h2 class="ct-slot-title">This bill</h2>
        <div class="calc-row">
${input('blNumber', 'Bill number', 'type="text" maxlength="20"')}
${input('blDate', 'Date', 'type="date"')}
${input('blCustomer', 'Customer (optional)', 'type="text" maxlength="60"')}
        </div>
        <div class="ct-items" id="blItems" role="group" aria-label="Items"></div>
        <button type="button" class="btn" id="blAdd">${icon('plus', 18)} Add item</button>
        <div class="calc-row">
${input('blDiscount', 'Discount ₹', 'type="number" min="0" step="0.01" inputmode="decimal"')}
${input('blTax', 'Tax %', 'type="number" min="0" max="100" step="0.01" inputmode="decimal"')}
${select('blPaper', 'Paper', [['a4', 'A4', true], ['a5', 'A5'], ['80', '80 mm receipt roll']])}
        </div>
        <div class="stat-pills"><span class="stat-pill">Total<strong id="blTotal">₹0.00</strong></span></div>
        <div class="ct-actions">
          <button type="button" class="btn btn-accent" id="blPrint">Print or save as PDF</button>
          <button type="button" class="btn" id="blNew">New bill</button>
        </div>
      </div>
${msg('blMsg')}`,
    sidebar: box('Good to know', ['Shop details are remembered on this device', 'Customer details are not saved', 'The QR does not confirm payment: check your UPI app']),
    steps: ['Fill in your shop details once.', 'Add items with quantity and price.', 'Add discount or tax if they apply.', 'Press Print, or choose “Save as PDF” in the print window.'],
    sections: [
      ['About the UPI QR code', '<p>When you enter a UPI ID, the bill carries a QR code containing your ID, the total and the bill number. The customer scans it with a UPI app. The bill cannot know whether money arrived, so check your own app or bank message before handing over goods.</p>'],
      ['Tax invoices', '<p>This is a simple bill maker. A GST tax invoice has required fields such as HSN or SAC codes and the CGST, SGST or IGST split, which this tool does not produce. Registered businesses should check the current GST invoice rules or ask their accountant.</p>'],
    ],
    faqs: [
      ['Is the bill saved online?', 'No. Nothing is sent anywhere. Only your shop details and last bill number are kept in this browser.'],
      ['How do I get a PDF?', 'Press Print and choose “Save as PDF” or “Microsoft Print to PDF” as the printer.'],
      ['Can I use my language?', 'Yes. Type item names in any language your device can show; the printed bill uses your device’s fonts.'],
      ['Does it work on a thermal printer?', 'Choose the 80 mm paper option and pick your receipt printer in the print window. Check one test print first.'],
    ],
    related: rel('resume', 'nup', 'scan', 'idcard'),
  },
  {
    js: 'resume-maker',
    catalog: { id: 'resume-maker', cat: 'misc', name: 'resume maker cv biodata builder job application pdf', icon: 'file-text', tile: 'violet', title: 'Resume Maker', desc: 'Simple resume to PDF', badge: 'New', akshaya: true },
    path: '/tools/misc/resume-maker/', trail: [{ name: 'More Tools', href: '/tools/misc/' }], crumbName: 'Resume Maker',
    title: 'Free Resume Maker Online | Download PDF, No Signup | ToolShoppy',
    description: 'Fill a short form and get a clean one or two page resume or bio-data as PDF. Three layouts, any language, no signup, saved only on your device.',
    name: 'Resume Maker', h1: 'Free Resume Maker',
    intro: 'Fill in your details, see the resume update as you type, and save it as a PDF. No account, no watermark.',
    keywords: 'resume maker free, cv builder no signup, bio data maker, resume pdf download, fresher resume',
    icon: 'file-text', tile: 'violet', libs: [],
    trust: 'Your details stay on your device',
    tool: `      <div class="ct-panel" id="rsForm">
        <div class="calc-row">
${input('rsName', 'Full name', 'type="text" maxlength="60" autocomplete="name"')}
${input('rsRole', 'Job title you want', 'type="text" maxlength="60"')}
        </div>
        <div class="calc-row">
${input('rsPhone', 'Phone', 'type="tel" maxlength="30" autocomplete="tel"')}
${input('rsEmail', 'Email', 'type="email" maxlength="80" autocomplete="email"')}
${input('rsPlace', 'City', 'type="text" maxlength="60"')}
        </div>
${area('rsSummary', 'Short profile', 3, 'Two or three sentences about you')}
${area('rsExperience', 'Experience', 5, 'One job per block. First line: Job title | Company | 2022-2025\nNext lines: what you did\nLeave a blank line between jobs')}
${area('rsEducation', 'Education', 4, 'Course | School or college | Year\nOne per line')}
${area('rsSkills', 'Skills', 2, 'Typing, Tally, Customer service')}
${area('rsLanguages', 'Languages', 1, 'English, Hindi, Malayalam')}
${area('rsPersonal', 'Personal details (optional)', 3, 'Date of birth: \nAddress: ')}
        <div class="calc-row">
${select('rsStyle', 'Layout', [['classic', 'Classic', true], ['modern', 'Modern'], ['compact', 'Compact']])}
${select('rsDeclare', 'Declaration', [['0', 'No declaration', true], ['1', 'Add a declaration']])}
        </div>
        <div class="ct-actions">
          <button type="button" class="btn btn-accent" id="rsPrint">Print or save as PDF</button>
          <button type="button" class="btn" id="rsClear">Clear my details</button>
        </div>
      </div>
      <p class="ct-help">Preview</p>
      <iframe id="rsPreview" class="ct-sheet" title="Resume preview" sandbox="allow-same-origin"></iframe>
${msg('rsMsg')}`,
    sidebar: box('Tips', ['One page is enough for most freshers', 'Lead with your most recent work', 'Use “Clear my details” on shared computers']),
    steps: ['Type your name and contact details.', 'Add experience, education and skills.', 'Pick a layout and check the preview.', 'Press Print and choose “Save as PDF”.'],
    sections: [
      ['A layout recruiters and software can read', '<p>The resume is built from real text in a single column, so it stays selectable and searchable in the PDF. That helps application software read it. No layout can promise that a particular system will accept it.</p>'],
      ['Making it for someone else', '<p>Centres that prepare resumes for customers should press <strong>Clear my details</strong> before the next person, because the form is remembered on the device to protect against accidental refreshes.</p>'],
    ],
    faqs: [
      ['Is the resume maker free?', 'Yes. There is no payment, signup or watermark.'],
      ['Where is my data kept?', 'Only in this browser, until you press Clear my details.'],
      ['Can I write in Hindi or Malayalam?', 'Yes. The PDF is made by your browser’s print function, which uses your device’s fonts.'],
      ['How do I add a photo?', 'This version has no photo. Many employers prefer a resume without one.'],
    ],
    related: rel('bill', 'sheet', 'sign', 'merge'),
  },
  {
    js: 'verify-signature', module: true,
    // No ads or analytics here: people open identity documents on this page.
    private: true,
    catalog: { id: 'verify-signature', cat: 'pdf', name: 'verify pdf signature validate digital signature e-aadhaar certificate yellow question mark validity unknown', icon: 'shield-lock', tile: 'emerald', title: 'Verify PDF Signature', desc: 'Check Indian digital signatures', badge: 'New', akshaya: true },
    path: '/tools/pdf/verify-signature/', trail: PDF_TRAIL, crumbName: 'Verify PDF Signature',
    title: 'Verify PDF Digital Signature Free | e-Aadhaar, Certificates | ToolShoppy',
    description: 'Check the digital signature on Indian government PDFs against the CCA India roots, inside your browser. See if the file changed after signing. No upload, no ads.',
    name: 'PDF Signature Verifier', h1: 'Verify a PDF Digital Signature',
    intro: 'Check whether a signed PDF has been changed and whether its signer chains up to India’s CCA root certificates. The file is checked in your browser and is never uploaded.',
    keywords: 'verify pdf signature, validate digital signature, e-aadhaar signature validity unknown, check certificate signature india, cca india root',
    icon: 'shield-lock', tile: 'emerald', libs: [],
    trust: 'Checked on your device. No upload, ads or analytics on this page',
    tool: `${drop('vs', 'emerald', 'Choose a signed PDF', 'Use the original download, not a scan or screenshot', 'application/pdf')}
      <div id="vsResult" class="ct-panel" aria-live="polite"></div>
${msg('vsMsg')}`,
    sidebar: `      <div class="info-box">
        <p><strong>What this does not check</strong></p>
        <ul>
          <li>Whether the certificate was <strong>revoked</strong></li>
          <li>Whether the facts printed in the document are true</li>
          <li>Signatures made outside the CCA India system</li>
        </ul>
        <p style="margin-top:8px;">For anything important, also verify on the issuing department’s website.</p>
      </div>
${SHOP_BOX}`,
    steps: ['Download the original PDF from the issuing website or DigiLocker.', 'Choose the file here. Do not print-to-PDF, scan or compress it first.', 'Check that the signer named in the result is the office that should have issued it, then read each check.', 'If anything fails, get a fresh copy from the issuer.'],
    sections: [
      ['Why a reader shows “Validity unknown”', '<p>PDF readers trust a built-in list of certificate authorities. India’s Controller of Certifying Authorities (CCA) root is often not on that list, so a genuine government PDF can show a yellow question mark. This page compares the signer’s certificate chain with the CCA India root certificates published at cca.gov.in, which are stored with this website.</p>'],
      ['What the checks mean', '<p><strong>Unchanged</strong> means the bytes covered by the signature match exactly. <strong>Whole file covered</strong> means nothing was added after signing. <strong>Signature</strong> means the signer’s key really produced it. <strong>Trusted issuer</strong> means the certificates link up to a CCA India root. It does not mean a government office signed it: anyone holding an Indian signing certificate chains to the same root, so read the signer’s name. <strong>Dates</strong> compare the certificate’s validity with the signing time, which is the time stated by the signing computer and is not independently proven.</p>'],
      ['Limits of an in-browser check', '<p>A browser cannot normally download the certificate revocation lists, so a certificate that was cancelled after being issued will not be detected here. The result is information to help you decide, not a legal certification. ToolShoppy is independent and is not part of any government body.</p>'],
    ],
    faqs: [
      ['Is my document uploaded?', 'No. The file is read and checked by code running in your browser. This page also carries no advertising or analytics scripts.'],
      ['Why does my compressed or scanned copy fail?', 'Any change to the file, including re-saving or compressing it, breaks the signature. Use the original download.'],
      ['My e-Aadhaar has a password. Does it work?', 'The signature covers the locked file, so you can usually check it without the password. If the page cannot find the signature, tell us.'],
      ['Will you add a green tick to my PDF?', 'No. A stamped copy would not be digitally signed and could mislead people. Keep and share the original signed file.'],
      ['Is a passed result legal proof?', 'No. It does not check revocation and is not a certification. Verify with the issuer for important decisions.'],
    ],
    related: rel('scan', 'unlock', 'idcard', 'sign'),
  },
];
