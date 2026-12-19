'use strict';
(function () {
  var KEY = 'atlas.theme';
  var root = document.documentElement;
  function stored() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  var saved = stored();
  if (saved === 'light' || saved === 'dark') root.setAttribute('data-theme', saved);
  var btn = document.getElementById('theme-toggle');
  if (btn) {
    var sun = btn.querySelector('svg:first-of-type'), moon = btn.querySelector('svg:last-of-type');
    function paint() {
      var dark = root.getAttribute('data-theme') === 'dark' ||
        (!root.getAttribute('data-theme') && matchMedia('(prefers-color-scheme: dark)').matches);
      btn.setAttribute('aria-pressed', dark ? 'true' : 'false');
      /* Pages carry either two icons (sun and moon) or a single one. With one
         svg the two lookups are the same element, so painting it twice hid it. */
      if (sun && moon && sun !== moon) { sun.style.display = dark ? 'none' : 'block'; moon.style.display = dark ? 'block' : 'none'; }
    }
    paint();
    btn.addEventListener('click', function () {
      var dark = root.getAttribute('data-theme') === 'dark' ||
        (!root.getAttribute('data-theme') && matchMedia('(prefers-color-scheme: dark)').matches);
      var next = dark ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      try { localStorage.setItem(KEY, next); } catch (e) {}
      paint();
    });
  }
  /* The tab strip scrolls sideways on a phone; centre the tab you are on so the
     neighbours stay visible in both directions (and in both scripts). */
  var cur = document.querySelector('.navbar a[aria-current="page"]');
  if (cur && cur.parentNode && cur.parentNode.parentNode && cur.parentNode.parentNode.scrollWidth > cur.parentNode.parentNode.clientWidth) {
    try { cur.scrollIntoView({ inline: 'center', block: 'nearest' }); } catch (e) {}
  }
  /* The language control is a details element, so it already opens with Enter
     or Space and never traps focus. This only adds the two closures a menu
     needs: Escape (returning focus to the control) and a click outside, plus
     closing when Tab carries focus out of it. */
  var langs = document.querySelector('details.langs');
  if (langs) {
    var langsBtn = langs.querySelector('summary');
    var closeLangs = function (refocus) {
      if (!langs.open) return;
      langs.open = false;
      if (refocus && langsBtn) langsBtn.focus();
    };
    document.addEventListener('click', function (e) {
      if (langs.open && !langs.contains(e.target)) closeLangs(false);
    });
    langs.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' || e.key === 'Esc') { e.preventDefault(); closeLangs(true); }
    });
    langs.addEventListener('focusout', function (e) {
      if (langs.open && e.relatedTarget && !langs.contains(e.relatedTarget)) closeLangs(false);
    });
  }
  window.atlasI18n = function () {
    var el = document.getElementById('i18n');
    try { return el ? JSON.parse(el.textContent) : {}; } catch (e) { return {}; }
  };
  window.atlasFmt = function (tpl, vars) {
    return String(tpl || '').replace(/\{(\w+)\}/g, function (m, k) { return vars && k in vars ? vars[k] : m; });
  };
  window.atlasCopy = function (text, done, fail) {
    function fallback() {
      try {
        var ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.top = '-1000px';
        document.body.appendChild(ta); ta.select();
        var ok = document.execCommand('copy'); document.body.removeChild(ta);
        ok ? done() : fail();
      } catch (e) { fail(); }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, fallback);
    } else fallback();
  };
})();
