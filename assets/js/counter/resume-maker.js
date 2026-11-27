(function () {
  'use strict';
  var $ = CT.$, UI = TSCounterUI, esc = UI.escapeHtml;
  var KEY = 'ts-resume';
  var IDS = ['rsName', 'rsRole', 'rsPhone', 'rsEmail', 'rsPlace', 'rsSummary', 'rsExperience', 'rsEducation', 'rsSkills', 'rsLanguages', 'rsPersonal', 'rsStyle', 'rsDeclare'];

  function v(id) { return $(id).value.trim(); }
  function lines(text) { return text.split('\n').map(function (l) { return l.trim(); }).filter(Boolean); }
  function section(title, body) { return body ? '<section><h2>' + title + '</h2>' + body + '</section>' : ''; }
  function split(line) { return line.split('|').map(function (s) { return s.trim(); }).filter(Boolean); }

  function body() {
    var contact = [v('rsPhone'), v('rsEmail'), v('rsPlace')].filter(Boolean).map(esc).join(' &nbsp;|&nbsp; ');
    var jobs = v('rsExperience').split(/\n\s*\n/).map(function (block) {
      var l = lines(block);
      if (!l.length) return '';
      var head = split(l[0]);
      return '<div class="job"><p><strong>' + esc(head[0] || '') + '</strong>' + (head.length > 1 ? ' · ' + head.slice(1).map(esc).join(' · ') : '') + '</p>'
        + (l.length > 1 ? '<ul>' + l.slice(1).map(function (x) { return '<li>' + esc(x.replace(/^[-•*]\s*/, '')) + '</li>'; }).join('') + '</ul>' : '') + '</div>';
    }).join('');
    var edu = lines(v('rsEducation')).map(function (l) { var p = split(l); return '<p><strong>' + esc(p[0] || '') + '</strong>' + (p.length > 1 ? ' · ' + p.slice(1).map(esc).join(' · ') : '') + '</p>'; }).join('');
    var para = function (t) { return t ? '<p>' + esc(t).replace(/\n/g, '<br>') + '</p>' : ''; };
    return '<header><h1>' + esc(v('rsName') || 'Your name') + '</h1>' + (v('rsRole') ? '<p class="role">' + esc(v('rsRole')) + '</p>' : '') + (contact ? '<p>' + contact + '</p>' : '') + '</header>'
      + section('Profile', para(v('rsSummary')))
      + section('Experience', jobs)
      + section('Education', edu)
      + section('Skills', para(v('rsSkills')))
      + section('Languages', para(v('rsLanguages')))
      + section('Personal details', para(v('rsPersonal')))
      + ($('rsDeclare').value === '1' ? section('Declaration', '<p>I declare that the details above are true to the best of my knowledge.</p><p class="sig">Signature:</p>') : '');
  }

  function css() {
    var style = $('rsStyle').value;
    var accent = style === 'modern' ? '#9f1239' : '#111';
    var size = style === 'compact' ? 11.5 : 13;
    return '@page{size:A4;margin:14mm}body{font-family:' + (style === 'classic' ? 'Georgia,"Times New Roman",serif' : 'system-ui,"Nirmala UI",sans-serif')
      + ';color:#111;font-size:' + size + 'px;line-height:1.45;margin:0;overflow-wrap:anywhere}'
      + 'h1{margin:0;font-size:2em;color:' + accent + '}header{border-bottom:2px solid ' + accent + ';padding-bottom:8px;' + (style === 'classic' ? 'text-align:center' : '') + '}'
      + '.role{font-size:1.15em;margin:2px 0}p{margin:3px 0}h2{font-size:1.05em;text-transform:uppercase;letter-spacing:.06em;color:' + accent + ';border-bottom:1px solid #bbb;margin:14px 0 6px;padding-bottom:2px;break-after:avoid}'
      + '.job{break-inside:avoid;margin-bottom:8px}ul{margin:3px 0;padding-left:18px}.sig{margin-top:28px}';
  }

  function preview() {
    $('rsPreview').srcdoc = '<!DOCTYPE html><html><head><meta charset="utf-8"><style>' + css() + '@media screen{body{padding:24px}}</style></head><body>' + body() + '</body></html>';
  }

  function save() {
    try {
      var data = {};
      IDS.forEach(function (id) { data[id] = $(id).value; });
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch (e) { /* private mode */ }
  }

  try {
    var saved = JSON.parse(localStorage.getItem(KEY) || '{}');
    IDS.forEach(function (id) { if (saved[id] !== undefined) $(id).value = saved[id]; });
  } catch (e) { /* ignore a damaged entry */ }

  var timer = null;
  $('rsForm').addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(function () { save(); preview(); }, 200); });
  $('rsPrint').addEventListener('click', function () {
    if (!v('rsName')) { CT.say('rsMsg', 'Type your name first.', true); $('rsName').focus(); return; }
    UI.printHtml(v('rsName') + ' - Resume', css(), body());
    CT.say('rsMsg', 'Print window opened. Choose “Save as PDF” to get the file.');
    CT.track('resume-maker', { style: $('rsStyle').value });
  });
  $('rsClear').addEventListener('click', function () {
    if (!window.confirm('Remove all the details typed into this resume from this device?')) return;
    try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
    IDS.forEach(function (id) { var el = $(id); if (el.tagName === 'SELECT') el.selectedIndex = 0; else el.value = ''; });
    preview();
    CT.say('rsMsg', 'Cleared.');
  });
  preview();
})();
