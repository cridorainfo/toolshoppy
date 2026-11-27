// ToolShoppy — pure logic for the counter tools (document scan, ID card, photo sheet,
// pages per sheet, bill maker, signature clean-up). No DOM access, so the same file runs
// in the browser (window.TSCounter) and under `node --test` (module.exports).
(function (root, factory) {
  var lib = factory();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else root.TSCounter = lib;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var A4 = { w: 595.28, h: 841.89 }; // PDF points
  function mm(v) { return v * 72 / 25.4; }

  // ---------- Corner crop and perspective ----------
  function orderQuad(points) {
    var cx = 0, cy = 0;
    points.forEach(function (p) { cx += p.x / 4; cy += p.y / 4; });
    // Sorted by angle around the centre this is clockwise on screen (y grows downwards).
    var sorted = points.slice().sort(function (a, b) {
      return Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx);
    });
    var start = 0;
    for (var i = 1; i < 4; i++) {
      if (sorted[i].x + sorted[i].y < sorted[start].x + sorted[start].y) start = i;
    }
    return sorted.slice(start).concat(sorted.slice(0, start));
  }

  function solve(m, v) {
    var n = v.length, i, j, k;
    for (i = 0; i < n; i++) {
      var pivot = i;
      for (j = i + 1; j < n; j++) if (Math.abs(m[j][i]) > Math.abs(m[pivot][i])) pivot = j;
      var tm = m[i]; m[i] = m[pivot]; m[pivot] = tm;
      var tv = v[i]; v[i] = v[pivot]; v[pivot] = tv;
      if (Math.abs(m[i][i]) < 1e-12) throw new Error('The four corners must not sit on one line.');
      for (j = i + 1; j < n; j++) {
        var f = m[j][i] / m[i][i];
        for (k = i; k < n; k++) m[j][k] -= f * m[i][k];
        v[j] -= f * v[i];
      }
    }
    var x = new Array(n);
    for (i = n - 1; i >= 0; i--) {
      var s = v[i];
      for (k = i + 1; k < n; k++) s -= m[i][k] * x[k];
      x[i] = s / m[i][i];
    }
    return x;
  }

  // 3x3 projective transform (as 9 numbers) taking the four `from` points to the `to` points.
  function homography(from, to) {
    var m = [], v = [];
    for (var i = 0; i < 4; i++) {
      var x = from[i].x, y = from[i].y, X = to[i].x, Y = to[i].y;
      m.push([x, y, 1, 0, 0, 0, -X * x, -X * y]); v.push(X);
      m.push([0, 0, 0, x, y, 1, -Y * x, -Y * y]); v.push(Y);
    }
    return solve(m, v).concat(1);
  }

  function applyHomography(h, x, y) {
    var d = h[6] * x + h[7] * y + h[8];
    return { x: (h[0] * x + h[1] * y + h[2]) / d, y: (h[3] * x + h[4] * y + h[5]) / d };
  }

  function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

  function quadSize(q, maxSide) {
    var w = (dist(q[0], q[1]) + dist(q[3], q[2])) / 2;
    var h = (dist(q[0], q[3]) + dist(q[1], q[2])) / 2;
    var k = Math.min(1, (maxSide || 2400) / Math.max(w, h));
    return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
  }

  // Straightens the quad of an RGBA buffer into a dw x dh RGBA buffer (bilinear sampling).
  function warp(src, sw, sh, quad, dw, dh) {
    var h = homography([{ x: 0, y: 0 }, { x: dw, y: 0 }, { x: dw, y: dh }, { x: 0, y: dh }], quad);
    var out = new Uint8ClampedArray(dw * dh * 4);
    for (var y = 0; y < dh; y++) {
      for (var x = 0; x < dw; x++) {
        // Sample at pixel centres.
        var p = applyHomography(h, x + 0.5, y + 0.5);
        var fx = Math.min(sw - 1, Math.max(0, p.x - 0.5)), fy = Math.min(sh - 1, Math.max(0, p.y - 0.5));
        var x0 = Math.floor(fx), y0 = Math.floor(fy);
        var x1 = Math.min(sw - 1, x0 + 1), y1 = Math.min(sh - 1, y0 + 1);
        var ax = fx - x0, ay = fy - y0;
        var i00 = (y0 * sw + x0) * 4, i10 = (y0 * sw + x1) * 4, i01 = (y1 * sw + x0) * 4, i11 = (y1 * sw + x1) * 4;
        var o = (y * dw + x) * 4;
        for (var c = 0; c < 3; c++) {
          var top = src[i00 + c] + (src[i10 + c] - src[i00 + c]) * ax;
          var bottom = src[i01 + c] + (src[i11 + c] - src[i01 + c]) * ax;
          out[o + c] = top + (bottom - top) * ay;
        }
        out[o + 3] = 255;
      }
    }
    return out;
  }

  function luminance(d, i) { return 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; }

  // mode: 'original' | 'gray' | 'bright' | 'bw'. Edits the RGBA buffer in place.
  function enhance(d, w, h, mode) {
    var i, n = w * h;
    if (mode === 'original') return d;
    if (mode === 'gray') {
      for (i = 0; i < n * 4; i += 4) d[i] = d[i + 1] = d[i + 2] = luminance(d, i);
      return d;
    }
    if (mode === 'bright') {
      for (i = 0; i < n * 4; i += 4) {
        for (var c = 0; c < 3; c++) d[i + c] = (d[i + c] - 128) * 1.25 + 146;
      }
      return d;
    }
    // Black and white with a local threshold, so shadows do not turn into black patches.
    var gray = new Float64Array(n);
    for (i = 0; i < n; i++) gray[i] = luminance(d, i * 4);
    var W = w + 1;
    var sum = new Float64Array(W * (h + 1));
    for (var y = 1; y <= h; y++) {
      var row = 0;
      for (var x = 1; x <= w; x++) {
        row += gray[(y - 1) * w + (x - 1)];
        sum[y * W + x] = sum[(y - 1) * W + x] + row;
      }
    }
    var r = Math.max(7, Math.round(Math.max(w, h) / 40));
    for (y = 0; y < h; y++) {
      var y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
      for (x = 0; x < w; x++) {
        var x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
        var mean = (sum[y1 * W + x1] - sum[y0 * W + x1] - sum[y1 * W + x0] + sum[y0 * W + x0]) / ((x1 - x0) * (y1 - y0));
        var v = gray[y * w + x] < mean * 0.85 ? 0 : 255;
        var o = (y * w + x) * 4;
        d[o] = d[o + 1] = d[o + 2] = v;
      }
    }
    return d;
  }

  // ---------- Page layouts (points, origin at the TOP-left) ----------
  function fitInto(w, h, box) {
    var k = Math.min(box.w / w, box.h / h);
    return { x: box.x + (box.w - w * k) / 2, y: box.y + (box.h - h * k) / 2, w: w * k, h: h * k, scale: k };
  }

  var NUP = { 2: [2, 1, true], 4: [2, 2, false], 6: [3, 2, true], 9: [3, 3, false], 16: [4, 4, false] };

  function nupLayout(n, opts) {
    var spec = NUP[n];
    if (!spec) throw new Error('Choose 2, 4, 6, 9 or 16 pages per sheet.');
    var o = opts || {};
    var margin = o.margin === undefined ? 18 : o.margin, gap = o.gap === undefined ? 8 : o.gap;
    var cols = spec[0], rows = spec[1];
    var pageW = spec[2] ? A4.h : A4.w, pageH = spec[2] ? A4.w : A4.h;
    var cw = (pageW - 2 * margin - (cols - 1) * gap) / cols;
    var ch = (pageH - 2 * margin - (rows - 1) * gap) / rows;
    var cells = [];
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) cells.push({ x: margin + c * (cw + gap), y: margin + r * (ch + gap), w: cw, h: ch });
    }
    return { pageW: pageW, pageH: pageH, cells: cells };
  }

  // All lengths in millimetres. Returns positions of photos centred on the sheet.
  function photoGrid(p) {
    var cols = Math.floor((p.sheetW - 2 * p.margin + p.gap) / (p.photoW + p.gap) + 1e-9);
    var rows = Math.floor((p.sheetH - 2 * p.margin + p.gap) / (p.photoH + p.gap) + 1e-9);
    if (cols < 1 || rows < 1) throw new Error('The photo is larger than the sheet.');
    var usedW = cols * p.photoW + (cols - 1) * p.gap, usedH = rows * p.photoH + (rows - 1) * p.gap;
    var x0 = (p.sheetW - usedW) / 2, y0 = (p.sheetH - usedH) / 2;
    var positions = [];
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) positions.push({ x: x0 + c * (p.photoW + p.gap), y: y0 + r * (p.photoH + p.gap) });
    }
    return { cols: cols, rows: rows, positions: positions };
  }

  // ID-1 cards (bank card size, also PVC ID cards): 85.60 x 53.98 mm.
  function idCardLayout() {
    var w = mm(85.6), h = mm(53.98), x = (A4.w - w) / 2, top = mm(30), gap = mm(12);
    return { pageW: A4.w, pageH: A4.h, front: { x: x, y: top, w: w, h: h }, back: { x: x, y: top + h + gap, w: w, h: h } };
  }

  // ---------- Bill maker ----------
  function paise(v) { var n = Number(v); return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0; }

  // Returns every amount in paise (integers).
  function billTotals(items, opts) {
    var o = opts || {};
    var subtotal = 0;
    (items || []).forEach(function (it) {
      var qty = Number(it.qty);
      if (!Number.isFinite(qty) || qty <= 0) return;
      subtotal += Math.round(qty * paise(it.price));
    });
    var discount = Math.min(subtotal, paise(o.discount));
    var taxPercent = Math.min(100, Math.max(0, Number(o.taxPercent) || 0));
    var tax = Math.round((subtotal - discount) * taxPercent / 100);
    return { subtotal: subtotal, discount: discount, tax: tax, total: subtotal - discount + tax };
  }

  var VPA_RE = /^[A-Za-z0-9._-]{2,256}@[A-Za-z][A-Za-z0-9.-]{1,63}$/;

  function upiUri(p) {
    var vpa = String(p.vpa || '').trim();
    if (!VPA_RE.test(vpa)) return null;
    var parts = ['pa=' + encodeURIComponent(vpa).replace('%40', '@')];
    if (p.name) parts.push('pn=' + encodeURIComponent(p.name));
    if (p.paise > 0) parts.push('am=' + (p.paise / 100).toFixed(2));
    parts.push('cu=INR');
    if (p.note) parts.push('tn=' + encodeURIComponent(p.note));
    return 'upi://pay?' + parts.join('&');
  }

  // ---------- Signature clean-up ----------
  var INKS = { black: [0, 0, 0], blue: [20, 40, 140], original: null };

  // strength 0..100: higher keeps fainter strokes.
  function cleanSignature(d, opts) {
    var o = opts || {};
    var strength = o.strength === undefined ? 50 : o.strength;
    var ink = INKS[o.ink || 'black'];
    // The paper brightness is the 80th percentile: signatures cover only a small part of the photo.
    var hist = new Array(256).fill(0), i, total = d.length / 4;
    for (i = 0; i < d.length; i += 4) hist[Math.round(luminance(d, i))]++;
    var seen = 0, paper = 255;
    for (i = 0; i < 256; i++) { seen += hist[i]; if (seen >= total * 0.8) { paper = i; break; } }
    var threshold = paper * (0.45 + strength / 100 * 0.4);
    var white = o.background === 'white';
    for (i = 0; i < d.length; i += 4) {
      var l = luminance(d, i);
      if (l >= threshold || d[i + 3] === 0) {
        d[i] = d[i + 1] = d[i + 2] = 255;
        d[i + 3] = white ? 255 : 0;
        continue;
      }
      if (ink) { d[i] = ink[0]; d[i + 1] = ink[1]; d[i + 2] = ink[2]; }
      // Soften only the faintest edge pixels.
      var edge = Math.min(1, (threshold - l) / (threshold * 0.15 || 1));
      if (white) {
        for (var c = 0; c < 3; c++) d[i + c] = 255 + (d[i + c] - 255) * edge;
        d[i + 3] = 255;
      } else d[i + 3] = Math.round(255 * edge);
    }
    return d;
  }

  // Bounding box of pixels that are neither transparent nor white.
  function inkBounds(d, w, h) {
    var minX = w, minY = h, maxX = -1, maxY = -1;
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var i = (y * w + x) * 4;
        if (d[i + 3] < 32 || (d[i] > 245 && d[i + 1] > 245 && d[i + 2] > 245)) continue;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    return maxX < 0 ? null : { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
  }

  return {
    A4: A4, mm: mm,
    orderQuad: orderQuad, homography: homography, applyHomography: applyHomography,
    quadSize: quadSize, warp: warp, enhance: enhance,
    fitInto: fitInto, nupLayout: nupLayout, photoGrid: photoGrid, idCardLayout: idCardLayout,
    billTotals: billTotals, upiUri: upiUri,
    cleanSignature: cleanSignature, inkBounds: inkBounds,
  };
});
