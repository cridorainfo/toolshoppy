(() => {
  'use strict';
  const $app = document.getElementById('app');
  const KEY = 'printshop_order';

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rs = (n) => '₹' + (Number.isInteger(n) ? String(n) : n.toFixed(2));
  const icon = (id) => `<svg class="icon-svg" aria-hidden="true"><use href="/icons.svg#${id}"></use></svg>`;

  const state = { config: null, order: null, busy: '', notice: null, errors: [], name: '' };
  let pollTimer = null;

  async function api(path, { method = 'GET', body } = {}) {
    const init = { method };
    if (body instanceof FormData) init.body = body;
    else if (body !== undefined) { init.body = JSON.stringify(body); init.headers = { 'Content-Type': 'application/json' }; }
    const res = await fetch(path, init);
    let data = null;
    try { data = await res.json(); } catch (_) { /* ignore */ }
    if (!res.ok) {
      const e = new Error((data && data.error) || 'Something went wrong. Please try again.');
      e.status = res.status;
      throw e;
    }
    return data;
  }

  const store = {
    get() { try { return localStorage.getItem(KEY); } catch (_) { return null; } },
    set(v) { try { localStorage.setItem(KEY, v); } catch (_) { /* ignore */ } },
    clear() { try { localStorage.removeItem(KEY); } catch (_) { /* ignore */ } },
  };

  function setNotice(kind, text) { state.notice = text ? { kind, text } : null; }

  // ---------- views ----------
  function ratesCard() {
    const p = state.config.prices;
    const duplex = state.config.duplex;
    const row = (label, x, both) => `<div class="row between rate"><b>${label}</b><span class="muted small">One side <b>${rs(x.single)}</b>${both ? ` · Both sides <b>${rs(x.double)}</b>` : ''}</span></div>`;
    return `<section class="card stack" style="gap:6px" aria-label="Rates per page"><span class="muted small">Rates, per page</span>${row('Black &amp; white', p.bw, duplex.bw)}${state.config.colorEnabled ? row('Colour', p.color, duplex.color) : ''}</section>`;
  }

  function fileCard(f) {
    return `
    <article class="card file" data-id="${f.id}">
      <div class="file-head">
        <div class="grow">
          <div class="file-name">${esc(f.name)}</div>
          <span class="pill grey">${f.pages} page${f.pages === 1 ? '' : 's'}</span>
        </div>
        <button class="x" data-act="remove" aria-label="Remove ${esc(f.name)}">${icon('x')}</button>
      </div>
      <div class="opts">
        ${state.config.colorEnabled || f.color ? `<div class="seg" role="group" aria-label="Colour">
          <button data-act="color" data-v="false" aria-pressed="${!f.color}">Black &amp; white</button>
          <button data-act="color" data-v="true" aria-pressed="${f.color}">Colour</button>
        </div>` : ''}
        ${(f.color ? state.config.duplex.color : state.config.duplex.bw) || f.duplex ? `<div class="seg" role="group" aria-label="Sides">
          <button data-act="duplex" data-v="false" aria-pressed="${!f.duplex}">One side</button>
          <button data-act="duplex" data-v="true" aria-pressed="${f.duplex}">Both sides</button>
        </div>` : ''}
        <div class="stepper full" role="group" aria-label="Copies">
          <button data-act="copies" data-v="${f.copies - 1}" aria-label="Fewer copies" ${f.copies <= 1 ? 'disabled' : ''}>−</button>
          <span>${f.copies} cop${f.copies === 1 ? 'y' : 'ies'}</span>
          <button data-act="copies" data-v="${f.copies + 1}" aria-label="More copies" ${f.copies >= 99 ? 'disabled' : ''}>+</button>
        </div>
      </div>
      <div class="cost">
        <span class="muted small">${f.pages} page${f.pages === 1 ? '' : 's'} × ${f.copies} × ${rs(f.rate)}${f.duplex ? ` · ${f.sheets} sheet${f.sheets === 1 ? '' : 's'}` : ''}</span>
        <b>${rs(f.cost)}</b>
      </div>
    </article>`;
  }

  function noticeHtml() {
    const n = state.notice;
    const errs = state.errors.map((e) => `<div class="notice bad"><b>${esc(e.name)}</b>: ${esc(e.error)}</div>`).join('');
    return (n ? `<div class="notice ${n.kind}" role="alert">${esc(n.text)}</div>` : '') + errs;
  }

  function viewBuilder() {
    const c = state.config;
    const o = state.order;
    const files = o ? o.files : [];
    const accept = '.pdf,.jpg,.jpeg,.png,.webp,.gif,.tif,.tiff' + (c.docsSupported ? ',.doc,.docx,.ppt,.pptx,.xls,.xlsx,.odt,.rtf' : '');
    const kinds = c.docsSupported ? 'PDF, Word, PowerPoint, Excel or photos' : 'PDF or photos (JPG/PNG)';
    const total = o ? o.total : 0;
    $app.innerHTML = `
      <header class="hero"><h1>${esc(c.shopName)}</h1><p>Add your files, choose how to print, pay with UPI.</p></header>
      <div class="stack">
        ${c.paymentsReady ? '' : '<div class="notice warn">Online payment is not set up yet. Please ask the shop.</div>'}
        ${ratesCard()}
        <label class="drop" id="drop">
          <input type="file" id="file" multiple accept="${accept}">
          <span class="icon-tile icon-tile--lg">${icon('upload')}</span>
          <span class="dz-cta">${state.busy === 'upload' ? '<span class="spinner"></span> Reading your files…' : `${icon('plus')} Tap to add files`}</span>
          <span class="muted small">${kinds} · up to ${c.maxFileMB} MB each</span>
        </label>
        <div class="trust-badge">${icon('lock')} Your files stay on this shop's computer and are deleted automatically</div>
        ${noticeHtml()}
        ${files.map(fileCard).join('')}
        ${files.length ? `<label class="field">Your name <span class="hint">optional, helps us find your prints</span><input type="text" id="name" maxlength="40" autocomplete="given-name" value="${esc(state.name)}"></label>` : ''}
      </div>
      <div class="bar"><div>
        <div class="total"><span class="muted small">Total</span><b>${rs(total)}</b></div>
        <button class="primary big grow" id="pay" ${!files.length || state.busy || !c.paymentsReady ? 'disabled' : ''}>${state.busy === 'checkout' ? 'Please wait…' : 'Pay with UPI'}</button>
      </div></div>`;
  }

  function viewPay() {
    const o = state.order;
    const u = o.upi;
    $app.innerHTML = `
      <header class="hero"><h1>Pay ${rs(o.total)}</h1><p>Order <b>${esc(o.code)}</b>${o.customerName ? ' · ' + esc(o.customerName) : ''}</p></header>
      <div class="stack">
        ${noticeHtml()}
        <section class="card stack center">
          <div class="amount">${rs(o.total)}</div>
          <a class="btn primary big block" id="upi-open" href="${esc(u.link)}">Open my UPI app</a>
          <div class="apps">
            <a class="btn" href="${esc(u.gpay)}">GPay</a>
            <a class="btn" href="${esc(u.phonepe)}">PhonePe</a>
            <a class="btn" href="${esc(u.paytm)}">Paytm</a>
          </div>
          <p class="muted small">Pay the exact amount. The payment note shows <b>Print ${esc(o.code)}</b>.</p>
        </section>
        <details class="card" ${window.matchMedia('(pointer: fine)').matches ? 'open' : ''}>
          <summary>Paying from another phone? Scan this</summary>
          <div class="stack center" style="padding-top:10px">
            <img class="qr" src="${esc(u.qr)}" alt="UPI payment QR code" style="margin:0 auto">
            <div class="row" style="justify-content:center"><span class="muted small">UPI ID: <b>${esc(u.id)}</b></span><button id="copy" class="small" style="min-height:36px;padding:4px 10px">Copy</button></div>
          </div>
        </details>
        <button class="good big block" id="paid">I have paid ${rs(o.total)}</button>
        <button id="back" class="block">← Change my files</button>
      </div>`;
  }

  function stepsHtml(o) {
    const s = o.status;
    const rank = { paid_claimed: 1, printing: 2, printed: 4, failed: 2 }[s] || 0;
    const items = [
      ['Payment sent', 1],
      ['Shop confirms your payment', 2],
      ['Printing', 3],
      ['Ready to collect', 4],
    ];
    return `<ul class="steps">${items.map(([label, n]) => {
      const done = rank >= n;
      const now = rank + 1 === n;
      return `<li class="${done ? 'done' : now ? 'now' : ''}"><span class="dot">${done ? '✓' : ''}</span>${label}</li>`;
    }).join('')}</ul>`;
  }

  function viewStatus() {
    const o = state.order;
    const s = o.status;
    let head = '';
    let body = '';
    if (s === 'paid_claimed') {
      head = 'Waiting for the shop';
      body = '<p class="muted">The shop is checking your payment. Keep this page open.</p>';
    } else if (s === 'printing') {
      head = 'Printing now';
      body = '<p class="muted">Your pages are being printed.</p>';
    } else if (s === 'printed') {
      head = 'Done! Collect your prints';
      body = `<p class="muted">Show this code at the counter.</p>${o.dryRun ? '<div class="notice warn">Shop is in test mode, nothing was actually printed.</div>' : ''}`;
    } else if (s === 'failed') {
      head = 'There was a problem printing';
      body = '<div class="notice bad">Please tell the shop staff. They can print it again.</div>';
    } else if (s === 'rejected') {
      head = 'Order cancelled by the shop';
      body = `<div class="notice bad">${o.rejectReason ? esc(o.rejectReason) : 'The shop could not complete this order.'}</div><p class="muted">If you paid, please speak to the shop for a refund.</p>`;
    } else {
      head = 'This order has expired';
      body = '<p class="muted">Please start a new order.</p>';
    }
    const active = ['paid_claimed', 'printing'].includes(s);
    $app.innerHTML = `
      <header class="hero"><h1>${esc(state.config.shopName)}</h1></header>
      <div class="stack">
        <section class="card stack center">
          <span class="icon-tile icon-tile--lg">${icon(s === 'printed' ? 'circle-check' : s === 'failed' || s === 'rejected' ? 'alert-circle' : s === 'expired' ? 'clock' : 'receipt')}</span>
          <div class="code">${esc(o.code)}</div>
          <h2>${active ? '<span class="spinner"></span> ' : ''}${head}</h2>
          ${body}
          ${['paid_claimed', 'printing', 'printed', 'failed'].includes(s) ? stepsHtml(o) : ''}
          <p class="muted small">${o.files.length} file${o.files.length === 1 ? '' : 's'} · ${rs(o.total)}</p>
        </section>
        ${active ? '' : '<button class="primary big block" id="new">Start a new order</button>'}
      </div>`;
  }

  const POLLED = new Set(['awaiting_payment', 'paid_claimed', 'printing']);

  function schedulePoll(ms = 3000) {
    clearTimeout(pollTimer);
    if (state.order && POLLED.has(state.order.status)) pollTimer = setTimeout(refresh, ms);
  }

  function render() {
    const o = state.order;
    if (!o || o.status === 'draft') viewBuilder();
    else if (o.status === 'awaiting_payment') viewPay();
    else viewStatus();
    schedulePoll();
  }

  // Polling only redraws when something changed, so taps and open sections are never disturbed.
  async function refresh() {
    if (!state.order) return;
    try {
      const next = await api('/api/orders/' + state.order.id);
      const changed = next.status !== state.order.status || next.updatedAt !== state.order.updatedAt;
      state.order = next;
      if (changed) render(); else schedulePoll();
    } catch (e) {
      if (e.status === 404) { store.clear(); state.order = null; render(); }
      else schedulePoll(5000);
    }
  }

  // ---------- actions ----------
  async function ensureOrder() {
    if (state.order) return state.order;
    state.order = await api('/api/orders', { method: 'POST' });
    store.set(state.order.id);
    return state.order;
  }

  async function upload(fileList) {
    const files = [...fileList];
    if (!files.length) return;
    setNotice(null);
    state.errors = [];
    state.busy = 'upload';
    render();
    try {
      const o = await ensureOrder();
      const fd = new FormData();
      files.forEach((f) => fd.append('files', f, f.name));
      const r = await api(`/api/orders/${o.id}/files`, { method: 'POST', body: fd });
      state.order = r.order;
      state.errors = r.errors;
    } catch (e) {
      setNotice('bad', e.message);
    }
    state.busy = '';
    render();
  }

  async function patchFile(id, body) {
    try {
      state.order = await api(`/api/orders/${state.order.id}/files/${id}`, { method: 'PATCH', body });
      setNotice(null);
    } catch (e) { setNotice('bad', e.message); }
    render();
  }

  async function removeFile(id) {
    try {
      state.order = await api(`/api/orders/${state.order.id}/files/${id}`, { method: 'DELETE' });
      state.errors = [];
    } catch (e) { setNotice('bad', e.message); }
    render();
  }

  async function checkout() {
    state.busy = 'checkout';
    render();
    try {
      state.order = await api(`/api/orders/${state.order.id}/checkout`, { method: 'POST', body: { name: state.name } });
      setNotice(null);
      state.errors = [];
    } catch (e) {
      setNotice('bad', e.message);
      // The shop may have changed printers since this page was opened.
      try { state.config = await api('/api/config'); } catch (_) { /* keep the old one */ }
    }
    state.busy = '';
    render();
  }

  // ---------- events ----------
  $app.addEventListener('click', async (ev) => {
    const t = ev.target.closest('button, a');
    if (!t) return;
    const card = t.closest('[data-id]');
    const act = t.dataset.act;
    if (act === 'color' || act === 'duplex') patchFile(card.dataset.id, { [act]: t.dataset.v === 'true' });
    else if (act === 'copies') patchFile(card.dataset.id, { copies: Number(t.dataset.v) });
    else if (act === 'remove') removeFile(card.dataset.id);
    else if (t.id === 'pay') checkout();
    else if (t.id === 'back') {
      try { state.order = await api(`/api/orders/${state.order.id}/reopen`, { method: 'POST' }); setNotice(null); } catch (e) { setNotice('bad', e.message); }
      render();
    } else if (t.id === 'paid') {
      t.disabled = true;
      try { state.order = await api(`/api/orders/${state.order.id}/paid`, { method: 'POST' }); setNotice(null); } catch (e) { setNotice('bad', e.message); }
      render();
    } else if (t.id === 'copy') {
      try { await navigator.clipboard.writeText(state.order.upi.id); t.textContent = 'Copied'; } catch (_) { t.textContent = state.order.upi.id; }
    } else if (t.id === 'new') {
      store.clear(); state.order = null; state.name = ''; state.errors = []; setNotice(null); render();
    }
  });

  $app.addEventListener('change', (ev) => {
    if (ev.target.id === 'file') { upload(ev.target.files); ev.target.value = ''; }
  });
  $app.addEventListener('input', (ev) => {
    if (ev.target.id === 'name') state.name = ev.target.value;
  });
  ['dragover', 'dragenter'].forEach((n) => $app.addEventListener(n, (ev) => {
    const d = ev.target.closest('#drop');
    if (d) { ev.preventDefault(); d.classList.add('over'); }
  }));
  ['dragleave', 'drop'].forEach((n) => $app.addEventListener(n, (ev) => {
    const d = ev.target.closest('#drop');
    if (d) d.classList.remove('over');
  }));
  $app.addEventListener('drop', (ev) => {
    if (ev.target.closest('#drop')) { ev.preventDefault(); upload(ev.dataTransfer.files); }
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && state.order) refresh(); });

  // ---------- start ----------
  (async () => {
    try {
      state.config = await api('/api/config');
      document.title = state.config.shopName + ' · Print';
      const id = store.get();
      if (id) {
        try { state.order = await api('/api/orders/' + id); } catch (_) { store.clear(); }
      }
      render();
    } catch (e) {
      $app.innerHTML = '<div class="notice bad">Cannot reach the shop computer. Check that you are on the shop Wi-Fi and try again.</div>';
    }
  })();
})();
