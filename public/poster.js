(async () => {
  'use strict';
  const root = document.getElementById('root');
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rs = (n) => '₹' + (Number.isInteger(n) ? String(n) : n.toFixed(2));
  document.getElementById('print').addEventListener('click', () => window.print());
  try {
    const res = await fetch('/api/admin/poster-info');
    if (!res.ok) throw new Error('login');
    const d = await res.json();
    const p = d.prices;
    root.innerHTML = `
      <div class="hero"><h1>${esc(d.shopName)}</h1><p>Print from your phone</p></div>
      <div class="qrbox"><img src="/api/admin/qr.svg" alt="QR code to open the print page"></div>
      <div class="sub">Scan to upload and print</div>
      <div class="steps4">
        <div><b>1</b>Scan</div><div><b>2</b>Add files</div><div><b>3</b>Pay by UPI</div><div><b>4</b>Collect</div>
      </div>
      <div class="rates">B&amp;W ${rs(p.bw.single)}${d.colorEnabled ? ` · Colour ${rs(p.color.single)}` : ''} per page${d.duplex.bw ? `<br>Both sides: B&amp;W ${rs(p.bw.double)}${d.colorEnabled && d.duplex.color ? ` · Colour ${rs(p.color.double)}` : ''}` : ''}</div>
      <div class="url">${esc(d.url)}</div>
      <div class="by"><img src="/logo.webp" alt=""> ToolShoppy Print</div>`;
  } catch (_) {
    root.innerHTML = '<p>Please log in at <b>/admin</b> first, then open this page again.</p>';
  }
})();
