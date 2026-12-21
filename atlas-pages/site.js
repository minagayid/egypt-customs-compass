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

  /* ---- a newer build than the one this page was made from -------------------
     Every page's script URL carries the build token, so a page knows its own
     build. /version.json carries the build the site is serving now. When they
     differ the reader is on a stale page: reload quietly if they have not
     started anything, otherwise offer the reload and leave the page alone.
     A design in progress is never thrown away for a new build. */
  var UPDATE_TEXT = {
    en: ['A newer build of this page is available.', 'Reload'],
    ar: ['فيه نسخة أحدث من الصفحة دي.', 'حدّث'],
    es: ['Hay una versión más reciente de esta página.', 'Recargar'],
    de: ['Eine neuere Fassung dieser Seite ist verfügbar.', 'Neu laden'],
    fr: ['Une version plus récente de cette page est disponible.', 'Recharger'],
    ru: ['Доступна более новая версия этой страницы.', 'Обновить'],
    hi: ['इस पेज का नया संस्करण उपलब्ध है।', 'फिर से खोलें'],
    'zh-hans': ['此页面有更新的版本。', '重新加载']
  };
  function decide(mine, theirs, busy) {
    if (!mine || !theirs || mine === theirs) return 'none';
    return busy ? 'prompt' : 'reload';
  }
  function isBusy() {
    if (root.getAttribute('data-atlas-busy') === '1') return true;
    var fields = document.querySelectorAll('input, textarea, select');
    for (var i = 0; i < fields.length; i++) {
      var f = fields[i];
      if ((f.type === 'file' || f.type === 'checkbox' || f.type === 'radio') && f.checked) return true;
      if (f.type !== 'file' && f.type !== 'checkbox' && f.type !== 'radio' && f.value) return true;
    }
    return false;
  }
  function offer(text, label) {
    if (document.getElementById('atlas-update')) return;
    var bar = document.createElement('div');
    bar.id = 'atlas-update';
    bar.setAttribute('role', 'status');
    bar.style.cssText = 'position:fixed;inset-inline:0;bottom:0;z-index:99;display:flex;gap:12px;align-items:center;justify-content:center;padding:10px 14px;background:#17352a;color:#fff;font:14px/1.4 system-ui,sans-serif';
    var span = document.createElement('span');
    span.textContent = text;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = label;
    btn.style.cssText = 'border:0;border-radius:999px;padding:6px 14px;font:inherit;font-weight:650;cursor:pointer;background:#fff;color:#17352a';
    btn.addEventListener('click', function () { location.reload(); });
    bar.appendChild(span);
    bar.appendChild(btn);
    document.body.appendChild(bar);
  }
  function updateCheck() {
    var script = document.currentScript;
    var src = script && script.src || '';
    var mine = (src.match(/[?&]v=([0-9a-f]{6,})/) || [])[1];
    if (!mine || !window.fetch) return;
    window.AtlasBuildUpdate = { decide: decide, mine: mine };
    fetch('/version.json', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        var theirs = data && data.build;
        var action = decide(mine, theirs, isBusy());
        window.AtlasBuildUpdate.action = action;
        if (action === 'reload') {
          var key = 'atlas.reloaded.' + theirs;
          try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, '1'); } catch (e) { return; }
          location.reload();
        } else if (action === 'prompt') {
          var lang = (root.getAttribute('lang') || 'en').toLowerCase();
          var words = UPDATE_TEXT[lang] || UPDATE_TEXT.en;
          offer(words[0], words[1]);
        }
      })
      .catch(function () { /* offline or blocked: the page stays as it is */ });
  }
  updateCheck();
})();
