(function () {
  'use strict';
  var $ = CT.$, UI = TSCounterUI, C = TSCounter;
  var MAX_BYTES = 80 * 1024 * 1024;
  var files = [];

  function totalPages() { return files.reduce(function (n, f) { return n + f.pages; }, 0); }

  function render() {
    var list = $('npList');
    list.innerHTML = '';
    files.forEach(function (f, i) {
      var li = document.createElement('li');
      var name = document.createElement('span');
      name.textContent = f.name + ' (' + f.pages + ' page' + (f.pages === 1 ? '' : 's') + ')';
      li.appendChild(name);
      [['↑', 'Move ' + f.name + ' up', i === 0, function () { files.splice(i - 1, 0, files.splice(i, 1)[0]); }],
        ['↓', 'Move ' + f.name + ' down', i === files.length - 1, function () { files.splice(i + 1, 0, files.splice(i, 1)[0]); }],
        ['✕', 'Remove ' + f.name, false, function () { files.splice(i, 1); }]].forEach(function (a) {
        var b = document.createElement('button');
        b.type = 'button'; b.textContent = a[0]; b.setAttribute('aria-label', a[1]); b.disabled = a[2];
        b.addEventListener('click', function () { a[3](); render(); });
        li.appendChild(b);
      });
      list.appendChild(li);
    });
    $('npUi').hidden = !files.length;
    $('npIn').textContent = totalPages();
    $('npOut').textContent = Math.ceil(totalPages() / +$('npCount').value);
  }

  function readOne(file) {
    if (file.size > MAX_BYTES) return Promise.reject(new Error(file.name + ' is over 80 MB.'));
    var isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    if (isPdf) {
      return file.arrayBuffer().then(function (buf) {
        var bytes = new Uint8Array(buf);
        return PDFLib.PDFDocument.load(bytes).then(function (doc) {
          return { name: file.name, kind: 'pdf', bytes: bytes, pages: doc.getPageCount() };
        }, function (e) {
          if (/encrypt/i.test(e.message)) throw new Error(file.name + ' is password protected. Remove the password with Unlock PDF first.');
          throw new Error(file.name + ' could not be read as a PDF.');
        });
      });
    }
    if (!/^image\/(jpeg|png)$/.test(file.type)) return Promise.reject(new Error(file.name + ': use PDF, JPG or PNG.'));
    return UI.loadPhoto(file, 2400).then(function (c) { return { name: file.name, kind: 'image', canvas: c, pages: 1 }; },
      function () { throw new Error(file.name + ' could not be read.'); });
  }

  function add(list) {
    CT.say('npMsg', 'Reading…');
    var errors = [];
    Array.prototype.slice.call(list).reduce(function (chain, file) {
      return chain.then(function () {
        return readOne(file).then(function (entry) { files.push(entry); render(); }, function (e) { errors.push(e.message); });
      });
    }, Promise.resolve()).then(function () { CT.say('npMsg', errors.join(' '), errors.length > 0); });
  }

  // Every source page as { embed, w, h, turn } where turn is the page's own rotation.
  function sourcePages(doc) {
    var out = [];
    return files.reduce(function (chain, f) {
      return chain.then(function () {
        if (f.kind === 'image') {
          return UI.jpegBytes(f.canvas, 0.9).then(function (b) { return doc.embedJpg(b); }).then(function (img) {
            out.push({ image: img, w: f.canvas.width, h: f.canvas.height, turn: 0 });
          });
        }
        return PDFLib.PDFDocument.load(f.bytes).then(function (src) {
          var pages = src.getPages();
          return pages.reduce(function (c, page) {
            return c.then(function () {
              var turn = ((page.getRotation().angle % 360) + 360) % 360;
              var box = page.getCropBox();
              var bounds = { left: box.x, bottom: box.y, right: box.x + box.width, top: box.y + box.height };
              // A page with no content stream cannot be embedded; keep its place as a blank.
              if (!page.node.Contents()) { out.push({ blank: true, w: box.width, h: box.height, turn: turn }); return null; }
              return doc.embedPage(page, bounds).then(function (embed) {
                out.push({ embed: embed, w: box.width, h: box.height, turn: turn });
              });
            });
          }, Promise.resolve());
        });
      });
    }, Promise.resolve()).then(function () { return out; });
  }

  function place(sheet, item, cell, sheetH) {
    var sideways = item.turn === 90 || item.turn === 270;
    var shownW = sideways ? item.h : item.w, shownH = sideways ? item.w : item.h;
    var box = C.fitInto(shownW, shownH, cell);
    var x = box.x, y = sheetH - box.y - box.h, k = box.scale;
    if (item.blank) return;
    if (item.image) { sheet.drawImage(item.image, { x: x, y: y, width: box.w, height: box.h }); return; }
    var w = item.w * k, h = item.h * k;
    // /Rotate turns a page clockwise; PDF drawing rotates anticlockwise around the anchor.
    var at = { 0: [x, y, 0], 90: [x, y + box.h, -90], 180: [x + box.w, y + box.h, 180], 270: [x + box.w, y, 90] }[item.turn] || [x, y, 0];
    sheet.drawPage(item.embed, { x: at[0], y: at[1], width: w, height: h, rotate: PDFLib.degrees(at[2]) });
  }

  $('npDownload').addEventListener('click', function () {
    if (!files.length) return;
    var btn = this, border = $('npBorder').value === '1';
    var layout = C.nupLayout(+$('npCount').value);
    btn.disabled = true;
    CT.say('npMsg', 'Building PDF…');
    PDFLib.PDFDocument.create().then(function (doc) {
      return sourcePages(doc).then(function (items) {
        var sheet = null;
        items.forEach(function (item, i) {
          var slot = i % layout.cells.length;
          if (slot === 0) sheet = doc.addPage([layout.pageW, layout.pageH]);
          var cell = layout.cells[slot];
          place(sheet, item, cell, layout.pageH);
          if (border) sheet.drawRectangle({ x: cell.x, y: layout.pageH - cell.y - cell.h, width: cell.w, height: cell.h, borderWidth: 0.4, borderColor: PDFLib.rgb(0.7, 0.7, 0.7) });
        });
        var sheets = doc.getPageCount();
        return UI.savePdf(doc, 'pages-per-sheet.pdf').then(function (size) {
          CT.say('npMsg', 'Downloaded pages-per-sheet.pdf · ' + sheets + ' side(s) · ' + TS.formatBytes(size));
          CT.track('pages-per-sheet', { per: layout.cells.length });
        });
      });
    }).catch(function (e) { CT.say('npMsg', 'Could not build the PDF: ' + e.message, true); })
      .then(function () { btn.disabled = false; });
  });

  $('npCount').addEventListener('change', render);
  $('npClear').addEventListener('click', function () { files = []; render(); CT.say('npMsg', ''); });
  $('npFile').addEventListener('click', function () { this.value = ''; });
  TS.setupDropZone($('npDrop'), $('npFile'), add, { preview: false });
})();
