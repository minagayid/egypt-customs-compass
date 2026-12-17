'use strict';
/* HomzDoctor: a structured intake that a clinician can read in ten seconds.
   It is a sample form. It does not diagnose, triage or advise, and nothing
   leaves the device. */
(function () {
  var t = window.atlasI18n() || {}, fmt = window.atlasFmt;
  function L(k, d) { return (t[k] == null || t[k] === '') ? d : t[k]; }
  var main = document.getElementById('hd-main');
  if (!main) return;
  var dur = document.getElementById('hd-dur'), sev = document.getElementById('hd-sev'), sevVal = document.getElementById('hd-sev-val');
  var worse = document.getElementById('hd-worse'), better = document.getElementById('hd-better');
  var meds = document.getElementById('hd-meds'), allergy = document.getElementById('hd-allergy'), history = document.getElementById('hd-history');
  var age = document.getElementById('hd-age'), sex = document.getElementById('hd-sex'), onset = document.getElementById('hd-onset'), sym = document.getElementById('hd-sym');
  var have = document.getElementById('hd-have');
  var buildBtn = document.getElementById('hd-build'), resetBtn = document.getElementById('hd-reset');
  var statusEl = document.getElementById('hd-status'), out = document.getElementById('hd-out'), textEl = document.getElementById('hd-text');
  var copyBtn = document.getElementById('hd-copy'), dlBtn = document.getElementById('hd-download'), printBtn = document.getElementById('hd-print');
  var saveBtn = document.getElementById('hd-save'), casesBox = document.getElementById('hd-cases'), casesList = document.getElementById('hd-cases-list');
  var STORE = 'atlas.homzdoctor.draft.v2', CASES = 'atlas.homzdoctor.cases.v1';
  var timer = null;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function say(m, s) { statusEl.textContent = m || ''; statusEl.setAttribute('data-state', s || ''); }
  function now() {
    var d = new Date(), p = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function pressed(group) {
    if (!group) return '';
    var b = group.querySelector('button[aria-pressed="true"]');
    return b ? b.getAttribute('data-v') : '';
  }
  function pressedAll(group) {
    if (!group) return [];
    return Array.prototype.map.call(group.querySelectorAll('button[aria-pressed="true"]'), function (b) { return b.getAttribute('data-v'); });
  }
  function labelOf(group, v) {
    if (!group || !v) return '';
    var b = group.querySelector('button[data-v="' + v + '"]');
    return b ? b.textContent.trim() : v;
  }
  function checkedHave() {
    if (!have) return [];
    return Array.prototype.map.call(have.querySelectorAll('input:checked'), function (i) {
      var lab = i.parentNode.querySelector('span');
      return lab ? lab.textContent.trim() : i.value;
    });
  }
  function missingHave() {
    if (!have) return [];
    return Array.prototype.map.call(have.querySelectorAll('input:not(:checked)'), function (i) {
      var lab = i.parentNode.querySelector('span');
      return lab ? lab.textContent.trim() : i.value;
    });
  }

  function draft() {
    return {
      age: pressed(age), sex: pressed(sex), onset: pressed(onset), symptoms: pressedAll(sym),
      main: main.value, dur: dur ? dur.value : '', sev: sev ? Number(sev.value) : 0,
      worse: worse.value, better: better.value, meds: meds.value, allergy: allergy.value, history: history.value,
      have: Array.prototype.map.call(have ? have.querySelectorAll('input') : [], function (i) { return i.checked ? i.value : ''; }).filter(Boolean)
    };
  }
  function paintHint() {
    var hint = document.getElementById('hd-hint');
    if (!hint) return;
    var d = draft();
    var need = [];
    if (!d.age) need.push(L('h_age', 'Age band'));
    if (!d.main.trim()) need.push(L('h_concern', 'Main concern'));
    if (!d.dur) need.push(L('h_dur', 'Duration'));
    if (!d.sev) need.push(L('h_sev', 'Severity'));
    var sep = (document.documentElement.lang === 'ar') ? '، ' : ', ';
    if (need.length) { hint.textContent = fmt(L('hint_missing', 'Still needed for a summary: {v}'), { v: need.join(sep) }); hint.setAttribute('data-state', ''); }
    else { hint.textContent = L('hint_ready', 'Everything a summary needs is filled in.'); hint.setAttribute('data-state', 'ok'); }
  }
  function persist() {
    paintHint();
    clearTimeout(timer);
    timer = setTimeout(function () { try { localStorage.setItem(STORE, JSON.stringify(draft())); } catch (e) {} }, 400);
  }
  function readCases() {
    try { var v = JSON.parse(localStorage.getItem(CASES) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; }
  }
  function writeCases(v) { try { localStorage.setItem(CASES, JSON.stringify(v)); } catch (e) {} }
  function applyDraft(d) {
    if (!d) return false;
    [[age, d.age], [sex, d.sex], [onset, d.onset]].forEach(function (pair) {
      if (!pair[0] || !pair[1]) return;
      var b = pair[0].querySelector('button[data-v="' + pair[1] + '"]');
      if (b) b.setAttribute('aria-pressed', 'true');
    });
    if (sym && d.symptoms) d.symptoms.forEach(function (v) {
      var b = sym.querySelector('button[data-v="' + v + '"]');
      if (b) b.setAttribute('aria-pressed', 'true');
    });
    main.value = d.main || '';
    if (dur) dur.value = d.dur || '';
    if (sev) { sev.value = d.sev || 0; }
    if (sevVal) sevVal.textContent = (sev && sev.value !== '0') ? sev.value + '/10' : L('sev_none', 'not stated');
    worse.value = d.worse || ''; better.value = d.better || '';
    meds.value = d.meds || ''; allergy.value = d.allergy || ''; history.value = d.history || '';
    if (have) {
      Array.prototype.forEach.call(have.querySelectorAll('input'), function (i) { i.checked = false; });
      (d.have || []).forEach(function (v) {
        var i = have.querySelector('input[value="' + v + '"]');
        if (i) i.checked = true;
      });
    }
    return !!(d.main || d.age);
  }
  function restore() {
    var d;
    try { d = JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e) { d = null; }
    return applyDraft(d);
  }
  function paintCases() {
    if (!casesBox || !casesList) return;
    var list = readCases();
    casesBox.hidden = !list.length;
    casesList.innerHTML = '';
    list.forEach(function (c) {
      var li = document.createElement('li');
      li.innerHTML = '<div class="sline"><span>' + esc(c.label) + '</span><span class="sval">' + esc(c.at) + '</span></div>';
      var open = document.createElement('button');
      open.type = 'button'; open.className = 'btn ghost small'; open.textContent = L('open_case', 'Open');
      open.addEventListener('click', function () {
        applyDraft(c.draft); textEl.textContent = c.summary; out.hidden = false;
        try { localStorage.setItem(STORE, JSON.stringify(c.draft)); } catch (e) {}
        say(L('opened', 'Case opened on this device.'), 'ok');
        main.focus();
      });
      var del = document.createElement('button');
      del.type = 'button'; del.className = 'btn ghost small'; del.textContent = L('remove', 'Remove');
      del.addEventListener('click', function () {
        writeCases(readCases().filter(function (x) { return x.id !== c.id; }));
        paintCases(); say(L('case_removed', 'Case removed.'), '');
      });
      li.appendChild(open); li.appendChild(del);
      casesList.appendChild(li);
    });
  }

  function summary() {
    var d = draft();
    var who = [labelOf(age, d.age), labelOf(sex, d.sex)].filter(Boolean).join(', ');
    var when = labelOf(dur ? dur.parentNode.querySelector('select') : null, '') || '';
    var durLabel = dur && dur.selectedIndex > 0 ? dur.options[dur.selectedIndex].textContent.trim() : L('none', 'not stated');
    var lines = [];
    lines.push(L('sample', 'Sample intake summary. Not a diagnosis and not medical advice.'));
    lines.push('Atlas Workbench · HomzDoctor · ' + now());
    lines.push('');
    lines.push(L('h_reason', 'REASON FOR VISIT'));
    lines.push('  ' + (who ? who + '. ' : '') + (d.main || L('none', 'not stated')) + ' · ' + durLabel + '.');
    lines.push('');
    lines.push(L('h_history', 'HISTORY'));
    lines.push('  ' + L('h_onset', 'Onset') + ': ' + (labelOf(onset, d.onset) || L('none', 'not stated')) +
      '. ' + L('h_sev', 'Severity') + ': ' + (d.sev ? d.sev + '/10' : L('none', 'not stated')) + '.');
    if (d.worse) lines.push('  ' + L('h_worse', 'Worse with') + ': ' + d.worse + '.');
    if (d.better) lines.push('  ' + L('h_better', 'Better with') + ': ' + d.better + '.');
    var syms = (d.symptoms || []).map(function (v) { return labelOf(sym, v); }).filter(Boolean);
    lines.push('  ' + L('h_symptoms', 'Other symptoms') + ': ' + (syms.length ? syms.join(', ') : L('none', 'none given')) + '.');
    lines.push('');
    lines.push(L('h_meds', 'MEDICINES'));
    lines.push('  ' + (d.meds || L('none', 'none given')));
    lines.push(L('h_allergy', 'ALLERGIES'));
    lines.push('  ' + (d.allergy || L('none', 'none given')));
    lines.push(L('h_past', 'PAST HISTORY'));
    lines.push('  ' + (d.history || L('none', 'none given')));
    lines.push('');
    lines.push(L('h_have', 'ATTACHED'));
    var got = checkedHave();
    lines.push('  ' + (got.length ? got.join(', ') : L('none', 'none given')));
    var gone = missingHave();
    if (gone.length) {
      lines.push(L('h_missing', 'STILL MISSING'));
      lines.push('  ' + gone.join(', '));
    }
    lines.push('');
    lines.push(L('questions', 'Questions to bring'));
    [L('q1', 'What is most likely going on?'), L('q2', 'Do I need any test, and which one?'),
     L('q3', 'What should I do if it gets worse before the next visit?')].forEach(function (x, i) {
      lines.push('  ' + (i + 1) + '. ' + x);
    });
    return lines.join('\n');
  }

  function build() {
    var d = draft();
    if (!d.age || !d.main.trim()) { say(L('need', 'Add an age band and a main concern first.'), 'error'); (d.age ? main : (age ? age.querySelector('button') : main)).focus(); return; }
    textEl.textContent = summary();
    out.hidden = false;
    say(L('built', 'Summary built. Nothing left this page.'), 'ok');
  }

  function toggleGroup(group) {
    if (!group) return;
    Array.prototype.forEach.call(group.querySelectorAll('button'), function (b) {
      b.addEventListener('click', function () {
        var multi = group.id === 'hd-sym';
        var on = b.getAttribute('aria-pressed') === 'true';
        if (!multi) Array.prototype.forEach.call(group.querySelectorAll('button'), function (x) { x.setAttribute('aria-pressed', 'false'); });
        b.setAttribute('aria-pressed', String(multi ? !on : true));
        persist();
      });
    });
  }
  [age, sex, onset, sym].forEach(toggleGroup);

  if (sev) sev.addEventListener('input', function () {
    sevVal.textContent = sev.value === '0' ? L('sev_none', 'not stated') : sev.value + '/10';
    persist();
  });
  [main, worse, better, meds, allergy, history].forEach(function (el) { if (el) el.addEventListener('input', persist); });
  if (dur) dur.addEventListener('change', persist);
  if (have) Array.prototype.forEach.call(have.querySelectorAll('input'), function (i) { i.addEventListener('change', persist); });

  buildBtn.addEventListener('click', build);
  if (resetBtn) resetBtn.addEventListener('click', function () {
    [age, sex, onset, sym].forEach(function (g) {
      if (g) Array.prototype.forEach.call(g.querySelectorAll('button'), function (b) { b.setAttribute('aria-pressed', 'false'); });
    });
    [main, worse, better, meds, allergy, history].forEach(function (el) { if (el) el.value = ''; });
    if (dur) dur.selectedIndex = 0;
    if (sev) { sev.value = 0; sevVal.textContent = L('sev_none', 'not stated'); }
    if (have) Array.prototype.forEach.call(have.querySelectorAll('input'), function (i) { i.checked = false; });
    out.hidden = true; textEl.textContent = '';
    try { localStorage.removeItem(STORE); } catch (e) {}
    say(L('reset', 'Cleared.'), '');
    main.focus();
  });
  if (copyBtn) copyBtn.addEventListener('click', function () {
    window.atlasCopy(textEl.textContent, function () { say(L('copy', 'Summary copied.'), 'ok'); }, function () { say(L('copyfail', 'Copy failed. Select the text and copy it by hand.'), 'error'); });
  });
  if (dlBtn) dlBtn.addEventListener('click', function () {
    var blob = new Blob([textEl.textContent], { type: 'text/plain;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = L('downloadname', 'atlas-case-summary.txt');
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    say(L('download', 'Summary downloaded.'), 'ok');
  });
  if (printBtn) printBtn.addEventListener('click', function () { window.print(); });
  if (saveBtn) saveBtn.addEventListener('click', function () {
    if (out.hidden) { say(L('need_build', 'Build the summary first.'), 'error'); return; }
    var d = draft();
    var list = readCases();
    var dropped = list.length >= 10;
    list.unshift({ id: String(Date.now()), at: now(), label: [labelOf(age, d.age), d.main].filter(Boolean).join(' · ') || L('none', 'not stated'),
                   draft: d, summary: textEl.textContent });
    writeCases(list.slice(0, 10));
    paintCases();
    say(dropped ? L('case_saved_full', 'Case saved. The oldest of the ten was removed to keep ten.')
      : L('case_saved', 'Case saved on this device.'), 'ok');
  });

  /* Everything saved stays in this browser, so give the reader a way to take it
     out as one file they can keep or send. */
  var casesDl = document.getElementById('hd-cases-download');
  if (casesDl) casesDl.addEventListener('click', function () {
    var list = readCases();
    if (!list.length) { say(L('cases_empty', 'No saved cases yet.'), 'error'); return; }
    var out = ['Atlas Workbench · HomzDoctor · ' + L('cases_title', 'Saved cases'), ''];
    list.forEach(function (c, i) {
      out.push('--- ' + (i + 1) + ' · ' + (c.at || '') + ' · ' + (c.label || ''));
      out.push(c.summary || '');
      out.push('');
    });
    out.push(L('cases_footer', 'Saved in one browser only. Not a diagnosis and not medical advice.'));
    var blob = new Blob([out.join('\n')], { type: 'text/plain;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = L('cases_filename', 'atlas-homzdoctor-cases.txt');
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    say(L('cases_done', 'Cases downloaded.'), 'ok');
  });

  /* Medicine suggestions. A product dictionary, not a clinical tool: it offers
     the published name, strength and form for the word being typed, and says in
     the same breath what it is not. The note above the list is part of the
     answer, not a footer. */
  function initDrugSuggest() {
    var box = document.getElementById('hd-drug-list');
    var note = document.getElementById('hd-drug-note');
    if (!meds || !box || !note) return;
    var shards = {}, meta = null, rows = [], active = -1, span = null, timer = null, seq = 0;
    /* The note is also rendered into the page, so the sentence that qualifies a
       suggestion survives a missing runtime string instead of leaving the list
       standing alone. */
    var noteDefault = note.innerHTML;
    var STORE = '/data/drugs/us/';

    function getJSON(url) {
      return fetch(url, { credentials: 'omit' }).then(function (r) {
        return r.ok ? r.json() : null;
      }).catch(function () { return null; });
    }

    function noteHTML() {
      var tpl = L('drug_note', '') || noteDefault;
      var cov = meta && meta.coverage ? esc(meta.coverage) : L('none', 'not stated');
      return tpl.replace('{coverage}', cov);
    }

    function close() {
      rows = []; active = -1;
      box.hidden = true; box.innerHTML = '';
      note.hidden = true;
      meds.setAttribute('aria-expanded', 'false');
      meds.removeAttribute('aria-activedescendant');
    }

    function token() {
      var v = meds.value;
      var pos = meds.selectionStart == null ? v.length : meds.selectionStart;
      var m = v.slice(0, pos).match(/([A-Za-z][A-Za-z0-9-]*)$/);
      if (!m) return null;
      return { text: m[1], start: pos - m[1].length, end: pos };
    }

    function strengthOf(r) {
      /* openFDA writes strengths as "500 mg/1"; the trailing "/1" is packaging
         bookkeeping, not part of the strength a clinician reads. */
      return (r.ingredients || []).map(function (x) { return (x[1] || '').replace(/\/1$/, '').trim(); })
        .filter(Boolean).join(' + ');
    }

    function label(r) {
      /* Some listed names already carry the strength ("Metformin ER 500 mg"),
         so do not print it twice. */
      var g = r.generic_name || '', st = strengthOf(r);
      var parts = [g];
      if (st && g.toLowerCase().indexOf(st.toLowerCase()) < 0) parts.push(st);
      if (r.dosage_form) parts.push(r.dosage_form);
      return parts.filter(Boolean).join(' ');
    }

    function brandsOf(r) {
      var g = (r.generic_name || '').toLowerCase();
      return (r.brand_names || []).filter(function (b) { return b && b.toLowerCase() !== g; }).slice(0, 2);
    }

    function paint() {
      if (!rows.length) { close(); return; }
      box.innerHTML = rows.map(function (r, i) {
        var brands = brandsOf(r);
        /* The name is its own block and the brand its own line: a Latin brand run
           left hanging off the last wrapped line reads as a centred row, even
           when every line is flush to the right edge. */
        return '<li role="option" id="hd-drug-opt-' + i + '" aria-selected="' + (i === active ? 'true' : 'false') + '" data-i="' + i + '">' +
          '<span class="hd-drug-name"><bdi dir="ltr">' + esc(label(r)) + '</bdi></span>' +
          (brands.length ? '<span class="hd-drug-brand"><bdi dir="ltr">' + esc(brands.join(', ')) + '</bdi></span>' : '') +
          '</li>';
      }).join('');
      box.hidden = false;
      note.innerHTML = noteHTML();
      note.hidden = false;
      meds.setAttribute('aria-expanded', 'true');
      if (active >= 0) meds.setAttribute('aria-activedescendant', 'hd-drug-opt-' + active);
      else meds.removeAttribute('aria-activedescendant');
    }

    function pick(i) {
      var r = rows[i];
      if (!r || !span) return;
      var v = meds.value;
      var insert = label(r);
      meds.value = v.slice(0, span.start) + insert + v.slice(span.end);
      var caret = span.start + insert.length;
      meds.setSelectionRange(caret, caret);
      close();
      meds.focus();
    }

    function look(q) {
      var pre = q.toLowerCase().slice(0, 2).replace(/[^a-z]/g, '');
      var key = pre.length === 2 ? pre : 'xx';
      var mine = ++seq;
      var get = shards[key] ? Promise.resolve(shards[key]) : getJSON(STORE + 'g-' + key + '.json');
      return get.then(function (list) {
        if (list) shards[key] = list;
        if (mine !== seq) return null;
        if (!list) return [];
        var ql = q.toLowerCase(), out = [];
        for (var i = 0; i < list.length && out.length < 8; i++) {
          var r = list[i], g = (r.generic_name || '').toLowerCase();
          if (g.indexOf(ql) === 0) { out.push(r); continue; }
          for (var b = 0; b < (r.brand_names || []).length; b++) {
            if ((r.brand_names[b] || '').toLowerCase().indexOf(ql) === 0) { out.push(r); break; }
          }
        }
        return out;
      });
    }

    function onInput() {
      var t = token();
      span = t;
      if (!t || t.text.length < 2) { close(); return; }
      look(t.text).then(function (list) {
        if (!list) return;
        rows = list; active = -1;
        if (!list.length) {
          box.hidden = true; box.innerHTML = '';
          note.innerHTML = noteHTML() + ' ' + esc(L('drug_none', ''));
          note.hidden = false;
          meds.setAttribute('aria-expanded', 'false');
          return;
        }
        paint();
      });
    }

    meds.addEventListener('input', function () {
      clearTimeout(timer);
      timer = setTimeout(onInput, 120);
    });
    meds.addEventListener('keydown', function (e) {
      if (box.hidden) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        active = e.key === 'ArrowDown'
          ? Math.min(rows.length - 1, active + 1)
          : Math.max(0, active - 1);
        paint();
      } else if (e.key === 'Enter' && active >= 0) {
        e.preventDefault(); pick(active);
      } else if (e.key === 'Escape') {
        close();
      }
    });
    box.addEventListener('mousedown', function (e) {
      var li = e.target.closest ? e.target.closest('li[data-i]') : null;
      if (li) { e.preventDefault(); pick(Number(li.getAttribute('data-i'))); }
    });
    meds.addEventListener('blur', function () { setTimeout(close, 150); });

    getJSON(STORE + 'index.json').then(function (d) { meta = d; });
  }

  initDrugSuggest();

  paintCases();
  paintHint();
  if (restore()) say(L('restored', 'Draft restored from this device.'), '');
  if (sevVal) sevVal.textContent = (sev && sev.value !== '0') ? sev.value + '/10' : L('sev_none', 'not stated');
})();
