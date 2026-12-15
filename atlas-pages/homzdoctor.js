'use strict';
(function () {
  var t = window.atlasI18n();
  var age = document.getElementById('hd-age'), main = document.getElementById('hd-main');
  var dur = document.getElementById('hd-dur'), notes = document.getElementById('hd-notes');
  var have = document.getElementById('hd-have'), build = document.getElementById('hd-build');
  var reset = document.getElementById('hd-reset'), status = document.getElementById('hd-status');
  var out = document.getElementById('hd-out'), text = document.getElementById('hd-text'), copy = document.getElementById('hd-copy');
  if (!age || !build) return;
  var chosen = '';

  Array.prototype.forEach.call(age.querySelectorAll('button'), function (b) {
    b.addEventListener('click', function () {
      chosen = chosen === b.getAttribute('data-v') ? '' : b.getAttribute('data-v');
      Array.prototype.forEach.call(age.querySelectorAll('button'), function (x) {
        x.setAttribute('aria-pressed', String(x.getAttribute('data-v') === chosen));
      });
    });
  });

  function setStatus(m, s) { status.textContent = m || ''; status.setAttribute('data-state', s || ''); }

  build.addEventListener('click', function () {
    var concern = (main.value || '').trim();
    if (!chosen || !concern) { setStatus(t.need, 'error'); return; }
    var durText = dur.options[dur.selectedIndex] ? dur.options[dur.selectedIndex].textContent : '';
    var haveList = Array.prototype.filter.call(have.querySelectorAll('input'), function (i) { return i.checked; })
      .map(function (i) { return i.parentNode.textContent.trim(); });
    var allItems = Array.prototype.map.call(have.querySelectorAll('input'), function (i) { return i.parentNode.textContent.trim(); });
    var missing = allItems.filter(function (x) { return haveList.indexOf(x) === -1; });
    var lines = [];
    lines.push(t.sample);
    lines.push('');
    lines.push(t.h_age + ': ' + chosen);
    lines.push(t.h_concern + ': ' + concern);
    lines.push(t.h_dur + ': ' + (dur.value ? durText : t.none));
    lines.push(t.h_notes + ': ' + ((notes.value || '').trim() || t.none));
    lines.push(t.h_have + ': ' + (haveList.length ? haveList.join(', ') : t.none));
    lines.push(t.h_missing + ': ' + (missing.length ? missing.join(', ') : t.none));
    text.textContent = lines.join('\n');
    out.hidden = false;
    setStatus(t.built, 'ok');
    out.scrollIntoView({ block: 'nearest' });
  });

  reset.addEventListener('click', function () {
    chosen = ''; main.value = ''; dur.value = ''; notes.value = '';
    Array.prototype.forEach.call(age.querySelectorAll('button'), function (x) { x.setAttribute('aria-pressed', 'false'); });
    Array.prototype.forEach.call(have.querySelectorAll('input'), function (x) { x.checked = false; });
    out.hidden = true; setStatus(t.reset);
  });

  copy.addEventListener('click', function () {
    window.atlasCopy(text.textContent, function () { setStatus(t.copy, 'ok'); }, function () { setStatus(t.copyfail, 'error'); });
  });
})();
