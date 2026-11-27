(function () {
  'use strict';
  var $ = CT.$, UI = TSCounterUI, C = TSCounter;
  var PX = 300 / 25.4; // pixels per millimetre at 300 DPI
  var SHEETS = { '4x6': { w: 152.4, h: 101.6 }, a4: { w: 210, h: 297 } };
  var photo = null, view = { zoom: 1, cx: 0, cy: 0 };

  function size() { var p = $('ppSize').value.split('x'); return { w: +p[0], h: +p[1] }; }

  // The part of the photo inside the frame, kept within the picture.
  function cropRect() {
    var s = size(), aspect = s.w / s.h;
    var w = Math.min(photo.width, photo.height * aspect) / view.zoom, h = w / aspect;
    view.cx = Math.min(photo.width - w / 2, Math.max(w / 2, view.cx));
    view.cy = Math.min(photo.height - h / 2, Math.max(h / 2, view.cy));
    return { x: view.cx - w / 2, y: view.cy - h / 2, w: w, h: h };
  }

  function cell() {
    var s = size(), c = UI.canvas(Math.round(s.w * PX), Math.round(s.h * PX)), r = cropRect();
    var g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(photo, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height);
    return c;
  }

  function layout() {
    var s = size(), sheet = SHEETS[$('ppSheet').value];
    var grid = C.photoGrid({ sheetW: sheet.w, sheetH: sheet.h, photoW: s.w, photoH: s.h, gap: 2, margin: $('ppSheet').value === 'a4' ? 5 : 3 });
    var wanted = parseInt($('ppCount').value, 10);
    var n = wanted > 0 ? Math.min(wanted, grid.positions.length) : grid.positions.length;
    return { sheet: sheet, size: s, positions: grid.positions.slice(0, n), max: grid.positions.length };
  }

  function sheetCanvas(l) {
    var c = UI.canvas(Math.round(l.sheet.w * PX), Math.round(l.sheet.h * PX)), g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    var one = cell();
    g.strokeStyle = '#9ca3af'; g.lineWidth = 2;
    l.positions.forEach(function (p) {
      var x = Math.round(p.x * PX), y = Math.round(p.y * PX);
      g.drawImage(one, x, y);
      g.strokeRect(x, y, one.width, one.height);
    });
    return c;
  }

  function draw() {
    if (!photo) return;
    var frame = $('ppFrame'), s = size();
    frame.width = Math.round(s.w * PX); frame.height = Math.round(s.h * PX);
    frame.getContext('2d').drawImage(cell(), 0, 0);
    try {
      var l = layout(), full = sheetCanvas(l), prev = $('ppPreview');
      var k = Math.min(1, 600 / full.width);
      prev.width = Math.round(full.width * k); prev.height = Math.round(full.height * k);
      prev.getContext('2d').drawImage(full, 0, 0, prev.width, prev.height);
      CT.say('ppMsg', l.positions.length + ' of up to ' + l.max + ' photos on this sheet.');
    } catch (e) { CT.say('ppMsg', e.message, true); }
  }

  var pending = false;
  function redraw() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(function () { pending = false; draw(); });
  }

  function load(files) {
    var f = files[0];
    if (!CT.isImage(f)) return CT.say('ppMsg', 'Choose a photo file.', true);
    UI.loadPhoto(f, 3000).then(function (c) {
      photo = c;
      view = { zoom: 1, cx: c.width / 2, cy: c.height / 2 };
      $('ppZoom').value = 100;
      $('ppUi').hidden = false;
      draw();
    }).catch(function () { CT.say('ppMsg', CT.unreadable, true); });
  }

  var drag = null;
  $('ppFrame').addEventListener('pointerdown', function (e) {
    drag = { x: e.clientX, y: e.clientY };
    this.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  $('ppFrame').addEventListener('pointermove', function (e) {
    if (!drag) return;
    var k = cropRect().w / this.getBoundingClientRect().width;
    view.cx -= (e.clientX - drag.x) * k;
    view.cy -= (e.clientY - drag.y) * k;
    drag = { x: e.clientX, y: e.clientY };
    redraw();
  });
  ['pointerup', 'pointercancel'].forEach(function (n) { $('ppFrame').addEventListener(n, function () { drag = null; }); });
  $('ppFrame').addEventListener('keydown', function (e) {
    var d = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (!d || !photo) return;
    e.preventDefault();
    var step = cropRect().w / 50;
    view.cx += d[0] * step; view.cy += d[1] * step;
    redraw();
  });
  $('ppZoom').addEventListener('input', function () { view.zoom = this.value / 100; redraw(); });
  ['ppSize', 'ppSheet', 'ppCount'].forEach(function (id) { $(id).addEventListener('input', redraw); });

  $('ppJpg').addEventListener('click', function () {
    try {
      sheetCanvas(layout()).toBlob(function (b) {
        if (!b) return CT.say('ppMsg', 'Could not create the image on this device.', true);
        // Mark the file as 300 DPI so print software uses the true size.
        b.arrayBuffer().then(function (a) {
          var u = new Uint8Array(a);
          if (u[6] === 0x4A && u[7] === 0x46) { u[13] = 1; u[14] = 1; u[15] = 44; u[16] = 1; u[17] = 44; }
          TS.downloadBlob(new Blob([u], { type: 'image/jpeg' }), 'passport-sheet.jpg');
          CT.say('ppMsg', 'Downloaded passport-sheet.jpg. Print at actual size.');
          CT.track('passport-photo-sheet', { format: 'jpg' });
        });
      }, 'image/jpeg', 0.95);
    } catch (e) { CT.say('ppMsg', e.message, true); }
  });

  $('ppPdf').addEventListener('click', function () {
    var l;
    try { l = layout(); } catch (e) { return CT.say('ppMsg', e.message, true); }
    PDFLib.PDFDocument.create().then(function (doc) {
      var page = doc.addPage([C.mm(l.sheet.w), C.mm(l.sheet.h)]);
      return UI.jpegBytes(sheetCanvas(l), 0.95).then(function (b) { return doc.embedJpg(b); }).then(function (img) {
        page.drawImage(img, { x: 0, y: 0, width: page.getWidth(), height: page.getHeight() });
        return UI.savePdf(doc, 'passport-sheet.pdf');
      });
    }).then(function () {
      CT.say('ppMsg', 'Downloaded passport-sheet.pdf. Print at actual size.');
      CT.track('passport-photo-sheet', { format: 'pdf' });
    }).catch(function (e) { CT.say('ppMsg', 'Could not build the PDF: ' + e.message, true); });
  });

  TS.setupDropZone($('ppDrop'), $('ppFile'), load, { preview: false });
})();
