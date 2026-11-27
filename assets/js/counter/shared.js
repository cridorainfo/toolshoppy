// Tiny helpers used by every counter tool page.
(function (global) {
  'use strict';
  global.CT = {
    $: function (id) { return document.getElementById(id); },
    say: function (id, text, isError) {
      var el = document.getElementById(id);
      if (!el) return;
      el.textContent = text || '';
      el.classList.toggle('is-error', !!isError);
    },
    track: function (tool, extra) {
      try { if (global.TSAnalytics) global.TSAnalytics.track('tool_use', Object.assign({ tool: tool }, extra || {})); } catch (e) { /* analytics is optional */ }
    },
    isImage: function (f) { return !!f && (/^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i.test(f.name)); },
    unreadable: 'This photo could not be read. Try a JPG or PNG file.',
  };
})(window);
