// ToolShoppy — browser helpers shared by the counter tools (photo loading, corner crop,
// straightening, printing). Pure maths lives in counter-lib.js. Nothing here uploads anything.
(function (global) {
  'use strict';
  var C = global.TSCounter;

  function canvas(w, h) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  // Decodes a photo the right way up and caps its size so old phones do not run out of memory.
  function loadPhoto(file, maxSide) {
    var limit = maxSide || 2600;
    function draw(src, w, h) {
      var k = Math.min(1, limit / Math.max(w, h));
      var c = canvas(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)));
      var g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(src, 0, 0, c.width, c.height);
      return c;
    }
    function viaImg() {
      return global.TS.loadImage(file).then(function (r) { return draw(r.img, r.img.naturalWidth, r.img.naturalHeight); });
    }
    if (global.createImageBitmap) {
      return createImageBitmap(file, { imageOrientation: 'from-image' })
        .then(function (b) { var c = draw(b, b.width, b.height); if (b.close) b.close(); return c; }, viaImg);
    }
    return viaImg();
  }

  function rotate90(src) {
    var c = canvas(src.height, src.width), g = c.getContext('2d');
    g.translate(src.height, 0); g.rotate(Math.PI / 2); g.drawImage(src, 0, 0);
    return c;
  }

  // Straightens the four-corner area into a new canvas.
  function extract(src, quad, size) {
    var s = size || C.quadSize(quad, 2200);
    var data = src.getContext('2d').getImageData(0, 0, src.width, src.height).data;
    var out = canvas(s.w, s.h), g = out.getContext('2d');
    var img = g.createImageData(s.w, s.h);
    img.data.set(C.warp(data, src.width, src.height, quad, s.w, s.h));
    g.putImageData(img, 0, 0);
    return out;
  }

  function enhanced(src, mode) {
    var c = canvas(src.width, src.height), g = c.getContext('2d');
    g.drawImage(src, 0, 0);
    if (mode && mode !== 'original') {
      var img = g.getImageData(0, 0, c.width, c.height);
      C.enhance(img.data, c.width, c.height, mode);
      g.putImageData(img, 0, 0);
    }
    return c;
  }

  // Four draggable corners over a photo. Returns { quad(), setSource(canvas) }.
  // Works with mouse, touch and keyboard (Tab to a corner, then arrow keys).
  function cornerEditor(host) {
    var source = null, points = [], active = -1;
    host.style.position = 'relative';
    host.style.touchAction = 'none';
    host.style.lineHeight = '0';
    host.style.userSelect = 'none';
    var view = canvas(1, 1);
    view.style.cssText = 'width:100%;height:auto;display:block;border-radius:10px;';
    view.setAttribute('aria-label', 'Photo with four adjustable corners');
    host.innerHTML = '';
    host.appendChild(view);
    var loupe = canvas(120, 120);
    loupe.setAttribute('aria-hidden', 'true');
    loupe.style.cssText = 'position:absolute;top:8px;width:120px;height:120px;border-radius:50%;border:3px solid #fff;box-shadow:0 4px 16px rgba(0,0,0,0.4);display:none;pointer-events:none;background:#000;';
    host.appendChild(loupe);
    var names = ['Top left corner', 'Top right corner', 'Bottom right corner', 'Bottom left corner'];
    var handles = names.map(function (name, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label', name + ' (use arrow keys to adjust)');
      b.style.cssText = 'position:absolute;width:40px;height:40px;margin:-20px 0 0 -20px;border-radius:50%;border:3px solid #DC2626;background:rgba(255,255,255,0.35);cursor:grab;touch-action:none;padding:0;';
      b.addEventListener('pointerdown', function (e) {
        active = i; b.setPointerCapture(e.pointerId); e.preventDefault();
      });
      b.addEventListener('pointermove', function (e) {
        if (active !== i) return;
        var r = view.getBoundingClientRect();
        move(i, (e.clientX - r.left) / r.width * source.width, (e.clientY - r.top) / r.height * source.height);
        showLoupe(i);
      });
      ['pointerup', 'pointercancel'].forEach(function (n) {
        b.addEventListener(n, function () { active = -1; loupe.style.display = 'none'; });
      });
      b.addEventListener('keydown', function (e) {
        var step = (e.shiftKey ? 20 : 4);
        var d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
        if (!d) return;
        e.preventDefault();
        move(i, points[i].x + d[0], points[i].y + d[1]);
      });
      host.appendChild(b);
      return b;
    });

    function move(i, x, y) {
      points[i] = { x: Math.max(0, Math.min(source.width, x)), y: Math.max(0, Math.min(source.height, y)) };
      draw();
    }
    function showLoupe(i) {
      var g = loupe.getContext('2d'), p = points[i], span = Math.max(source.width, source.height) / 12;
      g.fillStyle = '#000'; g.fillRect(0, 0, 120, 120);
      g.drawImage(source, p.x - span / 2, p.y - span / 2, span, span, 0, 0, 120, 120);
      g.strokeStyle = '#DC2626'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(60, 40); g.lineTo(60, 80); g.moveTo(40, 60); g.lineTo(80, 60); g.stroke();
      loupe.style.display = 'block';
      // Keep the magnifier on the side away from the finger.
      var left = p.x < source.width / 2;
      loupe.style.right = left ? '8px' : 'auto';
      loupe.style.left = left ? 'auto' : '8px';
    }
    function draw() {
      var g = view.getContext('2d'), k = view.width / source.width;
      g.drawImage(source, 0, 0, view.width, view.height);
      g.beginPath();
      points.forEach(function (p, i) { g[i ? 'lineTo' : 'moveTo'](p.x * k, p.y * k); });
      g.closePath();
      g.lineWidth = Math.max(2, view.width / 300);
      g.strokeStyle = '#DC2626';
      g.stroke();
      g.fillStyle = 'rgba(220,38,38,0.10)';
      g.fill();
      handles.forEach(function (h, i) {
        h.style.left = (points[i].x / source.width * 100) + '%';
        h.style.top = (points[i].y / source.height * 100) + '%';
      });
    }

    return {
      setSource: function (src) {
        source = src;
        var k = Math.min(1, 900 / src.width);
        view.width = Math.round(src.width * k);
        view.height = Math.round(src.height * k);
        var mx = src.width * 0.06, my = src.height * 0.06;
        points = [{ x: mx, y: my }, { x: src.width - mx, y: my }, { x: src.width - mx, y: src.height - my }, { x: mx, y: src.height - my }];
        draw();
      },
      full: function () {
        points = [{ x: 0, y: 0 }, { x: source.width, y: 0 }, { x: source.width, y: source.height }, { x: 0, y: source.height }];
        draw();
      },
      quad: function () { return C.orderQuad(points); },
      source: function () { return source; },
    };
  }

  function jpegBytes(c, quality) {
    return new Promise(function (resolve, reject) {
      c.toBlob(function (b) {
        if (!b) return reject(new Error('Could not create the image. The photo may be too large for this device.'));
        b.arrayBuffer().then(function (a) { resolve(new Uint8Array(a)); }, reject);
      }, 'image/jpeg', quality || 0.9);
    });
  }

  function savePdf(doc, name) {
    return doc.save().then(function (bytes) {
      global.TS.downloadBlob(new Blob([bytes], { type: 'application/pdf' }), name);
      return bytes.length;
    });
  }

  // Prints a self-contained HTML document through a hidden frame ("Save as PDF" works too).
  function printHtml(title, css, bodyHtml) {
    var old = document.getElementById('tsPrintFrame');
    if (old) old.remove();
    var f = document.createElement('iframe');
    f.id = 'tsPrintFrame';
    f.title = 'Print preview';
    f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
    document.body.appendChild(f);
    var d = f.contentDocument;
    var esc = escapeHtml;
    d.open();
    d.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + esc(title) + '</title><style>' + css + '</style></head><body>' + bodyHtml + '</body></html>');
    d.close();
    var go = function () { f.contentWindow.focus(); f.contentWindow.print(); };
    var imgs = Array.prototype.slice.call(d.images);
    Promise.all(imgs.map(function (i) { return i.complete ? null : new Promise(function (r) { i.onload = i.onerror = r; }); }))
      .then(function () { setTimeout(go, 50); });
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  global.TSCounterUI = {
    canvas: canvas, loadPhoto: loadPhoto, rotate90: rotate90, extract: extract, enhanced: enhanced,
    cornerEditor: cornerEditor, jpegBytes: jpegBytes, savePdf: savePdf, printHtml: printHtml, escapeHtml: escapeHtml,
  };
})(window);
