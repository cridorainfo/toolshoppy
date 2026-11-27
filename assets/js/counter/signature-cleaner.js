(function () {
  'use strict';
  var $ = CT.$, UI = TSCounterUI, C = TSCounter;
  var editor = null, result = null, timer = null;

  function process() {
    if (!editor) return;
    try {
      var area = UI.extract(editor.source(), editor.quad(), C.quadSize(editor.quad(), 1400));
      var g = area.getContext('2d'), img = g.getImageData(0, 0, area.width, area.height);
      C.cleanSignature(img.data, { strength: +$('sgStrength').value, ink: $('sgInk').value, background: $('sgBg').value });
      g.clearRect(0, 0, area.width, area.height);
      g.putImageData(img, 0, 0);
      var b = C.inkBounds(img.data, area.width, area.height);
      if (!b) { result = null; return CT.say('sgMsg', 'No ink found. Move the slider right or select the signature again.', true); }
      var pad = Math.round(Math.max(b.w, b.h) * 0.05) + 2;
      var width = Math.min(2000, Math.max(50, parseInt($('sgWidth').value, 10) || 600));
      var k = width / (b.w + pad * 2);
      result = UI.canvas(width, Math.max(1, Math.round((b.h + pad * 2) * k)));
      var o = result.getContext('2d');
      if ($('sgBg').value === 'white') { o.fillStyle = '#fff'; o.fillRect(0, 0, result.width, result.height); }
      o.imageSmoothingQuality = 'high';
      o.drawImage(area, b.x, b.y, b.w, b.h, pad * k, pad * k, b.w * k, b.h * k);
      var view = $('sgOut');
      view.width = result.width; view.height = result.height;
      view.getContext('2d').drawImage(result, 0, 0);
      CT.say('sgMsg', 'Result: ' + result.width + ' × ' + result.height + ' px');
    } catch (e) { CT.say('sgMsg', e.message, true); }
  }
  function schedule() { clearTimeout(timer); timer = setTimeout(process, 200); }

  function load(files) {
    var f = files[0];
    if (!CT.isImage(f)) return CT.say('sgMsg', 'Choose a photo file.', true);
    UI.loadPhoto(f, 2000).then(function (c) {
      $('sgEdit').hidden = false;
      if (!editor) {
        editor = UI.cornerEditor($('sgCorners'));
        $('sgCorners').addEventListener('pointerup', schedule, true);
        $('sgCorners').addEventListener('keyup', schedule);
      }
      editor.setSource(c);
      process();
    }).catch(function () { CT.say('sgMsg', CT.unreadable, true); });
  }

  ['sgStrength', 'sgInk', 'sgBg', 'sgWidth'].forEach(function (id) { $(id).addEventListener('input', schedule); });

  function save(type, ext) {
    if (!result) return CT.say('sgMsg', 'There is no cleaned signature yet.', true);
    var out = UI.canvas(result.width, result.height), g = out.getContext('2d');
    if (type === 'image/jpeg') { g.fillStyle = '#fff'; g.fillRect(0, 0, out.width, out.height); }
    g.drawImage(result, 0, 0);
    out.toBlob(function (b) {
      TS.downloadBlob(b, 'signature.' + ext);
      CT.say('sgMsg', 'Downloaded signature.' + ext + ' · ' + out.width + ' × ' + out.height + ' px · ' + TS.formatBytes(b.size));
      CT.track('signature-cleaner', { format: ext });
    }, type, 0.92);
  }
  $('sgPng').addEventListener('click', function () { save('image/png', 'png'); });
  $('sgJpg').addEventListener('click', function () { save('image/jpeg', 'jpg'); });
  TS.setupDropZone($('sgDrop'), $('sgFile'), load, { preview: false });
})();
