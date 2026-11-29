(() => {
  'use strict';
  const $app = document.getElementById('app');
  const $toast = document.getElementById('toast');

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rs = (n) => '₹' + (Number.isInteger(n) ? String(n) : n.toFixed(2));
  const hhmm = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const icon = (id) => `<svg class="icon-svg" aria-hidden="true"><use href="/icons.svg#${id}"></use></svg>`;

  const S = { session: null, tab: 'orders', orders: [], stats: null, settings: null, printers: null, scanners: null, scan: null, scanChoice: { device: '', source: 'flatbed', color: 'color', printColor: false, copies: 1 }, scanBusy: '', installPrompt: null, showDone: false, loginError: '', lastPending: -1 };
  let pollTimer = null;
  let toastTimer = null;
  let audioCtx = null;

  async function api(path, { method = 'GET', body } = {}) {
    const init = { method };
    const opKey='online-action:'+path;
    if(method==='POST' && path.startsWith('/api/admin/orders/')) {
      let operation=sessionStorage.getItem(opKey);if(!operation){operation=crypto.randomUUID();sessionStorage.setItem(opKey,operation);}
      init.headers={'X-Operation-Id':operation};
    }
    if (body !== undefined) { init.body = JSON.stringify(body); init.headers = { ...init.headers, 'Content-Type': 'application/json' }; }
    const res = await fetch(path, init);
    let data = null;
    try { data = await res.json(); } catch (_) { /* ignore */ }
    if (!res.ok) {
      const e = new Error((data && data.error) || 'Something went wrong.');
      e.status = res.status;
      throw e;
    }
    if(res.ok) sessionStorage.removeItem(opKey);
    return data;
  }

  function toast(msg) {
    $toast.textContent = msg;
    $toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $toast.classList.add('hidden'), 3500);
  }

  function beep() {
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.connect(g); g.connect(audioCtx.destination);
      o.frequency.value = 880; g.gain.value = 0.15;
      o.start(); o.stop(audioCtx.currentTime + 0.25);
    } catch (_) { /* ignore */ }
  }

  // ---------- login / setup ----------
  function viewLogin() {
    const setup = S.session.needsSetup;
    $app.innerHTML = `
      <form class="card stack login" id="login" autocomplete="on">
        <span class="icon-tile icon-tile--lg">${icon('shield-lock')}</span>
        <h1>${setup ? 'Set your admin password' : 'Shop login'}</h1>
        ${setup && !S.session.canSetup ? '<div class="notice warn">First-time setup can only be done on the shop laptop itself. Open <b>http://localhost:3000/admin</b> there.</div>' : ''}
        ${setup && S.session.canSetup ? '<p class="muted">Choose a password (8+ characters). You will use it to open this dashboard.</p>' : ''}
        ${S.loginError ? `<div class="notice bad" role="alert">${esc(S.loginError)}</div>` : ''}
        <label class="field">${setup ? 'New password' : 'Password or staff PIN'}
          <input type="password" id="pw" required autofocus autocomplete="${setup ? 'new-password' : 'current-password'}" ${setup && !S.session.canSetup ? 'disabled' : ''}></label>
        <button class="primary big" type="submit" ${setup && !S.session.canSetup ? 'disabled' : ''}>${setup ? 'Save and continue' : 'Log in'}</button>
      </form>`;
  }

  // ---------- orders ----------
  const STATUS = {
    awaiting_payment: ['Awaiting payment', 'grey'],
    paid_claimed: ['Paid? verify in UPI app', 'warn'],
    printing: ['Printing…', ''],
    printed: ['Printed', 'good'],
    failed: ['Print failed', 'bad'],
    rejected: ['Rejected', 'bad'],
  };

  function orderCard(o) {
    const [label, cls] = o.status === 'paid_claimed' && o.paidMethod === 'cash/manual'
      ? ['Cash recorded — approve to print', 'warn']
      : STATUS[o.status] || [o.status, 'grey'];
    const files = o.files.map((f) => `
      <div class="ofile">
        <div class="row between"><b style="overflow-wrap:anywhere">${esc(f.name)}</b><span class="small muted">${rs(f.cost)}</span></div>
        <div class="tags">
          <span class="pill ${f.color ? 'warn' : 'grey'}">${f.color ? 'COLOUR' : 'B&amp;W'}</span>
          <span class="pill grey">${f.duplex ? 'Both sides' : 'One side'}</span>
          <span class="pill grey">${f.pages} pg × ${f.copies}</span>
          ${f.deleted ? '<span class="pill grey">file deleted</span>' : `<a class="small" target="_blank" rel="noopener" href="/api/admin/orders/${o.id}/files/${f.id}/pdf">Preview</a>`}
        </div>
      </div>`).join('');
    const acts = [];
    if (o.status === 'paid_claimed') acts.push(`<button class="good" data-act="approve">Approve &amp; print</button>`);
    if (o.status === 'awaiting_payment') acts.push(`<button data-act="mark-paid">Mark paid (cash)</button>`);
    if (o.status === 'printed' || o.status === 'failed') {
      if (!o.files.some((f) => f.deleted)) acts.push(`<button data-act="reprint">Print again</button>`);
    }
    if (['awaiting_payment', 'paid_claimed', 'failed'].includes(o.status)) acts.push(`<button class="danger" data-act="reject">Reject</button>`);
    return `
      <article class="card order ${o.status === 'paid_claimed' ? 'attn' : ''}" data-id="${o.id}">
        <div class="row between">
          <div><span class="code" style="font-size:1.4rem">${esc(o.code)}</span> ${o.source === 'online' ? '<span class="pill">Online</span>' : ''} ${o.customerName ? `<b>· ${esc(o.customerName)}</b>` : ''}</div>
          <span class="pill ${cls}">${label}</span>
        </div>
        <div class="row between"><b style="font-size:1.3rem">${rs(o.total)}</b><span class="muted small">${hhmm(o.paidClaimedAt || o.createdAt)}${o.paidMethod === 'cash/manual' ? ' · cash' : ''}</span></div>
        ${o.status === 'paid_claimed' ? `<div class="notice warn small">${o.paidMethod === 'cash/manual' ? `Cash payment of <b>${rs(o.total)}</b> recorded by staff. Approve when ready to print.` : `Check your UPI app for <b>${rs(o.total)}</b> with note <b>Print ${esc(o.code)}</b>, then approve.`}</div>` : ''}
        ${o.error ? `<div class="notice bad small">${esc(o.error)}</div>` : ''}
        ${o.rejectReason ? `<div class="muted small">Reason: ${esc(o.rejectReason)}</div>` : ''}
        ${o.status === 'printed' && o.dryRun ? '<div class="muted small">Test mode: not sent to printer</div>' : ''}
        ${files}
        ${acts.length ? `<div class="actions">${acts.join('')}</div>` : ''}
      </article>`;
  }

  function viewOrders() {
    const by = (...st) => S.orders.filter((o) => st.includes(o.status));
    const need = by('paid_claimed');
    const busy = by('printing', 'failed');
    const wait = by('awaiting_payment');
    const done = by('printed', 'rejected');
    const st = S.stats || { todayOrders: 0, todayRevenue: 0, pending: 0 };
    const col = (title, list, empty) => `
      <section class="stack"><h2>${title} <span class="muted">(${list.length})</span></h2>
        ${list.length ? list.map(orderCard).join('') : `<p class="muted small">${empty}</p>`}</section>`;
    return `
      <div class="stats" style="margin-bottom:16px">
        <div class="card stat"><span class="icon-tile">${icon('clock')}</span><div><span class="muted small">Needs approval</span><b>${st.pending}</b></div></div>
        <div class="card stat"><span class="icon-tile">${icon('circle-check')}</span><div><span class="muted small">Printed today</span><b>${st.todayOrders}</b></div></div>
        <div class="card stat"><span class="icon-tile">${icon('cash')}</span><div><span class="muted small">Today's total</span><b>${rs(st.todayRevenue)}</b></div></div>
      </div>
      <div class="cols">
        ${col('Needs approval', need, 'Nothing waiting. New paid orders appear here with a beep.')}
        ${col('Printing / problems', busy, 'None.')}
        ${col('Customer is paying', wait, 'No one is paying right now.')}
      </div>
      <div style="margin-top:20px">
        <button id="toggle-done">${S.showDone ? 'Hide' : 'Show'} finished orders (${done.length})</button>
        ${S.showDone ? `<div class="cols" style="margin-top:12px">${done.map(orderCard).join('') || '<p class="muted">None yet.</p>'}</div>` : ''}
      </div>`;
  }

  // ---------- printers ----------
  const printerList = () => (S.printers ? S.printers.printers : []);
  const printerByName = (name) => printerList().find((p) => p.name === name);

  function detectedCard() {
    if (!S.printers) return '<p class="muted small">Looking for printers…</p>';
    if (!printerList().length) return '<div class="notice bad small">Windows reports no printers. Install the printer in Windows, then press Refresh.</div>';
    const rows = printerList().map((p) => `
      <li><b>${esc(p.name)}</b>
        <span class="pill grey">${p.color ? 'Colour' : 'B&amp;W only'}</span>
        ${p.duplex ? '<span class="pill grey">Both sides</span>' : ''}
        ${p.offline ? '<span class="pill bad">Offline</span>' : ''}
        ${p.virtual ? '<span class="pill grey">Not a paper printer</span>' : ''}
        ${p.isDefault ? '<span class="pill good">Windows default</span>' : ''}</li>`).join('');
    const s = S.printers.suggested;
    return `<ul class="detected">${rows}</ul>
      ${s.bw || s.color ? `<div class="notice small">Suggested: B&amp;W on <b>${esc(s.bw || 'Windows default')}</b>, colour on <b>${esc(s.color || 'none')}</b>. <button id="use-suggested">Use these</button></div>`
        : '<div class="notice warn small">No paper printer detected. Check that it is switched on and installed in Windows.</div>'}`;
  }

  function setupFields(role, setup, printerName) {
    // An empty B&W choice means "whatever Windows uses by default".
    const p = printerByName(printerName || (role === 'bw' && S.printers ? S.printers.default : ''));
    const papers = [...new Set(['A4', 'A5', 'A3', 'letter', 'legal', ...(p ? p.papers : [])])];
    const trays = p ? p.trays : [];
    const opt = (value, label, current) => `<option value="${esc(value)}" ${value === current ? 'selected' : ''}>${esc(label)}</option>`;
    return `
      <div class="grid2">
        <label class="field">Paper size<input type="text" id="${role}Paper" list="${role}Papers" value="${esc(setup.paper)}" maxlength="60">
          <datalist id="${role}Papers">${papers.map((x) => `<option value="${esc(x)}"></option>`).join('')}</datalist></label>
        <label class="field">Page scaling<select id="${role}Scale">${opt('fit', 'Fit to paper', setup.scale)}${opt('shrink', 'Shrink only if too big', setup.scale)}${opt('noscale', 'Actual size', setup.scale)}</select></label>
      </div>
      ${trays.length || setup.tray ? `<label class="field">Paper tray<select id="${role}Tray">${opt('', 'Printer decides', setup.tray)}${setup.tray && !trays.includes(setup.tray) ? opt(setup.tray, setup.tray, setup.tray) : ''}${trays.map((t) => opt(t, t, setup.tray)).join('')}</select></label>` : `<input type="hidden" id="${role}Tray" value="">`}
      ${role === 'duplex' ? '' : `<label class="toggle"><input type="checkbox" id="${role}Duplex" ${setup.duplex ? 'checked' : ''}>
        <span><b>Offer both-sides printing for ${role === 'bw' ? 'B&amp;W' : 'colour'} jobs</b><br><span class="muted small">Uses the dedicated duplex printer when assigned; otherwise uses this printer.</span>${p && !p.duplex && !S.settings.settings.duplexPrinter ? '<br><span class="muted small">Windows says this printer cannot print both sides. Turn this off unless you know it can.</span>' : ''}</span></label>`}`;
  }

  // ---------- settings ----------
  function viewSettings() {
    const d = S.settings;
    if (!d) return '<p class="muted">Loading settings…</p>';
    const s = d.settings;
    const pr = S.printers;
    // A saved printer that Windows no longer lists stays selected, so saving does not silently drop it.
    const printerOptions = (current, emptyLabel) => {
      const names = printerList().map((p) => p.name);
      const option = (value, label) => `<option value="${esc(value)}" ${value === current ? 'selected' : ''}>${esc(label)}</option>`;
      const missing = current && !names.includes(current) ? option(current, current + (pr ? ' (not found on this laptop)' : '')) : '';
      return option('', emptyLabel) + missing + names.map((n) => option(n, n)).join('');
    };
    const defaultLabel = 'Windows default' + (pr && pr.default ? ' (' + pr.default + ')' : '');
    const priceInput = (c, k) => `<input type="number" step="0.25" min="0" max="1000" inputmode="decimal" data-price="${c}.${k}" value="${s.prices[c][k]}" aria-label="${c} ${k}">`;
    return `
      <div class="cols">
        <section class="card stack">
          <h2>Online orders</h2>
          <label class="toggle"><input type="checkbox" id="onlineEnabled" ${s.onlineEnabled ? 'checked' : ''}><span><b>Accept online orders</b><br>Customers use their own internet. Files pass through ToolShoppy to this computer and expire 6 hours after upload. Approval is always required.</span></label>
          <label class="toggle"><input type="checkbox" id="onlinePaused" ${s.onlinePaused ? 'checked' : ''}><span>Pause online orders</span></label>
          <p id="online-status" data-online-state class="notice">${esc(d.online?.error || (d.online?.connected ? 'Relay connected' : 'Online orders off or connecting'))}</p>
          <a class="btn" href="/online-poster" target="_blank" rel="noopener">Print online QR poster</a><p class="small" id="online-link">${esc(d.online?.url || "")}</p><button id="rotate-online" ${d.online?.url ? "" : "disabled"}>Get a new link</button><p class="small muted">This disables the old QR for new orders. Existing orders keep working.</p>
          <h2>Payment</h2>
          <label class="field">Your UPI ID<span class="hint">Customers pay to this ID, e.g. 9876543210@ybl</span>
            <input type="text" id="upiId" value="${esc(s.upiId)}" autocapitalize="off" autocomplete="off" spellcheck="false"></label>
          <label class="field">Name shown in the UPI app<span class="hint">Usually your name or shop name</span>
            <input type="text" id="payeeName" value="${esc(s.payeeName)}" maxlength="60"></label>
          <label class="field">Shop name<input type="text" id="shopName" value="${esc(s.shopName)}" maxlength="60"></label>
        </section>

        <section class="card stack">
          <h2>Prices per page</h2>
          <table class="prices"><thead><tr><th></th><th>One side</th><th>Both sides</th></tr></thead><tbody>
            <tr><th>Black &amp; white</th><td>${priceInput('bw', 'single')}</td><td>${priceInput('bw', 'double')}</td></tr>
            <tr><th>Colour</th><td>${priceInput('color', 'single')}</td><td>${priceInput('color', 'double')}</td></tr>
          </tbody></table>
          <p class="muted small">Both-sides price is per page (each side counts as a page). Colour prices apply only when a colour printer is chosen.</p>
        </section>

        <section class="card stack">
          <h2>Printers found on this computer</h2>
          ${detectedCard()}
          <button id="load-printers">Refresh printer list</button>
        </section>

        <section class="card stack">
          <h2>Black &amp; white printing</h2>
          <label class="field">Black &amp; white printer
            <select id="bwPrinter">${printerOptions(s.bwPrinter, defaultLabel)}</select></label>
          ${setupFields('bw', s.bwSetup, s.bwPrinter)}
          <button data-test="bw">Test B&amp;W printer</button>
        </section>

        <section class="card stack">
          <h2>Colour printing</h2>
          <label class="field">Colour printer<span class="hint">With "No colour printing", customers are not offered colour.</span>
            <select id="colorPrinter">${printerOptions(s.colorPrinter, 'No colour printing')}</select></label>
          ${setupFields('color', s.colorSetup, s.colorPrinter)}
          <button data-test="color">Test colour printer</button>
        </section>

        <section class="card stack">
          <h2>Duplex printing</h2>
          <p class="muted small">Both-sides jobs go to this printer instead of the B&amp;W or colour printer. Choose the same printer in all three assignments to use one machine for everything. Leave this assignment empty to keep using each colour mode's printer.</p>
          <label class="field">Duplex printer<select id="duplexPrinter">${printerOptions(s.duplexPrinter, 'Use the B&W / colour printer')}</select></label>
          ${setupFields('duplex', s.duplexSetup, s.duplexPrinter)}
          <label class="toggle"><input type="checkbox" id="duplexColor" ${s.duplexSetup.color ? 'checked' : ''}><span><b>Dedicated duplex printer supports colour</b><br><span class="muted small">Only enable for a colour-capable printer. Otherwise colour duplex is not offered; colour one-sided printing still uses the colour printer.</span></span></label>
          ${s.duplexPrinter && printerByName(s.duplexPrinter) && !printerByName(s.duplexPrinter).duplex ? '<p class="notice warn small">Windows does not report duplex support for this printer. Confirm its capabilities before accepting both-sides jobs.</p>' : ''}
          <button data-test="duplex">Test duplex printer (2 pages)</button>
        </section>

        <section class="card stack">
          <h2>Approval</h2>
          <label class="toggle"><input type="checkbox" id="requireApproval" ${s.requireApproval ? 'checked' : ''}>
            <span><b>I approve Wi-Fi orders before they print</b><br><span class="muted small">Recommended for Wi-Fi orders. Customers claim payment themselves; check your UPI app before approving. If you turn this off, Wi-Fi orders print after a customer taps "I have paid". Online orders always require staff approval.</span></span></label>
          <label class="toggle"><input type="checkbox" id="dryRun" ${s.dryRun ? 'checked' : ''}>
            <span><b>Test mode</b><br><span class="muted small">Does everything except send pages to the printer. Turn off when ready.</span></span></label>
        </section>

        <section class="card stack">
          <h2>Customer link and QR</h2>
          <p>QR points to: <b id="cur-url" style="overflow-wrap:anywhere">${esc(d.customerUrl)}</b></p>
          ${d.lanUrls.length > 1 ? `<p class="muted small">This laptop has several network addresses. Pick the one on your shop Wi-Fi:</p><div class="actions">${d.lanUrls.map((l) => `<button data-url="${esc(l.url)}" class="small">${esc(l.url)}<br><span class="muted small">${esc(l.name)}</span></button>`).join('')}</div>` : ''}
          <label class="field">Custom link <span class="hint">Only if you use an internet tunnel or a fixed address. Leave empty to use the laptop's Wi-Fi address.</span>
            <input type="url" id="publicUrl" value="${esc(s.publicUrl)}" placeholder="http://192.168.1.20:${d.port}" autocapitalize="off" spellcheck="false"></label>
          <button data-tab="qr">Show QR code</button>
        </section>

        <section class="card stack">
          <h2>Files and privacy</h2>
          <div class="grid2">
            <label class="field">Max file size (MB)<input type="number" id="maxFileMB" min="1" max="200" value="${s.maxFileMB}"></label>
            <label class="field">Max pages per file<input type="number" id="maxPagesPerFile" min="1" max="2000" value="${s.maxPagesPerFile}"></label>
          </div>
          <label class="field">Delete customer files after (hours)<span class="hint">For Wi-Fi orders, counted from completion. Online files always expire 6 hours after upload.</span>
            <input type="number" id="retentionHours" min="0.1" step="0.5" value="${s.retentionHours}"></label>
          <p class="muted small">Word/PowerPoint/Excel files: ${d.docsSupported ? '<b>supported</b> (LibreOffice found)' : '<b>not supported</b>. Install LibreOffice (free) on this laptop to enable them. PDFs and photos work already.'}</p>
        </section>

        <section class="card stack">
          <h2>Logins</h2>
          <p class="muted small">Staff PIN lets a helper approve and print orders, but not open Settings.</p>
          <label class="field">Staff PIN ${d.hasStaffPin ? '<span class="pill good">set</span>' : '<span class="pill grey">not set</span>'}
            <input type="password" id="staffPin" placeholder="${d.hasStaffPin ? 'Enter a new PIN to replace it' : 'At least 4 characters'}" autocomplete="new-password"></label>
          <div class="row wrap-row"><button id="save-pin">Save staff PIN</button>${d.hasStaffPin ? '<button id="clear-pin" class="danger">Remove staff PIN</button>' : ''}</div>
          <hr>
          <label class="field">Current admin password<input type="password" id="pwCur" autocomplete="current-password"></label>
          <label class="field">New admin password<input type="password" id="pwNew" autocomplete="new-password"></label>
          <button id="save-pw">Change admin password</button>
        </section>
      </div>
      <div class="row" style="margin-top:16px"><button class="primary big" id="save-settings">Save settings</button></div>`;
  }

  function viewQr() {
    return `
      <section class="card stack center" style="max-width:420px;margin:0 auto">
        <h2>Shop Wi-Fi QR code</h2>
        <img src="/api/admin/qr.svg?t=${Date.now()}" alt="QR code for the customer print page" style="width:280px;max-width:100%;margin:0 auto;background:#fff;padding:8px;border-radius:10px">
        <p class="muted small" style="overflow-wrap:anywhere">${S.settings ? esc(S.settings.customerUrl) : ''}</p>
        <a class="btn primary" href="/poster" target="_blank" rel="noopener">Open printable poster</a>
        <p class="muted small">Customers must be on the same Wi-Fi as this laptop, unless you set up an internet link in Settings.</p>
      </section>
      <section class="card stack center" style="max-width:420px;margin:16px auto"><h2>Online QR code</h2><p>Customers can use mobile data. Turn on Accept online orders in Settings first.</p><a class="btn" href="/online-poster" target="_blank" rel="noopener">Open online poster</a></section>`;
  }

  // ---------- scanning ----------
  function viewScan() {
    const c = S.scanChoice;
    if (!S.scanners) return '<p class="muted">Looking for scanners…</p>';
    const opt = (value, label, current) => `<option value="${esc(value)}" ${value === current ? 'selected' : ''}>${esc(label)}</option>`;
    const none = !S.scanners.length;
    return `
      <div class="cols">
        <section class="card stack">
          <h2>Scan a document</h2>
          ${none ? '<div class="notice warn small">No scanner found. Switch it on, install its Windows driver, then press Look again.</div>' : ''}
          <label class="field">Scanner<select id="scanDevice" ${none ? 'disabled' : ''}>${S.scanners.map((d) => opt(d.id, d.name, c.device)).join('')}</select></label>
          <div class="grid2">
            <label class="field">Put the paper<select id="scanSource">${opt('flatbed', 'On the glass', c.source)}${opt('feeder', 'In the top feeder', c.source)}</select></label>
            <label class="field">Colour<select id="scanColor">${opt('color', 'Colour', c.color)}${opt('gray', 'Grayscale', c.color)}</select></label>
          </div>
          <div class="row wrap-row">
            <button class="primary" id="scan-new" ${none || S.scanBusy ? 'disabled' : ''}>${S.scanBusy === 'new' ? 'Scanning…' : 'Scan'}</button>
            ${S.scan ? `<button id="scan-add" ${none || S.scanBusy ? 'disabled' : ''}>${S.scanBusy === 'add' ? 'Scanning…' : 'Add more pages'}</button>` : ''}
            <button id="scan-look">Look again</button>
          </div>
          <p class="muted small">Scans are deleted automatically after the same time as customer files.</p>
        </section>
        ${S.scan ? `<section class="card stack">
          <h2>Your scan <span class="muted">(${S.scan.pages} page${S.scan.pages === 1 ? '' : 's'})</span></h2>
          <div class="row wrap-row">
            <a class="btn" target="_blank" rel="noopener" href="/api/admin/scans/${S.scan.id}/pdf">Preview</a>
            <a class="btn" href="/api/admin/scans/${S.scan.id}/pdf?download=1">Save PDF</a>
            <button class="danger" id="scan-delete">Delete</button>
          </div>
          <div class="grid2">
            <label class="field">Copies<input type="number" id="scanCopies" min="1" max="99" value="${c.copies}"></label>
            <label class="field">Print in<select id="scanPrintColor">${opt('bw', 'Black & white', c.printColor ? 'color' : 'bw')}${S.settings && !S.settings.settings.colorPrinter ? '' : opt('color', 'Colour', c.printColor ? 'color' : 'bw')}</select></label>
          </div>
          <button class="good" id="scan-print">Print copies</button>
        </section>` : ''}
      </div>`;
  }

  // ---------- counter tools ----------
  const TOOLS = [
    ['Verify a PDF signature', 'pdf/verify-signature', 'Check e-Aadhaar and certificates', 'shield-lock'],
    ['ID card on A4', 'pdf/id-card-print', 'Front and back on one page', 'id'],
    ['Scan with a phone camera', 'pdf/scan-to-pdf', 'Photos to a clean PDF', 'scan'],
    ['Passport photo sheet', 'image/passport-photo-sheet', 'Many photos on one print', 'photo'],
    ['Clean a signature', 'image/signature-cleaner', 'For online forms', 'signature'],
    ['Pages per sheet', 'pdf/pages-per-sheet', 'Save paper', 'stack-2'],
    ['Bill maker', 'finance/bill-maker', 'Bill with UPI QR', 'receipt'],
    ['Resume maker', 'misc/resume-maker', 'Resume to PDF', 'file-text'],
    ['Compress PDF', 'pdf/compress', 'For upload limits', 'file-zip'],
    ['Resize form photo', 'image/govt-photo', 'PSC, UPSC, PAN', 'ruler-2'],
  ];
  function viewTools() {
    return `
      <p class="muted">Free tools on ToolShoppy. They open in your browser and need internet. Files stay on this computer.</p>
      <div class="tool-grid">${TOOLS.map(([title, path, desc, id]) => `<a class="card tool-card" href="https://toolshoppy.com/tools/${path}/" target="_blank" rel="noopener"><span class="icon-tile">${icon(id)}</span><b>${esc(title)}</b><span class="muted small">${esc(desc)}</span></a>`).join('')}</div>`;
  }

  // What is still needed before customers can use the shop.
  function checklist() {
    if (!S.settings) return '';
    const s = S.settings.settings;
    const todo = [];
    if (!s.upiId) todo.push('Add your UPI ID so customers can pay.');
    if (!s.bwPrinter) todo.push('Choose your black & white printer.');
    if (s.dryRun) todo.push('Test mode is ON: nothing is sent to the printer, including test pages. Turn it off, then print a test page.');
    if (!todo.length) return '';
    return `<div class="notice warn" style="margin-top:10px"><b>Finish setting up</b><ol class="todo">${todo.map((t) => `<li>${esc(t)}</li>`).join('')}</ol><button data-tab="settings">Open Settings</button></div>`;
  }

  // ---------- main render ----------
  function view() {
    if (!S.session) return;
    if (!S.session.role) { viewLogin(); return; }
    const admin = S.session.role === 'admin';
    const pending = S.stats ? S.stats.pending : 0;
    document.title = (pending ? `(${pending}) ` : '') + 'ToolShoppy Print';
    const tabs = [['orders', 'Orders' + (pending ? ` (${pending})` : ''), 'clipboard'], ['scan', 'Scan', 'scan'], ['qr', 'QR code', 'qrcode'], ['tools', 'Counter tools', 'tool']];
    if (admin) tabs.push(['settings', 'Settings', 'settings']);
    let body = '';
    if (S.tab === 'orders') body = viewOrders();
    else if (S.tab === 'scan') body = viewScan();
    else if (S.tab === 'qr') body = viewQr();
    else if (S.tab === 'tools') body = viewTools();
    else if (S.tab === 'settings' && admin) body = viewSettings();
    $app.innerHTML = `
      <div class="row between wrap-row"><h1>Shop dashboard</h1>
        <div class="row">${S.installPrompt ? '<button id="install-app">Install app</button>' : ''}<span class="pill grey">${admin ? 'Admin' : 'Staff'}</span><button id="logout">Log out</button></div></div>
      <p class="notice small" data-online-state>${esc(S.online?.enabled ? (S.online.error || (S.online.connected ? (S.online.paused ? "Online orders paused" : "Online orders connected") : "Connecting to relay")) : "Online orders off. Wi-Fi mode is available.")}</p>
      ${admin && S.tab !== 'settings' ? checklist() : ''}
      <div class="tabs" role="tablist">${tabs.map(([k, l, id]) => `<button role="tab" data-tab="${k}" aria-selected="${S.tab === k}">${icon(id)}${l}</button>`).join('')}</div>
      ${body}`;
  }

  async function loadOrders() {
    try {
      const r = await api('/api/admin/orders');
      S.online = r.online;
      if(S.settings) S.settings.online = r.online;
      const onlineText = !r.online.enabled ? 'Online orders off. Wi-Fi mode is available.' : r.online.error || (r.online.connected ? (r.online.paused ? 'Online orders paused' : 'Online orders connected') : 'Connecting to relay');
      document.querySelectorAll('[data-online-state]').forEach(el => el.textContent = onlineText);
      const onlineLink=document.getElementById('online-link'); if(onlineLink)onlineLink.textContent=r.online.url;
      const rotate=document.getElementById('rotate-online'); if(rotate)rotate.disabled=!r.online.url;
      const pending = r.stats.pending;
      if (S.lastPending >= 0 && pending > S.lastPending) { beep(); toast('New paid order!'); }
      S.lastPending = pending;
      const sig = JSON.stringify([r.orders, r.stats]);
      const changed = sig !== S.sig;
      S.sig = sig;
      S.orders = r.orders;
      S.stats = r.stats;
      if (!changed) return;
      if (S.tab === 'orders' && !(document.activeElement && document.activeElement.closest('[data-id]'))) view();
      else if (S.tab !== 'orders') updateTitleOnly();
    } catch (e) {
      if (e.status === 401) { await loadSession(); }
    }
  }

  function updateTitleOnly() {
    const pending = S.stats ? S.stats.pending : 0;
    document.title = (pending ? `(${pending}) ` : '') + 'ToolShoppy Print';
  }

  async function loadSettings() {
    try { S.settings = await api('/api/admin/settings'); } catch (e) { toast(e.message); }
  }

  async function loadSession() {
    S.session = await api('/api/admin/session');
    clearInterval(pollTimer);
    if (S.session.role) {
      await Promise.all([loadOrders(), S.session.role === 'admin' ? loadSettings() : null]);
      pollTimer = setInterval(loadOrders, 3000);
    }
    view();
  }

  // ---------- settings save ----------
  function readSetup(role) {
    const v = (id) => document.getElementById(role + id);
    return { paper: v('Paper').value.trim(), scale: v('Scale').value, tray: v('Tray').value, ...(role === 'duplex' ? { color: v('Color').checked } : { duplex: v('Duplex').checked }) };
  }

  function collectSettings() {
    const v = (id) => document.getElementById(id);
    const prices = { bw: {}, color: {} };
    document.querySelectorAll('[data-price]').forEach((el) => {
      const [c, k] = el.dataset.price.split('.');
      prices[c][k] = el.value === '' ? NaN : Number(el.value);
    });
    return {
      upiId: v('upiId').value.trim(),
      payeeName: v('payeeName').value.trim(),
      shopName: v('shopName').value.trim(),
      prices,
      onlineEnabled: v('onlineEnabled').checked,
      onlinePaused: v('onlinePaused').checked,
      requireApproval: v('requireApproval').checked,
      dryRun: v('dryRun').checked,
      bwPrinter: v('bwPrinter').value,
      colorPrinter: v('colorPrinter').value,
      duplexPrinter: v('duplexPrinter').value,
      bwSetup: readSetup('bw'),
      colorSetup: readSetup('color'),
      duplexSetup: readSetup('duplex'),
      publicUrl: v('publicUrl').value.trim(),
      maxFileMB: Number(v('maxFileMB').value),
      maxPagesPerFile: Number(v('maxPagesPerFile').value),
      retentionHours: Number(v('retentionHours').value),
    };
  }

  async function saveSettings() {
    try {
      S.settings = await api('/api/admin/settings', { method: 'PUT', body: collectSettings() });
      toast('Settings saved');
      view();
    } catch (e) { toast(e.message); }
  }

  // Redraws Settings while keeping anything already typed in the form.
  function redrawSettings() {
    if (S.tab !== 'settings' || !S.settings || !document.getElementById('bwPrinter')) return;
    const { prices, ...draft } = collectSettings();
    for (const c of ['bw', 'color']) for (const k of ['single', 'double']) if (Number.isFinite(prices[c][k])) S.settings.settings.prices[c][k] = prices[c][k];
    Object.assign(S.settings.settings, draft);
    view();
  }

  async function loadPrinters() {
    try { S.printers = await api('/api/admin/printers'); } catch (e) { toast(e.message); return; }
    redrawSettings();
  }

  async function loadScanners() {
    S.scanners = null;
    if (S.tab === 'scan') view();
    try {
      S.scanners = (await api('/api/admin/scanners')).scanners;
    } catch (e) { S.scanners = []; toast(e.message); }
    if (!S.scanners.some((d) => d.id === S.scanChoice.device)) S.scanChoice.device = S.scanners[0] ? S.scanners[0].id : '';
    if (S.tab === 'scan') view();
  }

  async function runScan(more) {
    const c = S.scanChoice;
    S.scanBusy = more ? 'add' : 'new';
    view();
    try {
      S.scan = await api('/api/admin/scan', { method: 'POST', body: { device: c.device, source: c.source, color: c.color, id: more && S.scan ? S.scan.id : undefined } });
      toast('Scanned');
    } catch (e) { toast(e.message); }
    S.scanBusy = '';
    view();
  }

  // Remember the scan choices when the screen is redrawn.
  $app.addEventListener('change', (ev) => {
    const c = S.scanChoice;
    const t = ev.target;
    if (t.id === 'scanDevice') c.device = t.value;
    else if (t.id === 'scanSource') c.source = t.value;
    else if (t.id === 'scanColor') c.color = t.value;
    else if (t.id === 'scanCopies') c.copies = Math.min(99, Math.max(1, parseInt(t.value, 10) || 1));
    else if (t.id === 'scanPrintColor') c.printColor = t.value === 'color';
    // A different printer has different papers and trays.
    else if (t.id === 'bwPrinter' || t.id === 'colorPrinter' || t.id === 'duplexPrinter') {
      if (t.id === 'duplexPrinter') document.getElementById('duplexColor').checked = !!printerByName(t.value)?.color;
      redrawSettings();
    }
  });

  window.addEventListener('beforeinstallprompt', (ev) => {
    ev.preventDefault();
    S.installPrompt = ev;
    if (S.session && S.session.role) view();
  });
  window.addEventListener('appinstalled', () => { S.installPrompt = null; if (S.session && S.session.role) view(); });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw-admin.js', { scope: '/admin' }).catch(() => {});

  // ---------- events ----------
  $app.addEventListener('submit', async (ev) => {
    if (ev.target.id !== 'login') return;
    ev.preventDefault();
    const pw = document.getElementById('pw').value;
    try {
      await api(S.session.needsSetup ? '/api/admin/setup' : '/api/admin/login', { method: 'POST', body: { password: pw } });
      S.loginError = '';
      S.lastPending = -1;
      await loadSession();
    } catch (e) {
      S.loginError = e.message;
      view();
    }
  });

  $app.addEventListener('click', async (ev) => {
    const t = ev.target.closest('button');
    if (!t) return;
    const card = t.closest('[data-id]');

    if (t.dataset.tab) {
      S.tab = t.dataset.tab;
      if (S.tab === 'settings') await loadSettings();
      view();
      if (S.tab === 'settings' && !S.printers) loadPrinters();
      if (S.tab === 'scan' && !S.scanners) loadScanners();
    } else if (t.id === 'rotate-online') {
      t.disabled = true; try { await api('/api/admin/online/rotate', { method: 'POST' }); await loadSettings(); view(); } catch(e) { toast(e.message); t.disabled = false; }
    } else if (t.id === 'logout') {
      await api('/api/admin/logout', { method: 'POST' });
      S.settings = null; S.orders = []; S.stats = null; S.lastPending = -1; S.scan = null; S.tab = 'orders';
      await loadSession();
    } else if (t.id === 'toggle-done') {
      S.showDone = !S.showDone; view();
    } else if (t.dataset.act && card) {
      const act = t.dataset.act;
      let body;
      if (act === 'reject') {
        const reason = window.prompt('Reason to show the customer (optional):', '');
        if (reason === null) return;
        body = { reason };
      }
      t.disabled = true;
      try {
        await api(`/api/admin/orders/${card.dataset.id}/${act}`, { method: 'POST', body });
        if (act === 'approve') toast(S.settings?.dryRun ? 'Test mode: no paper will be printed.' : 'Print job approved.');
      } catch (e) { toast(e.message); }
      await loadOrders();
      view();
    } else if (t.id === 'install-app') {
      const prompt = S.installPrompt;
      S.installPrompt = null;
      if (prompt) { prompt.prompt(); await prompt.userChoice.catch(() => {}); }
      view();
    } else if (t.id === 'use-suggested') {
      const s = S.printers.suggested;
      document.getElementById('bwPrinter').value = s.bw;
      document.getElementById('colorPrinter').value = s.color;
      for (const [role, name] of [['bw', s.bw], ['color', s.color]]) {
        const p = printerByName(name);
        if (p) document.getElementById(role + 'Duplex').checked = p.duplex;
      }
      redrawSettings();
      toast('Filled in. Press Save settings.');
    } else if (t.id === 'scan-new') {
      await runScan(false);
    } else if (t.id === 'scan-add') {
      await runScan(true);
    } else if (t.id === 'scan-look') {
      await loadScanners();
    } else if (t.id === 'scan-delete') {
      try { await api(`/api/admin/scans/${S.scan.id}`, { method: 'DELETE' }); } catch (e) { toast(e.message); }
      S.scan = null;
      view();
    } else if (t.id === 'scan-print') {
      t.disabled = true;
      try {
        const r = await api(`/api/admin/scans/${S.scan.id}/print`, { method: 'POST', body: { color: S.scanChoice.printColor, copies: S.scanChoice.copies } });
        toast(r.dryRun ? 'Test mode is on, nothing was printed.' : 'Sent to printer');
      } catch (e) { toast(e.message); }
      t.disabled = false;
    } else if (t.id === 'save-settings') {
      saveSettings();
    } else if (t.dataset.url) {
      document.getElementById('publicUrl').value = t.dataset.url.replace(/\/$/, '');
      toast('Link filled in. Press Save settings.');
    } else if (t.id === 'load-printers') {
      t.disabled = true;
      await loadPrinters();
      t.disabled = false;
    } else if (t.dataset.test) {
      t.disabled = true;
      try {
        // use the saved printer, so save first
        S.settings = await api('/api/admin/settings', { method: 'PUT', body: collectSettings() });
        const r = await api('/api/admin/test-print', { method: 'POST', body: { target: t.dataset.test } });
        toast(r.dryRun ? 'Test mode is on, nothing was printed. Turn it off to print.' : 'Test page sent to printer');
      } catch (e) { toast(e.message); }
      t.disabled = false;
    } else if (t.id === 'save-pin') {
      const pin = document.getElementById('staffPin').value;
      try { await api('/api/admin/staff-pin', { method: 'POST', body: { pin } }); await loadSettings(); toast('Staff PIN saved'); view(); } catch (e) { toast(e.message); }
    } else if (t.id === 'clear-pin') {
      try { await api('/api/admin/staff-pin', { method: 'POST', body: { pin: null } }); await loadSettings(); toast('Staff PIN removed'); view(); } catch (e) { toast(e.message); }
    } else if (t.id === 'save-pw') {
      try {
        await api('/api/admin/password', { method: 'POST', body: { current: document.getElementById('pwCur').value, next: document.getElementById('pwNew').value } });
        document.getElementById('pwCur').value = ''; document.getElementById('pwNew').value = '';
        toast('Password changed');
      } catch (e) { toast(e.message); }
    }
  });

  loadSession().catch(() => { $app.innerHTML = '<div class="notice bad">Cannot reach the print server.</div>'; });
})();
