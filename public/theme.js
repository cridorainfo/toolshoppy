// Light/dark theme, same behaviour and storage key as toolshoppy.com. Loaded in <head> so
// the page never flashes the wrong colours.
(function () {
  'use strict';
  var root = document.documentElement;
  function read() {
    try { return localStorage.getItem('ts-theme') === 'dark' ? 'dark' : 'light'; } catch (_) { return 'light'; }
  }
  root.setAttribute('data-theme', read());
  document.addEventListener('click', function (ev) {
    if (!ev.target.closest || !ev.target.closest('.theme-toggle')) return;
    var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try { localStorage.setItem('ts-theme', next); } catch (_) { /* private window */ }
  });
})();
