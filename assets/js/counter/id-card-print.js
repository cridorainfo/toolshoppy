(function () {
  'use strict';
  var $ = CT.$, UI = TSCounterUI, C = TSCounter;
  var CARD = { w: 1011, h: 638 }; // 85.6 x 54 mm at 300 DPI
  var sides = { Front: null, Back: null }, editing = 'Front', editor = null;

  function show(side) {
    var view = $('id' + side + 'View'), card = sides[side];
    view.hidden = !card;
    if (card) {
      view.width = card.width; view.height = card.height;
      view.getContext('2d').drawImage(card, 0, 0);
    }
    $('idDownload').disabled = !(sides.Front || sides.Back);
  }

  function open(side, file) {
    if (!CT.isImage(file)) return CT.say('idMsg', 'Choose a photo file.', true);
    CT.say('idMsg', 'Opening photo…');
    UI.loadPhoto(file, 2400).then(function (c) {
      editing = side;
      $('idEdit').hidden = false;
      $('idSide').textContent = side.toLowerCase();
      if (!editor) editor = UI.cornerEditor($('idCorners'));
      editor.setSource(c);
      CT.say('idMsg', '');
      $('idEdit').scrollIntoView({ block: 'nearest' });
    }).catch(function () { CT.say('idMsg', CT.unreadable, true); });
  }

  ['Front', 'Back'].forEach(function (side) {
    var inp = $('id' + side + 'File');
    inp.addEventListener('click', function () { inp.value = ''; });
    inp.addEventListener('change', function () { if (inp.files[0]) open(side, inp.files[0]); });
  });
  $('idRotate').addEventListener('click', function () { editor.setSource(UI.rotate90(editor.source())); });
  $('idFull').addEventListener('click', function () { editor.full(); });
  $('idUse').addEventListener('click', function () {
    try {
      var quad = editor.quad();
      var s = C.quadSize(quad, 2000);
      // A card photographed sideways is turned so that it prints in landscape.
      var tall = s.h > s.w;
      var card = UI.extract(editor.source(), quad, tall ? { w: CARD.h, h: CARD.w } : CARD);
      sides[editing] = tall ? UI.rotate90(card) : card;
      $('idEdit').hidden = true;
      show(editing);
      CT.say('idMsg', editing + ' side ready.');
    } catch (e) { CT.say('idMsg', e.message, true); }
  });

  $('idDownload').addEventListener('click', function () {
    var btn = this, gray = $('idMode').value === 'gray', border = $('idBorder').value === '1';
    var layout = C.idCardLayout();
    btn.disabled = true;
    PDFLib.PDFDocument.create().then(function (doc) {
      var page = doc.addPage([layout.pageW, layout.pageH]);
      return ['Front', 'Back'].reduce(function (chain, side) {
        return chain.then(function () {
          if (!sides[side]) return null;
          var box = layout[side.toLowerCase()];
          return UI.jpegBytes(gray ? UI.enhanced(sides[side], 'gray') : sides[side], 0.92)
            .then(function (b) { return doc.embedJpg(b); })
            .then(function (img) {
              var y = layout.pageH - box.y - box.h;
              page.drawImage(img, { x: box.x, y: y, width: box.w, height: box.h });
              if (border) page.drawRectangle({ x: box.x, y: y, width: box.w, height: box.h, borderWidth: 0.5, borderColor: PDFLib.rgb(0.55, 0.55, 0.55) });
            });
        });
      }, Promise.resolve()).then(function () { return UI.savePdf(doc, 'id-card-a4.pdf'); });
    }).then(function () {
      CT.say('idMsg', 'Downloaded id-card-a4.pdf. Print it at 100% (actual size).');
      CT.track('id-card-print');
    }).catch(function (e) { CT.say('idMsg', 'Could not build the PDF: ' + e.message, true); })
      .then(function () { btn.disabled = false; });
  });
})();
