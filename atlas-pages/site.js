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
    if (typeof matchMedia === 'function') {
      var scheme = matchMedia('(prefers-color-scheme: dark)');
      if (typeof scheme.addEventListener === 'function') scheme.addEventListener('change', paint);
      else if (typeof scheme.addListener === 'function') scheme.addListener(paint);
    }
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
      var ta = null, previous = document.activeElement, ok = false;
      try {
        ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.top = '-1000px';
        document.body.appendChild(ta); ta.select();
        ok = document.execCommand('copy');
      } catch (e) {}
      finally {
        if (ta && ta.parentNode) ta.parentNode.removeChild(ta);
        if (previous && previous !== document.activeElement && previous.isConnected !== false && typeof previous.focus === 'function') {
          try { previous.focus({ preventScroll: true }); } catch (e) { try { previous.focus(); } catch (ignored) {} }
        }
      }
      ok ? done() : fail();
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
    en: ['New version available. Reloading may discard unsaved work and file selections.', 'Reload'],
    ar: ['فيه نسخة أحدث. التحديث ممكن يضيّع التعديلات اللي لسه ما اتحفظتش ويلغي اختيار الملفات.', 'حدّث'],
    es: ['Hay una versión nueva. Al recargar, se pueden perder los cambios sin guardar y la selección de archivos.', 'Recargar'],
    de: ['Eine neue Version ist verfügbar. Beim Neuladen können ungespeicherte Änderungen und die Dateiauswahl verloren gehen.', 'Neu laden'],
    fr: ['Une nouvelle version est disponible. Le rechargement peut faire perdre les modifications non enregistrées et la sélection de fichiers.', 'Recharger'],
    ru: ['Доступна новая версия. При перезагрузке могут быть потеряны несохранённые изменения и выбор файлов.', 'Обновить'],
    hi: ['नया संस्करण उपलब्ध है। फिर से लोड करने पर बिना सहेजे बदलाव खो सकते हैं और फ़ाइलें दोबारा चुननी पड़ सकती हैं।', 'फिर से खोलें'],
    'zh-hans': ['有新版本可用。重新加载可能会丢失未保存的更改和文件选择。', '重新加载']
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
      if (f.type === 'file' && f.files && f.files.length > 0) return true;
      if ((f.type === 'checkbox' || f.type === 'radio') && f.checked) return true;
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


/* ---------------------------------------------------------------- your desk
 *
 * A signed-in person is one kind of user on this site, and that role has its own work. The desk
 * is that work: two or three things this role acts on, linked where it acts on them, and one line
 * saying what the role does not do. The server decides it - this script asks /api/auth/desk and
 * renders the answer, so a signed-out visitor, an account that has not chosen a side, and a site
 * with one kind of user all get nothing, and the page holds no role of its own to hide.
 *
 * English and Arabic only, like the intake and clinician screens. On the other six languages the
 * page is unchanged and this does nothing, which is deliberate: sixteen role names machine-written
 * into eight languages would read as coverage and be worse than English.
 */
(function () {
  /* Nothing here may run on a page that has no location or no fetch (the update check's own
   * sandbox is one): a chrome script that throws takes the rest of the page's scripts with it. */
  if (typeof fetch !== 'function' || !window.location || typeof window.location.pathname !== 'string') return;
  var SITES = ['innovator', 'genopedia', 'customs', 'procad', 'homzdoctor', 'dentaloop'];
  var LANGS = ['en', 'ar'];
  var WORDS = {
    en: { desk: 'Your desk', change: 'Change what you are here as', tab: 'open' },
    ar: { desk: 'مكتبك', change: 'غيّر نوع حسابك', tab: 'افتح' },
  };
  var lang = (document.documentElement.lang || 'en').toLowerCase();
  var code = lang.split('-')[0];
  if (LANGS.indexOf(code) === -1) return;
  var parts = window.location.pathname.split('/').filter(Boolean);
  if (parts.length && ['ar', 'es', 'de', 'fr', 'ru', 'hi', 'zh-hans'].indexOf(parts[0]) !== -1) parts = parts.slice(1);
  var tenant = parts[0] || '';
  if (SITES.indexOf(tenant) === -1) return;
  /* The desk belongs on a site's own pages, not on its account screen: the account page already
   * says what this account is and is where it is changed. */
  if (parts.indexOf('account') !== -1) return;
  var main = document.getElementById('main');
  if (!main) return;
  var words = WORDS[code] || WORDS.en;

  /* A job may name a tab to open (Innovator's three panes). The link carries the tab's id in the
   * hash; after the jump the tab is clicked, so "talk it through" lands on the chat pane rather
   * than on the tab strip that offers it. */
  function openTab() {
    var hash = window.location.hash;
    if (!hash || hash.length < 2) return;
    var el = document.getElementById(hash.slice(1));
    if (el && el.getAttribute('role') === 'tab' && el.click) el.click();
  }

  function line(text, cls) {
    var p = document.createElement('p');
    p.className = cls;
    p.textContent = text;
    return p;
  }

  function render(desk) {
    var box = document.createElement('section');
    box.className = 'desk';
    box.setAttribute('aria-labelledby', 'desk-title');
    box.setAttribute('data-role', desk.role || '');
    var eyebrow = document.createElement('p');
    eyebrow.className = 'desk-eyebrow';
    eyebrow.textContent = words.desk;
    var title = document.createElement('h2');
    title.id = 'desk-title';
    title.className = 'desk-title';
    title.textContent = desk.title || '';
    box.appendChild(eyebrow);
    box.appendChild(title);
    if (desk.line) box.appendChild(line(desk.line, 'desk-line'));
    if (desk.jobs && desk.jobs.length) {
      var list = document.createElement('ul');
      list.className = 'desk-jobs';
      desk.jobs.forEach(function (job) {
        var item = document.createElement('li');
        var a = document.createElement('a');
        a.className = 'desk-job';
        a.href = job.href;
        a.textContent = job.label;
        item.appendChild(a);
        list.appendChild(item);
      });
      box.appendChild(list);
    }
    if (desk.pending) box.appendChild(line(desk.pending, 'desk-pending'));
    if (desk.not_yours) box.appendChild(line(desk.not_yours, 'desk-fine'));
    var change = document.createElement('a');
    change.className = 'desk-change';
    change.href = '/' + tenant + '/account/';
    change.textContent = words.change;
    box.appendChild(change);
    var welcome = main.querySelector('.acc-welcome');
    if (welcome && welcome.parentNode === main) welcome.parentNode.insertBefore(box, welcome.nextSibling);
    else main.insertBefore(box, main.firstChild);
  }

  fetch('/api/auth/desk?tenant=' + encodeURIComponent(tenant) + '&lang=' + encodeURIComponent(code), {
    credentials: 'same-origin', cache: 'no-store',
  }).then(function (r) { return r.ok ? r.json() : null; })
    .then(function (data) {
      if (!data || data.signed_in !== true || !data.desk) return;
      render(data.desk);
      openTab();
    })
    .catch(function () { /* signed out, offline, or no desk: the page stays as it is */ });
})();

/* Close the visible project menu on Escape or when the visitor leaves it.
   Native details/summary still handles its own toggle, keyboard activation and expanded state. */
(function () {
  function openNav() {
    var open = document.querySelector('.nav-disclosure[open]');
    return open && open.getClientRects().length ? open : null;
  }
  function closeNav(open, refocus, preserveScroll) {
    open.removeAttribute('open');
    if (refocus) {
      var s = open.querySelector('summary');
      if (s && preserveScroll) { try { s.focus({ preventScroll: true }); } catch (e) { s.focus(); } }
      else if (s) s.focus();
    }
  }
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    var open = openNav();
    if (!open || !open.contains(document.activeElement)) return;
    closeNav(open, true);
    e.preventDefault();
  });
  document.addEventListener('focusin', function (e) {
    var open = openNav();
    if (open && !open.contains(e.target)) closeNav(open, false);
  });
  document.addEventListener('click', function (e) {
    var open = openNav();
    if (open && !open.contains(e.target)) closeNav(open, open.contains(document.activeElement), true);
  });
})();
