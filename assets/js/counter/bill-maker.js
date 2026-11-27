(function () {
  'use strict';
  var $ = CT.$, UI = TSCounterUI, C = TSCounter;
  var KEY = 'ts-bill-shop';
  var SHOP = ['blShop', 'blPhone', 'blVpa', 'blAddress', 'blGstin', 'blTax', 'blPaper'];
  var esc = UI.escapeHtml;

  function money(p) { return '₹' + (p / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

  function store(patch) {
    try {
      var data = JSON.parse(localStorage.getItem(KEY) || '{}');
      localStorage.setItem(KEY, JSON.stringify(Object.assign(data, patch)));
    } catch (e) { /* private mode: the bill still works */ }
  }
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } }

  function addRow() {
    var row = document.createElement('div');
    row.className = 'ct-item';
    row.innerHTML = '<input type="text" maxlength="80" placeholder="Item" aria-label="Item name">'
      + '<input type="number" min="0" step="any" value="1" placeholder="Qty" aria-label="Quantity" inputmode="decimal">'
      + '<input type="number" min="0" step="0.01" placeholder="Price ₹" aria-label="Price each in rupees" inputmode="decimal">'
      + '<button type="button" aria-label="Remove item">✕</button>';
    row.querySelector('button').addEventListener('click', function () {
      row.remove();
      if (!$('blItems').children.length) addRow();
      update();
    });
    $('blItems').appendChild(row);
    return row;
  }

  function items() {
    return Array.prototype.map.call($('blItems').children, function (row) {
      var i = row.querySelectorAll('input');
      return { name: i[0].value.trim(), qty: i[1].value, price: i[2].value };
    });
  }

  function totals() { return C.billTotals(items(), { discount: $('blDiscount').value, taxPercent: $('blTax').value }); }
  function update() { $('blTotal').textContent = money(totals().total); }

  function qrImage(uri) {
    var qr = qrcode(0, 'M');
    qr.addData(unescape(encodeURIComponent(uri)), 'Byte');
    qr.make();
    return qr.createDataURL(5, 4);
  }

  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function print() {
    var list = items().filter(function (i) { return Number(i.qty) > 0 && Number(i.price) > 0; });
    if (!list.length) return CT.say('blMsg', 'Add at least one item with a quantity and price.', true);
    var vpa = $('blVpa').value.trim();
    var t = totals(), number = $('blNumber').value.trim(), paper = $('blPaper').value;
    var uri = vpa ? C.upiUri({ vpa: vpa, name: $('blShop').value.trim(), paise: t.total, note: 'Bill ' + number }) : null;
    if (vpa && !uri) return CT.say('blMsg', 'That UPI ID does not look right (example: name@bank).', true);
    var date = $('blDate').value ? $('blDate').value.split('-').reverse().join('/') : '';
    var rows = list.map(function (i) {
      var line = Math.round(Number(i.qty) * Math.round(Number(i.price) * 100));
      return '<tr><td>' + esc(i.name || 'Item') + '</td><td class="n">' + esc(i.qty) + '</td><td class="n">' + Number(i.price).toFixed(2) + '</td><td class="n">' + (line / 100).toFixed(2) + '</td></tr>';
    }).join('');
    var sum = function (label, value, strong) { return '<tr class="' + (strong ? 'total' : '') + '"><td>' + label + '</td><td class="n">' + value + '</td></tr>'; };
    var html = '<header><h1>' + esc($('blShop').value.trim() || 'Bill') + '</h1>'
      + ($('blAddress').value.trim() ? '<p>' + esc($('blAddress').value.trim()).replace(/\n/g, '<br>') + '</p>' : '')
      + ($('blPhone').value.trim() ? '<p>Phone: ' + esc($('blPhone').value.trim()) + '</p>' : '')
      + ($('blGstin').value.trim() ? '<p>GSTIN: ' + esc($('blGstin').value.trim()) + '</p>' : '') + '</header>'
      + '<p class="meta">' + (number ? 'Bill no. ' + esc(number) + ' &nbsp; ' : '') + (date ? 'Date ' + esc(date) : '')
      + ($('blCustomer').value.trim() ? '<br>Customer: ' + esc($('blCustomer').value.trim()) : '') + '</p>'
      + '<table><thead><tr><th>Item</th><th class="n">Qty</th><th class="n">Price</th><th class="n">Amount</th></tr></thead><tbody>' + rows + '</tbody></table>'
      + '<table class="sums"><tbody>' + sum('Subtotal', money(t.subtotal))
      + (t.discount ? sum('Discount', '− ' + money(t.discount)) : '')
      + (t.tax ? sum('Tax ' + esc($('blTax').value) + '%', money(t.tax)) : '')
      + sum('Total', money(t.total), true) + '</tbody></table>'
      + (uri && t.total > 0 ? '<div class="pay"><img src="' + qrImage(uri) + '" alt="UPI QR code"><p>Scan to pay ' + money(t.total) + '<br>' + esc(vpa) + '</p></div>' : '')
      + '<p class="thanks">Thank you</p>';
    var page = paper === '80' ? '@page{size:80mm auto;margin:3mm}body{width:72mm;font-size:11px}'
      : '@page{size:' + (paper === 'a5' ? 'A5' : 'A4') + ';margin:14mm}body{font-size:13px}';
    var css = page + 'body{font-family:system-ui,"Nirmala UI",sans-serif;color:#000;margin:0}header{text-align:center}h1{margin:0 0 4px;font-size:1.5em}p{margin:3px 0}.meta{margin:10px 0}'
      + 'table{width:100%;border-collapse:collapse}th,td{padding:4px 2px;text-align:left;vertical-align:top;border-bottom:1px solid #ccc;overflow-wrap:anywhere}.n{text-align:right;white-space:nowrap}'
      + '.sums{margin-top:6px;margin-left:auto;width:' + (paper === '80' ? '100%' : '60%') + '}.total td{font-weight:700;font-size:1.15em;border-top:2px solid #000}'
      + '.pay{text-align:center;margin-top:14px}.pay img{width:' + (paper === '80' ? '38mm' : '42mm') + ';height:auto}.thanks{text-align:center;margin-top:12px}';
    UI.printHtml('Bill ' + number, css, html);
    store({ last: number });
    CT.say('blMsg', 'Print window opened. Choose “Save as PDF” to keep a file.');
    CT.track('bill-maker', { upi: !!uri });
  }

  function nextNumber(last) {
    var m = String(last || '').match(/^(.*?)(\d+)$/);
    return m ? m[1] + String(Number(m[2]) + 1).padStart(m[2].length, '0') : '1';
  }

  function newBill() {
    $('blItems').innerHTML = '';
    addRow();
    $('blCustomer').value = '';
    $('blDiscount').value = '';
    $('blDate').value = today();
    $('blNumber').value = nextNumber(load().last);
    update();
    CT.say('blMsg', '');
  }

  var saved = load();
  SHOP.forEach(function (id) {
    if (saved[id] !== undefined) $(id).value = saved[id];
    $(id).addEventListener('input', function () { var p = {}; p[id] = $(id).value; store(p); update(); });
  });
  $('blItems').addEventListener('input', update);
  $('blDiscount').addEventListener('input', update);
  $('blAdd').addEventListener('click', function () { addRow().querySelector('input').focus(); });
  $('blPrint').addEventListener('click', print);
  $('blNew').addEventListener('click', newBill);
  newBill();
})();
