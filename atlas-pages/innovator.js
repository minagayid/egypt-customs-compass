'use strict';
/* Innovator: prior-art search over Crossref, with the filters the work needs,
   a dossier that survives the tab, and a search log so the dossier shows how
   each record was found. */
(function () {
  var t = window.atlasI18n() || {}, fmt = window.atlasFmt;
  function L(k, d) { return (t[k] == null || t[k] === '') ? d : t[k]; }
  var q = document.getElementById('iv-q');
  if (!q) return;
  var fromEl = document.getElementById('iv-from'), cutEl = document.getElementById('iv-cut');
  var modeEl = document.getElementById('iv-mode'), typeEl = document.getElementById('iv-type'), sortEl = document.getElementById('iv-sort');
  var rowsEl = document.getElementById('iv-rows');
  var runBtn = document.getElementById('iv-run'), clearBtn = document.getElementById('iv-clear');
  var statusEl = document.getElementById('iv-status'), listEl = document.getElementById('iv-results');
  var box = document.getElementById('iv-dossier'), dlist = document.getElementById('iv-dossier-list');
  var copyBtn = document.getElementById('iv-copy'), emptyBtn = document.getElementById('iv-empty'), dlBtn = document.getElementById('iv-download');
  var dstatus = document.getElementById('iv-dossier-status');
  var logBox = document.getElementById('iv-log'), logList = document.getElementById('iv-log-list');
  var logCopy = document.getElementById('iv-log-copy'), logClear = document.getElementById('iv-log-clear');
  var DSTORE = 'atlas.innovator.dossier.v1', LSTORE = 'atlas.innovator.log.v1';
  var papers = [], dossier = readArr(DSTORE), log = readArr(LSTORE), ctrl = null;

  function readArr(k) { try { var v = JSON.parse(localStorage.getItem(k) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
  function writeArr(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function say(el, msg, state) { if (!el) return; el.textContent = msg || ''; el.setAttribute('data-state', state || ''); }
  /* A phone on a slow connection gets the shape of the answer before the answer. */
  function skeleton() { listEl.innerHTML = '<li class="skel-li" aria-hidden="true"></li><li class="skel-li" aria-hidden="true"></li><li class="skel-li" aria-hidden="true"></li>'; }
  function doiUrl(doi) { return doi ? 'https://doi.org/' + doi.split('/').map(encodeURIComponent).join('/') : ''; }
  function plain(s) { return String(s || '').replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/gi, ' ').replace(/\s+/g, ' ').trim(); }
  function stamp() {
    var d = new Date(), p = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function parse(row) {
    var title = (row.title && row.title[0] || '').replace(/\s+/g, ' ').trim();
    if (!title) return null;
    var parts = row.issued && row.issued['date-parts'] && row.issued['date-parts'][0];
    var y = parts && parts[0] ? String(parts[0]) : '';
    var iso = parts && parts[0] ? parts.map(function (v, i) { return String(v).padStart(i === 0 ? 4 : 2, '0'); }).join('-') : '';
    var authors = (row.author || []).map(function (a) { return a.family || a.name; }).filter(Boolean);
    return {
      title: title, doi: row.DOI || '', year: y, iso: iso,
      journal: (row['container-title'] && row['container-title'][0] || '').trim(),
      author: authors[0] || '', authors: authors.length, type: row.type || '',
      cited: Number(row['is-referenced-by-count'] || 0),
      abstract: plain(row.abstract).slice(0, 900)
    };
  }
  function keep(p) {
    return { title: p.title, doi: p.doi, year: p.year, iso: p.iso, journal: p.journal,
             author: p.author, authors: p.authors, type: p.type, cited: p.cited, added: stamp().slice(0, 10) };
  }

  function renderResults() {
    listEl.innerHTML = '';
    papers.forEach(function (p) {
      var has = p.doi && dossier.some(function (d) { return d.doi === p.doi; });
      var li = document.createElement('li');
      li.innerHTML = '<p class="rt">' + esc(p.title) + '</p>' +
        '<div class="rm">' +
        (p.author ? '<span>' + esc(p.author) + (p.authors > 1 ? ' +' + (p.authors - 1) : '') + '</span><span class="sep">·</span>' : '') +
        (p.journal ? '<span>' + esc(p.journal) + '</span><span class="sep">·</span>' : '') +
        (p.year ? '<span>' + esc(p.year) + '</span>' : '') +
        (p.type ? '<span class="sep">·</span><span>' + esc(p.type) + '</span>' : '') +
        (p.cited ? '<span class="sep">·</span><span>' + esc(fmt(L('cited', 'cited {n}'), { n: p.cited })) + '</span>' : '') +
        (p.doi ? '<span class="sep">·</span><a href="' + doiUrl(p.doi) + '" rel="noopener">' + esc(p.doi) + '</a>' : '') +
        '</div>' + (p.abstract ? '<p class="abs" hidden>' + esc(p.abstract) + '</p>' : '');
      var acts = document.createElement('div'); acts.className = 'acts';
      if (p.abstract) {
        var ab = document.createElement('button');
        ab.type = 'button'; ab.className = 'btn ghost small'; ab.textContent = L('absShow', 'Abstract');
        ab.setAttribute('aria-expanded', 'false');
        ab.addEventListener('click', function () {
          var el = li.querySelector('.abs'), open = el.hidden;
          el.hidden = !open; ab.setAttribute('aria-expanded', String(open));
          ab.textContent = open ? L('absHide', 'Less') : L('absShow', 'Abstract');
        });
        acts.appendChild(ab);
      }
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'btn ghost small';
      b.textContent = has ? L('added', 'In dossier') : L('attach', 'Add to dossier');
      b.disabled = !!has;
      b.addEventListener('click', function () {
        /* another tab may have written since this one loaded: merge, do not overwrite */
        dossier = readArr(DSTORE);
        if (!dossier.some(function (d) { return d.doi === p.doi; })) dossier.push(keep(p));
        writeArr(DSTORE, dossier);
        b.textContent = L('added', 'In dossier'); b.disabled = true; paintDossier();
      });
      acts.appendChild(b); li.appendChild(acts); listEl.appendChild(li);
    });
  }

  function dossierText() {
    var head = 'Atlas Workbench · Innovator dossier · ' + stamp().slice(0, 10);
    var body = dossier.map(function (p, i) {
      return (i + 1) + '. ' + p.title + '\n   ' + [p.author, p.journal, p.year].filter(Boolean).join(' · ') +
        (p.cited ? ' · ' + fmt(L('cited', 'cited {n}'), { n: p.cited }) : '') +
        (p.doi ? '\n   https://doi.org/' + p.doi : '');
    });
    var out = [head, '', body.join('\n\n') || L('dossier_empty', 'Nothing in the dossier yet.'), '',
      'Records from the Crossref public API (api.crossref.org).'];
    if (log.length) {
      out.push('', L('log_title', 'Search log'));
      out.push(logText());
    }
    return out.join('\n');
  }
  function logText() {
    return log.map(function (r) {
      var bits = ['"' + r.q + '"'];
      if (r.mode === 'title') bits.push(L('mode_title', 'title only'));
      if (r.from) bits.push(L('from_label', 'from') + ' ' + r.from);
      if (r.cut) bits.push(L('cut_label', 'to') + ' ' + r.cut);
      if (r.type) bits.push(r.type);
      bits.push(r.n + ' ' + L('records', 'records'));
      return '· ' + r.at + ' · ' + bits.join(' · ');
    }).join('\n');
  }

  function paintDossier() {
    dlist.innerHTML = '';
    if (!dossier.length) { box.hidden = true; return; }
    box.hidden = false;
    dossier.forEach(function (p, i) {
      var li = document.createElement('li');
      li.innerHTML = '<span class="mono">' + (i + 1) + '.</span> <span>' + esc(p.title) + '</span>' +
        '<span class="dmeta">' + esc([p.author, p.journal, p.year].filter(Boolean).join(' · ')) + '</span>';
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'btn ghost small'; b.textContent = L('remove', 'Remove');
      b.addEventListener('click', function () {
        dossier = readArr(DSTORE).filter(function (d) { return !(d.doi && d.doi === p.doi); });
        writeArr(DSTORE, dossier); paintDossier();
        say(dstatus, L('removed', 'Removed from the dossier.'), 'ok');
      });
      li.appendChild(b); dlist.appendChild(li);
    });
    say(dstatus, fmt(t.count || '{n} in dossier', { n: dossier.length }), '');
  }

  function paintLog() {
    logList.innerHTML = '';
    logBox.hidden = !log.length;
    log.forEach(function (r) {
      var li = document.createElement('li');
      var bits = ['"' + r.q + '"'];
      if (r.mode === 'title') bits.push(L('mode_title', 'title only'));
      if (r.from) bits.push('≥ ' + r.from);
      if (r.cut) bits.push('≤ ' + r.cut);
      if (r.type) bits.push(r.type);
      bits.push(r.n + ' ' + L('records', 'records'));
      li.style.cssText = 'display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap';
      var txt = document.createElement('span');
      txt.innerHTML = '<span class="mono">' + esc(r.at) + '</span> ' + esc(bits.join(' · '));
      var again = document.createElement('button');
      again.type = 'button'; again.className = 'btn ghost small';
      again.textContent = L('log_run', 'Run again');
      again.addEventListener('click', function () {
        q.value = r.q;
        if (modeEl) modeEl.value = r.mode || 'bibliographic';
        if (fromEl) fromEl.value = r.from || '';
        if (cutEl) cutEl.value = r.cut || '';
        if (typeEl) typeEl.value = r.type || '';
        search();
      });
      li.appendChild(txt);
      li.appendChild(again);
      logList.appendChild(li);
    });
  }

  function readParams() {
    return {
      q: (q.value || '').trim(),
      mode: modeEl ? modeEl.value : 'bibliographic',
      from: fromEl ? fromEl.value : '',
      cut: cutEl ? cutEl.value : '',
      type: typeEl ? typeEl.value : '',
      sort: sortEl ? sortEl.value : 'new',
      rows: rowsEl ? rowsEl.value : '20'
    };
  }
  function buildUrl(p) {
    var field = p.mode === 'title' ? 'query.title' : 'query.bibliographic';
    var filters = [];
    if (p.from) filters.push('from-pub-date:' + p.from);
    if (p.cut) filters.push('until-pub-date:' + p.cut);
    if (p.type) filters.push('type:' + p.type);
    var url = 'https://api.crossref.org/works?rows=' + (Number(p.rows) > 0 ? Number(p.rows) : 20) +
      '&select=DOI,title,container-title,issued,author,type,abstract,is-referenced-by-count' +
      '&' + field + '=' + encodeURIComponent(p.q);
    if (filters.length) url += '&filter=' + filters.join(',');
    if (p.sort === 'new') url += '&sort=published&order=desc';
    else if (p.sort === 'old') url += '&sort=published&order=asc';
    else if (p.sort === 'cited') url += '&sort=is-referenced-by-count&order=desc';
    return url;
  }
  function setHash(p) {
    var parts = [['q', p.q], ['m', p.mode === 'title' ? 'title' : ''], ['f', p.from], ['c', p.cut], ['t', p.type],
      ['s', p.sort === 'new' ? '' : p.sort], ['n', p.rows && p.rows !== '20' ? p.rows : '']]
      .filter(function (x) { return x[1]; })
      .map(function (x) { return x[0] + '=' + encodeURIComponent(x[1]); });
    try { history.replaceState(null, '', parts.length ? '#' + parts.join('&') : location.pathname + location.search); } catch (e) {}
  }
  function applyHash() {
    var h = String(location.hash || '').replace(/^#/, ''), got = {};
    h.split('&').forEach(function (kv) {
      var i = kv.indexOf('='); if (i < 0) return;
      var k = kv.slice(0, i), v = decodeURIComponent(kv.slice(i + 1));
      if (k === 'q') got.q = v; else if (k === 'm') got.mode = v; else if (k === 'f') got.from = v;
      else if (k === 'c') got.cut = v; else if (k === 't') got.type = v; else if (k === 's') got.sort = v;
      else if (k === 'n') got.rows = v;
    });
    if (got.q) q.value = got.q;
    if (got.mode && modeEl) modeEl.value = got.mode;
    if (got.from && fromEl) fromEl.value = got.from;
    if (got.cut && cutEl) cutEl.value = got.cut;
    if (got.type && typeEl) typeEl.value = got.type;
    if (got.sort && sortEl) sortEl.value = got.sort;
    if (got.rows && rowsEl) rowsEl.value = got.rows;
    return got;
  }

  function doiOpen(doi) {
    say(statusEl, L('searching', 'Searching Crossref…'));
    skeleton();
    runBtn.disabled = true;
    fetch('https://api.crossref.org/works/' + doi.split('/').map(encodeURIComponent).join('/'), { headers: { Accept: 'application/json' } })
      .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
      .then(function (data) {
        var one = parse((data && data.message) || {});
        if (!one) { say(statusEl, L('none', 'No records matched.'), 'error'); return; }
        papers = [one]; renderResults();
        say(statusEl, L('doi_found', 'That DOI is one record, shown below.'), 'ok');
        log.unshift({ at: stamp(), q: 'DOI ' + doi, mode: 'doi', from: '', cut: '', type: '', n: 1 });
        log = log.slice(0, 15); writeArr(LSTORE, log); paintLog();
      })
      .catch(function () {
        listEl.innerHTML = '';
        say(statusEl, navigator.onLine === false ? L('offline', 'No connection. Crossref needs the network.') : L('failed', 'Crossref did not answer. Check the connection and try again.'), 'error');
      })
      .then(function () { runBtn.disabled = false; });
  }
  function search() {
    var p = readParams();
    if (!p.q) { say(statusEl, L('need', 'Type a topic first.'), 'error'); q.focus(); return; }
    if (/^10\.[0-9]{4,9}\/\S+$/.test(p.q)) { doiOpen(p.q); return; }
    if (p.from && p.cut && p.from > p.cut) { say(statusEl, L('dateorder', 'The start date is after the end date.'), 'error'); return; }
    say(statusEl, L('searching', 'Searching Crossref…'), '');
    skeleton();
    runBtn.disabled = true;
    if (ctrl) ctrl.abort();
    ctrl = window.AbortController ? new AbortController() : null;
    var started = performance.now();
    fetch(buildUrl(p), { headers: { Accept: 'application/json' }, signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
      .then(function (data) {
        var took = Math.round(performance.now() - started);
        var items = (data && data.message && data.message.items) || [];
        papers = items.map(parse).filter(Boolean).filter(function (x) {
          if (p.from && x.iso && x.iso.slice(0, 10) < p.from) return false;
          if (p.cut && x.iso && x.iso.slice(0, 10) > p.cut) return false;
          return true;
        });
        renderResults();
        setHash(p);
        if (!papers.length) { say(statusEl, L('none', 'No records matched.'), 'error'); return; }
        say(statusEl, fmt(t.results || '{n} records', { n: papers.length }) + ' · ' + fmt(t.took || '{n} ms', { n: took }), 'ok');
        log.unshift({ at: stamp(), q: p.q, mode: p.mode, from: p.from, cut: p.cut, type: p.type, n: papers.length });
        log = log.slice(0, 15); writeArr(LSTORE, log); paintLog();
      })
      .catch(function (err) {
        if (err && err.name === 'AbortError') return;
        listEl.innerHTML = '';
        say(statusEl, navigator.onLine === false ? L('offline', 'No connection. Crossref needs the network.') : L('failed', 'Crossref did not answer. Check the connection and try again.'), 'error');
      })
      .then(function () { runBtn.disabled = false; });
  }

  runBtn.addEventListener('click', search);
  q.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); search(); } });
  [fromEl, cutEl, typeEl, sortEl, modeEl, rowsEl].forEach(function (el) { if (el) el.addEventListener('change', function () { if (q.value) search(); }); });
  clearBtn.addEventListener('click', function () {
    q.value = ''; if (fromEl) fromEl.value = ''; if (cutEl) cutEl.value = '';
    if (typeEl) typeEl.value = ''; if (sortEl) sortEl.value = 'new'; if (modeEl) modeEl.value = 'bibliographic';
    if (rowsEl) rowsEl.value = '20';
    papers = []; listEl.innerHTML = ''; say(statusEl, ''); setHash({ q: '', mode: '', from: '', cut: '', type: '', sort: 'new' });
    q.focus();
  });
  Array.prototype.forEach.call(document.querySelectorAll('#iv-examples button'), function (b) {
    b.addEventListener('click', function () { q.value = b.getAttribute('data-q'); search(); });
  });
  copyBtn.addEventListener('click', function () {
    window.atlasCopy(dossierText(), function () { say(dstatus, L('copy', 'Dossier copied.'), 'ok'); }, function () { say(dstatus, L('copyfail', 'Copy failed. Select the text and copy it by hand.'), 'error'); });
  });
  emptyBtn.addEventListener('click', function () {
    dossier = []; writeArr(DSTORE, dossier); paintDossier(); renderResults();
    say(dstatus, L('removed', 'Dossier emptied.'), 'ok');
  });
  function dossierCsv() {
    var rows = [['title', 'first_author', 'author_count', 'journal', 'year', 'type', 'doi', 'cited_by', 'added']];
    dossier.forEach(function (p) {
      rows.push([p.title, p.author || '', String(p.authors || 1), p.journal || '', p.year || '', p.type || '',
                 p.doi || '', String(p.cited || 0), p.added || '']);
    });
    return rows.map(function (r) {
      return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(',');
    }).join('\r\n') + '\r\n';
  }
  /* A .ris file is what a reference manager opens, so the dossier can go
     straight into the tool the reader already uses. */
  function risText() {
    var kinds = { 'journal-article': 'JOUR', 'proceedings-article': 'CPAPER', 'book-chapter': 'CHAP',
      'book': 'BOOK', 'posted-content': 'UNPB', 'dataset': 'DATA', 'report': 'RPRT', 'dissertation': 'THES' };
    var out = [];
    dossier.forEach(function (p) {
      out.push('TY  - ' + (kinds[p.type] || 'GEN'));
      if (p.title) out.push('TI  - ' + p.title);
      if (p.author) out.push('AU  - ' + p.author);
      if (p.year) out.push('PY  - ' + p.year);
      if (p.journal) out.push('JO  - ' + p.journal);
      if (p.doi) out.push('DO  - ' + p.doi);
      out.push('ER  - ');
    });
    return out.join('\r\n') + '\r\n';
  }
  var risBtn = document.getElementById('iv-ris');
  if (risBtn) risBtn.addEventListener('click', function () {
    if (!dossier.length) { say(dstatus, L('dossier_empty', 'Nothing in the dossier yet.'), 'error'); return; }
    var blob = new Blob([risText()], { type: 'application/x-research-info-systems;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = L('risname', 'atlas-innovator-dossier.ris');
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    say(dstatus, L('risdone', 'Dossier downloaded as RIS.'), 'ok');
  });
  var csvBtn = document.getElementById('iv-csv');
  if (csvBtn) csvBtn.addEventListener('click', function () {
    if (!dossier.length) { say(dstatus, L('dossier_empty', 'Nothing in the dossier yet.'), 'error'); return; }
    var blob = new Blob(['\ufeff' + dossierCsv()], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = L('csvname', 'atlas-innovator-dossier.csv');
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    say(dstatus, L('csvdone', 'Dossier downloaded as CSV.'), 'ok');
  });
  if (dlBtn) dlBtn.addEventListener('click', function () {
    var blob = new Blob([dossierText()], { type: 'text/plain;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = t.downloadname || 'atlas-innovator-dossier.txt';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    say(dstatus, L('download', 'Dossier downloaded.'), 'ok');
  });
  if (logCopy) logCopy.addEventListener('click', function () {
    window.atlasCopy(logText(), function () { say(dstatus, L('logcopy', 'Log copied.'), 'ok'); }, function () { say(dstatus, L('copyfail', 'Copy failed.'), 'error'); });
  });
  if (logClear) logClear.addEventListener('click', function () {
    log = []; writeArr(LSTORE, log); paintLog(); say(dstatus, L('logclear', 'Log cleared.'), 'ok');
  });

  paintDossier(); paintLog();
  var restored = applyHash();
  if (restored.q) search();
  /* A link with a search in it is a same-document navigation, so the script
     does not run again: read the hash whenever it changes. */
  window.addEventListener('hashchange', function () {
    var got = applyHash();
    if (got.q) search();
  });
})();

/* Patent draft panel. Calls this site's own /api/patent-draft, which proxies the
   published adapter, so the browser never talks to another origin. A sleeping model
   answers "waking": that is said on screen and retried, never shown as an empty box. */
(function () {
  var t = window.atlasI18n() || {};
  function L(k, d) { return (t[k] == null || t[k] === '') ? d : t[k]; }
  var brief = document.getElementById('pd-brief');
  if (!brief) return;
  var run = document.getElementById('pd-run'), clear = document.getElementById('pd-clear');
  var statusEl = document.getElementById('pd-status'), out = document.getElementById('pd-out');
  var draftEl = document.getElementById('pd-draft'), metaEl = document.getElementById('pd-meta'), serveEl = document.getElementById('pd-serve');
  var cutEl = document.getElementById('pd-cut');
  var busy = false, tick = null;

  function fill(s, v) { return String(s).replace(/\{n\}/g, v).replace(/\{s\}/g, v); }
  function say(msg, state) { statusEl.textContent = msg || ''; statusEl.setAttribute('data-state', state || ''); }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  /* The model takes about fifteen seconds for a full draft, so the working line counts
     the seconds out loud instead of sitting on one sentence and looking hung. */
  function startTick() {
    var t0 = Date.now();
    stopTick();
    say(fill(L('pd_writing', 'Writing the draft… {n}s'), 0), 'busy');
    tick = setInterval(function () { say(fill(L('pd_writing', 'Writing the draft… {n}s'), Math.round((Date.now() - t0) / 1000)), 'busy'); }, 1000);
  }
  function stopTick() { if (tick) { clearInterval(tick); tick = null; } }
  function done(b) { busy = b; if (!b) stopTick(); run.disabled = b; run.setAttribute('aria-busy', b ? 'true' : 'false'); }

  function render(d) {
    draftEl.textContent = d.draft || '';
    /* The adapter stops at its token limit, which can land mid-sentence. Say so under
       the draft instead of letting a cut-off sentence read as a fault. */
    if (cutEl) cutEl.hidden = /[.!?\u061F]\s*$/.test(draftEl.textContent);
    /* Seconds stay in the page language; the served-by label is English text, so it
       keeps its own left-to-right run and does not get reordered inside Arabic. */
    metaEl.textContent = typeof d.seconds === 'number' ? fill(L('pd_ready', 'Draft ready in {n}s.'), d.seconds) : '';
    serveEl.textContent = d.serving ? fill(L('pd_serving', 'Served by {s}.'), d.serving) : '';
    out.hidden = false;
    say(L('pd_done', 'Check every sentence before you use it.'), 'ok');
  }

  async function ask() {
    var res = await fetch('/api/patent-draft', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ brief: brief.value.trim(), max_new_tokens: 96 })
    });
    var data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    return { ok: res.ok, status: res.status, data: data || {} };
  }

  async function go() {
    if (busy) return;
    if (!brief.value.trim()) { say(L('pd_need', 'Describe the invention first.'), 'warn'); brief.focus(); return; }
    if (brief.value.length > 4000) { say(L('pd_long', 'Keep the brief under 4000 characters.'), 'warn'); return; }
    done(true); out.hidden = true; startTick();
    for (var i = 0; i < 4; i++) {
      var r;
      try { r = await ask(); }
      catch (e) { done(false); say(L('pd_offline', 'No connection. The draft needs the network.'), 'error'); return; }
      if (r.ok && r.data.draft) { render(r.data); done(false); return; }
      var state = r.data.state || '';
      if (state === 'waking' || r.status === 503) {
        stopTick();
        var wait = Math.max(3, Math.min(30, Number(r.data.retry_after_seconds) || 10));
        for (var s = wait; s > 0; s--) { say(fill(L('pd_waking', 'The model is waking up. Trying again in {n}s…'), s), 'busy'); await sleep(1000); }
        startTick();
        continue;
      }
      if (state === 'unsupported_language') { done(false); say(L('pd_english', 'The model reads English only. Write the brief in English.'), 'warn'); return; }
      done(false);
      say(state === 'timeout' ? L('pd_slow', 'The model took too long. Try again.') : L('pd_failed', 'The draft did not come back. Try again.'), 'error');
      return;
    }
    done(false);
    say(L('pd_failed', 'The draft did not come back. Try again.'), 'error');
  }

  run.addEventListener('click', go);
  clear.addEventListener('click', function () {
    brief.value = ''; out.hidden = true; draftEl.textContent = ''; metaEl.textContent = ''; serveEl.textContent = ''; if (cutEl) cutEl.hidden = true; say('', ''); brief.focus();
  });
  brief.addEventListener('keydown', function (e) { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); go(); } });
})();

/* Claims from a brief. The parts are read first and shown as an editable list;
   claims are written only from that list, and every check result is shown next
   to the claim it applies to. A brief that cannot become claims says why. */
(function () {
  var panel = document.getElementById('pd-panel');
  if (!panel || !panel.getAttribute('data-msg-ready')) return;
  var briefEl = document.getElementById('cl-brief');
  var readBtn = document.getElementById('cl-read');
  var clearBtn = document.getElementById('cl-clear');
  var statusEl = document.getElementById('cl-status');
  var featWrap = document.getElementById('cl-features-wrap');
  var featList = document.getElementById('cl-features');
  var writeBtn = document.getElementById('cl-write');
  var outEl = document.getElementById('cl-out');
  var claimsEl = document.getElementById('cl-claims');
  var checksEl = document.getElementById('cl-checks');
  var features = [], busy = false;

  function msg(key) { return panel.getAttribute('data-msg-' + key) || ''; }
  function fill(template, value) { return String(template || '').replace(/\{[rnl]\}/g, value); }
  function say(text, state) { statusEl.textContent = text || ''; statusEl.setAttribute('data-state', state || ''); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function lock(on) {
    busy = on;
    readBtn.disabled = on;
    writeBtn.disabled = on;
    readBtn.setAttribute('aria-busy', on ? 'true' : 'false');
  }
  function post(url, body) {
    return fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, body: j }; }); });
  }

  function renderFeatures() {
    featList.innerHTML = features.map(function (f, i) {
      return '<li><input type="text" value="' + esc(f.label) + '" aria-label="' + esc(f.label) + '" data-idx="' + i + '" maxlength="60">' +
        (f.quote ? '<span class="sub">“' + esc(f.quote) + '”</span>' : '') + '</li>';
    }).join('');
    featWrap.hidden = features.length === 0;
  }

  function readFeatures() {
    if (busy) return;
    var brief = briefEl.value.trim();
    if (!brief) { say(msg('need'), 'warn'); return; }
    if (brief.length < 40) { say(msg('short'), 'warn'); return; }
    lock(true);
    say(msg('reading'), 'busy');
    outEl.hidden = true;
    post('/api/innovator/features', { brief: brief }).then(function (res) {
      var body = res.body || {};
      if (!res.ok || body.error) { say(body.message || msg('failed'), 'error'); return; }
      features = (body.features || []).map(function (f) { return { id: f.id, label: f.label, quote: f.quote || '' }; });
      if (body.status === 'refused') {
        featWrap.hidden = true;
        say(body.reason ? fill(msg('refused'), body.reason) : msg('noparts'), 'warn');
        return;
      }
      if (!features.length) { featWrap.hidden = true; say(msg('noparts'), 'warn'); return; }
      renderFeatures();
      say('', '');
    }).catch(function () { say(msg('failed'), 'error'); }).then(function () { lock(false); });
  }

  function currentFeatures() {
    var inputs = featList.querySelectorAll('input[data-idx]');
    var out = [];
    for (var i = 0; i < inputs.length; i++) {
      var idx = Number(inputs[i].getAttribute('data-idx'));
      var label = inputs[i].value.trim();
      if (!label) continue;
      out.push({ id: 'f' + (out.length + 1), label: label, quote: (features[idx] && features[idx].quote) || '' });
    }
    return out;
  }

  function writeClaims() {
    if (busy) return;
    var brief = briefEl.value.trim();
    var list = currentFeatures();
    if (list.length < 2) { say(msg('noparts'), 'warn'); return; }
    features = list;
    lock(true);
    say(msg('writing'), 'busy');
    var started = Date.now();
    post('/api/innovator/claims', { brief: brief, features: list }).then(function (res) {
      var body = res.body || {};
      var secs = Math.round((Date.now() - started) / 100) / 10;
      if (!res.ok || body.error) { say(body.message || msg('failed'), 'error'); return; }
      if (body.status === 'refused') { outEl.hidden = true; say(fill(msg('refused'), body.reason || ''), 'warn'); return; }
      renderResult(body, secs);
    }).catch(function () { say(msg('failed'), 'error'); }).then(function () { lock(false); });
  }

  function renderResult(body, secs) {
    var checks = body.checks || {};
    var coverage = checks.coverage || {};
    var truncated = checks.truncated || [];
    var unsourced = checks.unsourced || [];
    var claims = body.claims || [];
    var used = body.features || features;
    var byId = {};
    used.forEach(function (f) { byId[f.id] = f; });

    claimsEl.innerHTML = claims.map(function (c) {
      var covers = [];
      Object.keys(coverage).forEach(function (id) {
        if ((coverage[id] || []).indexOf(c.number) >= 0 && byId[id]) covers.push(byId[id].label);
      });
      var bad = truncated.indexOf(c.number) >= 0;
      var tags = '';
      if (covers.length) tags += '<span class="sub" style="display:block;margin-top:4px">' + fill(msg('recites'), esc(covers.join(', '))) + '</span>';
      if (bad) tags += '<span class="sub" style="display:block;margin-top:4px;font-weight:600" data-bad="1">' + fill(msg('truncated'), String(c.number)) + '</span>';
      unsourced.forEach(function (word) {
        if (String(c.text).toLowerCase().indexOf(word.toLowerCase()) >= 0) {
          tags += '<span class="sub" style="display:block;margin-top:4px;font-weight:600" data-bad="1">' + fill(msg('unsourced'), esc(word)) + '</span>';
        }
      });
      return '<li' + (bad ? ' data-bad="1"' : '') + '><span class="mono" dir="ltr">' + c.number + '.</span> ' + esc(c.text) + tags + '</li>';
    }).join('');

    var rows = used.map(function (f) {
      var numbers = coverage[f.id] || [];
      var text = numbers.length ? fill(msg('covers'), numbers.join(', ')) : msg('nocover');
      return '<li' + (numbers.length ? '' : ' data-bad="1"') + '><strong>' + esc(f.label) + '</strong> — ' + esc(text) + '</li>';
    });
    if (!unsourced.length && !truncated.length && checks.ok) rows.push('<li>' + esc(msg('allgood')) + '</li>');
    checksEl.innerHTML = rows.join('');

    outEl.hidden = false;
    say(fill(msg('ready'), String(secs)), checks.ok ? 'ok' : 'warn');
    if (!checks.ok) say(fill(msg('ready'), String(secs)) + ' ' + msg('unchecked'), 'warn');
  }

  readBtn.addEventListener('click', readFeatures);
  writeBtn.addEventListener('click', writeClaims);
  clearBtn.addEventListener('click', function () {
    briefEl.value = '';
    features = [];
    featWrap.hidden = true;
    outEl.hidden = true;
    featList.innerHTML = '';
    claimsEl.innerHTML = '';
    checksEl.innerHTML = '';
    say('', '');
  });
})();

/* Related research: public keyword search, patents and papers shown separately,
   and every source's own state said out loud, so an empty list is never mistaken
   for "nothing exists". The brief is never sent here. */
(function () {
  var wrap = document.getElementById('cl-src-wrap');
  if (!wrap) return;
  var input = document.getElementById('cl-kw');
  var runBtn = document.getElementById('cl-src-run');
  var statusEl = document.getElementById('cl-src-status');
  var out = document.getElementById('cl-src-out');
  var patentsEl = document.getElementById('cl-patents');
  var papersEl = document.getElementById('cl-papers');
  var listEl = document.getElementById('cl-src-list');
  var busy = false;

  function msg(k) { return wrap.getAttribute('data-msg-' + k) || ''; }
  function fill(tpl, map) {
    return String(tpl || '').replace(/\{(\w+)\}/g, function (m, key) { return map[key] == null ? m : map[key]; });
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function say(text, state) { statusEl.textContent = text || ''; statusEl.setAttribute('data-state', state || ''); }

  function row(r) {
    var bits = [r.source, r.number, r.date].filter(function (x) { return x; }).join(' · ');
    var title = r.url ? '<a href="' + esc(r.url) + '" rel="noopener" target="_blank">' + esc(r.title || r.id) + '</a>' : esc(r.title || r.id);
    return '<li>' + title + '<span class="sub" style="display:block;margin-top:2px">' + esc(bits) + '</span></li>';
  }

  function sourceLine(s) {
    var text = '';
    if (s.status === 'ok') {
      text = msg('ok') + (typeof s.count === 'number' ? ' · ' + s.count : '');
      if (s.coverage) {
        text += ' · ' + fill(msg('coverage'), { n: s.coverage.recordCount, a: s.coverage.startDate || '—', b: s.coverage.endDate || '—' });
        if (s.coverage.exhaustive === false) text += ' · ' + (s.scope || '');
      }
    } else if (s.status === 'failed') {
      text = fill(msg('failed'), { r: s.reason || '' });
    } else {
      text = msg('notconf') + (s.reason ? ': ' + s.reason : '');
    }
    return '<li><strong>' + esc(s.name || s.id) + '</strong> — ' + esc(text) + '</li>';
  }

  function render(body) {
    var patents = body.patents || [];
    var papers = body.papers || [];
    var sources = body.sources || [];
    var pilot = sources.filter(function (s) { return s.coverage && s.coverage.recordCount; })[0];
    patentsEl.innerHTML = patents.length
      ? patents.map(row).join('')
      : '<li>' + esc(pilot ? fill(msg('nopatents'), { n: pilot.coverage.recordCount, a: pilot.coverage.startDate || '—', b: pilot.coverage.endDate || '—' }) : msg('nopapers')) + '</li>';
    var paperSources = sources.filter(function (s) { return s.kind === 'papers' || /crossref|openalex/i.test(s.id || s.name || ''); });
    var papersDown = paperSources.length > 0 && paperSources.every(function (s) { return s.status !== 'ok'; });
    papersEl.innerHTML = papers.length
      ? papers.map(row).join('')
      : '<li>' + esc(papersDown ? msg('papersfail') : msg('nopapers')) + '</li>';
    listEl.innerHTML = sources.map(sourceLine).join('');
    out.hidden = false;
  }

  function search() {
    if (busy) return;
    var words = input.value.trim();
    if (!words) { say(msg('needed'), 'warn'); return; }
    if (words.split(/\s+/).length < 2) { say(msg('short'), 'warn'); return; }
    busy = true;
    runBtn.disabled = true;
    say(msg('busy'), 'busy');
    fetch('/api/innovator/sources', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query: words }),
    }).then(function (r) { return r.json(); }).then(function (body) {
      if (!body || body.error) { say(body && body.message ? body.message : msg('fail'), 'error'); return; }
      render(body);
      say('', '');
    }).catch(function () { say(msg('fail'), 'error'); }).then(function () { busy = false; runBtn.disabled = false; });
  }

  runBtn.addEventListener('click', search);
})();
