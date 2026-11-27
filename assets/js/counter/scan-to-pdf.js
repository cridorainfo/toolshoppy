(function () {
  'use strict';
  var $ = CT.$, UI = TSCounterUI, C = TSCounter;
  var queue = [], pages = [], editor = null, loading = false;

  function enqueue(files) {
    var images = Array.prototype.slice.call(files).filter(CT.isImage);
    if (!images.length) return CT.say('scanMsg', 'Choose photo files (JPG, PNG or WebP).', true);
    queue = queue.concat(images);
    CT.say('scanMsg', '');
    if ($('scanEdit').hidden && !loading) next();
  }

  function next() {
    var file = queue.shift();
    if (!file) { $('scanEdit').hidden = true; return; }
    loading = true;
    CT.say('scanMsg', 'Opening photo…');
    UI.loadPhoto(file, 2400).then(function (c) {
      loading = false;
      $('scanEdit').hidden = false;
      if (!editor) editor = UI.cornerEditor($('scanCorners'));
      editor.setSource(c);
      $('scanQueue').textContent = queue.length ? queue.length + ' more waiting.' : '';
      CT.say('scanMsg', '');
      $('scanEdit').scrollIntoView({ block: 'nearest' });
    }).catch(function () {
      loading = false;
      CT.say('scanMsg', CT.unreadable, true);
      next();
    });
  }

  function render() {
    var list = $('scanList'), mode = $('scanMode').value;
    list.innerHTML = '';
    pages.forEach(function (page, i) {
      var li = document.createElement('li');
      var small = UI.canvas(Math.max(1, Math.round(page.width * 260 / page.height)), 260);
      small.getContext('2d').drawImage(page, 0, 0, small.width, small.height);
      var thumb = UI.enhanced(small, mode);
      thumb.setAttribute('aria-label', 'Page ' + (i + 1));
      li.appendChild(thumb);
      var bar = document.createElement('div');
      bar.className = 'ct-mini';
      [['←', 'Move page ' + (i + 1) + ' earlier', i === 0, function () { pages.splice(i - 1, 0, pages.splice(i, 1)[0]); }],
        ['→', 'Move page ' + (i + 1) + ' later', i === pages.length - 1, function () { pages.splice(i + 1, 0, pages.splice(i, 1)[0]); }],
        ['⟳', 'Rotate page ' + (i + 1), false, function () { pages[i] = UI.rotate90(pages[i]); }],
        ['✕', 'Remove page ' + (i + 1), false, function () { pages.splice(i, 1); }]].forEach(function (a) {
        var b = document.createElement('button');
        b.type = 'button'; b.textContent = a[0]; b.setAttribute('aria-label', a[1]); b.disabled = a[2];
        b.addEventListener('click', function () { a[3](); render(); });
        bar.appendChild(b);
      });
      li.appendChild(bar);
      list.appendChild(li);
    });
    $('scanPages').hidden = !pages.length;
  }

  $('scanAdd').addEventListener('click', function () {
    var btn = this;
    btn.disabled = true;
    CT.say('scanMsg', 'Straightening…');
    setTimeout(function () {
      try {
        pages.push(UI.extract(editor.source(), editor.quad()));
        render();
        CT.say('scanMsg', 'Page ' + pages.length + ' added.');
        next();
      } catch (e) { CT.say('scanMsg', e.message, true); }
      btn.disabled = false;
    }, 30);
  });
  $('scanSkip').addEventListener('click', function () { next(); });
  $('scanFull').addEventListener('click', function () { editor.full(); });
  $('scanRotate').addEventListener('click', function () { editor.setSource(UI.rotate90(editor.source())); });
  $('scanMode').addEventListener('change', render);

  $('scanDownload').addEventListener('click', function () {
    if (!pages.length) return;
    var btn = this, mode = $('scanMode').value, fit = $('scanPaper').value === 'fit';
    btn.disabled = true;
    CT.say('scanMsg', 'Building PDF…');
    PDFLib.PDFDocument.create().then(function (doc) {
      return pages.reduce(function (chain, page) {
        return chain.then(function () {
          return UI.jpegBytes(UI.enhanced(page, mode), mode === 'bw' ? 0.75 : 0.85)
            .then(function (bytes) { return doc.embedJpg(bytes); })
            .then(function (img) {
              var landscape = page.width > page.height;
              var pw = landscape ? C.A4.h : C.A4.w, ph = landscape ? C.A4.w : C.A4.h;
              if (fit) {
                var k = ph / page.height;
                pw = page.width * k;
                doc.addPage([pw, ph]).drawImage(img, { x: 0, y: 0, width: pw, height: ph });
              } else {
                var box = C.fitInto(page.width, page.height, { x: 18, y: 18, w: pw - 36, h: ph - 36 });
                doc.addPage([pw, ph]).drawImage(img, { x: box.x, y: ph - box.y - box.h, width: box.w, height: box.h });
              }
            });
        });
      }, Promise.resolve()).then(function () { return UI.savePdf(doc, 'scan.pdf'); });
    }).then(function (size) {
      CT.say('scanMsg', 'Downloaded scan.pdf · ' + pages.length + ' page(s) · ' + TS.formatBytes(size));
      CT.track('scan-to-pdf', { pages: pages.length });
    }).catch(function (e) { CT.say('scanMsg', 'Could not build the PDF: ' + e.message, true); })
      .then(function () { btn.disabled = false; });
  });

  TS.setupDropZone($('scanDrop'), $('scanFile'), enqueue, { preview: false });
  [$('scanFile'), $('scanCamera')].forEach(function (inp) {
    // Allow the same file to be chosen again after it was skipped or removed.
    inp.addEventListener('click', function () { inp.value = ''; });
  });
  $('scanCamera').addEventListener('change', function () { if (this.files.length) enqueue(this.files); });
})();
