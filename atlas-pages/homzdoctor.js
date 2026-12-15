'use strict';
(function () {
  var t = window.atlasI18n();
  var age = document.getElementById('hd-age'), main = document.getElementById('hd-main');
  var dur = document.getElementById('hd-dur'), notes = document.getElementById('hd-notes');
  var have = document.getElementById('hd-have'), build = document.getElementById('hd-build');
  var reset = document.getElementById('hd-reset'), status = document.getElementById('hd-status');
  var out = document.getElementById('hd-out'), text = document.getElementById('hd-text'), copy = document.getElementById('hd-copy');
  var download = document.getElementById('hd-download');
  if (!age || !build) return;
  var chosen = '';
  var DRAFT = 'atlas.homzdoctor.draft.v1';

  Array.prototype.forEach.call(age.querySelectorAll('button'), function (b) {
    b.addEventListener('click', function () {
      chosen = chosen === b.getAttribute('data-v') ? '' : b.getAttribute('data-v');
      Array.prototype.forEach.call(age.querySelectorAll('button'), function (x) {
        x.setAttribute('aria-pressed', String(x.getAttribute('data-v') === chosen));
      });
      saveDraft();
    });
  });
  function setStatus(m, s) { status.textContent = m || ''; status.setAttribute('data-state', s || ''); }

  function saveDraft() {
    var draft = { age: chosen, main: main.value, dur: dur.value, notes: notes.value,
      have: Array.prototype.filter.call(have.querySelectorAll('input'), function (i) { return i.checked; })
        .map(function (i) { return i.value; }) };
    try { localStorage.setItem(DRAFT, JSON.stringify(draft)); } catch (e) {}
  }
  function loadDraft() {
    var draft = null;
    try { draft = JSON.parse(localStorage.getItem(DRAFT) || 'null'); } catch (e) {}
    if (!draft) return;
    chosen = draft.age || '';
    main.value = draft.main || ''; dur.value = draft.dur || ''; notes.value = draft.notes || '';
    Array.prototype.forEach.call(age.querySelectorAll('button'), function (x) {
      x.setAttribute('aria-pressed', String(x.getAttribute('data-v') === chosen));
    });
    Array.prototype.forEach.call(have.querySelectorAll('input'), function (i) {
      i.checked = (draft.have || []).indexOf(i.value) !== -1;
    });
    if (chosen || main.value || notes.value) setStatus(t.restored);
  }

  function summary() {
    var durText = dur.options[dur.selectedIndex] ? dur.options[dur.selectedIndex].textContent : '';
    var allItems = Array.prototype.map.call(have.querySelectorAll('input'), function (i) { return i.parentNode.textContent.trim(); });
    var haveList = Array.prototype.filter.call(have.querySelectorAll('input'), function (i) { return i.checked; })
      .map(function (i) { return i.parentNode.textContent.trim(); });
    var missing = allItems.filter(function (x) { return haveList.indexOf(x) === -1; });
    var lines = [];
    lines.push(t.sample);
    lines.push('');
    lines.push(t.h_age + ': ' + chosen);
    lines.push(t.h_concern + ': ' + ((main.value || '').trim() || t.none));
    lines.push(t.h_dur + ': ' + (dur.value ? durText : t.none));
    lines.push(t.h_notes + ': ' + ((notes.value || '').trim() || t.none));
    lines.push(t.h_have + ': ' + (haveList.length ? haveList.join(', ') : t.none));
    lines.push(t.h_missing + ': ' + (missing.length ? missing.join(', ') : t.none));
    if (missing.length) {
      lines.push('');
      lines.push(t.questions + ':');
      missing.forEach(function (m, i) { lines.push('  ' + (i + 1) + '. ' + m); });
    }
    return lines.join('\n');
  }

  build.addEventListener('click', function () {
    if (!chosen || !(main.value || '').trim()) { setStatus(t.need, 'error'); return; }
    text.textContent = summary();
    out.hidden = false;
    setStatus(t.built, 'ok');
    out.scrollIntoView({ block: 'nearest' });
  });

  reset.addEventListener('click', function () {
    chosen = ''; main.value = ''; dur.value = ''; notes.value = '';
    Array.prototype.forEach.call(age.querySelectorAll('button'), function (x) { x.setAttribute('aria-pressed', 'false'); });
    Array.prototype.forEach.call(have.querySelectorAll('input'), function (x) { x.checked = false; });
    out.hidden = true;
    try { localStorage.removeItem(DRAFT); } catch (e) {}
    setStatus(t.reset);
  });

  copy.addEventListener('click', function () {
    window.atlasCopy(text.textContent, function () { setStatus(t.copy, 'ok'); }, function () { setStatus(t.copyfail, 'error'); });
  });
  if (download) download.addEventListener('click', function () {
    var blob = new Blob([text.textContent], { type: 'text/plain;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = t.downloadname || 'case-summary.txt';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    setStatus(t.download, 'ok');
  });

  [main, notes].forEach(function (el) { el.addEventListener('input', saveDraft); });
  dur.addEventListener('change', saveDraft);
  have.addEventListener('change', saveDraft);
  loadDraft();
})();
