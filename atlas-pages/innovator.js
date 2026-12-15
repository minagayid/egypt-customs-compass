'use strict';
(function () {
  var t = window.atlasI18n(), fmt = window.atlasFmt;
  var q = document.getElementById('iv-q'), cut = document.getElementById('iv-cut');
  var mode = document.getElementById('iv-mode');
  var run = document.getElementById('iv-run'), clear = document.getElementById('iv-clear');
  var status = document.getElementById('iv-status'), list = document.getElementById('iv-results');
  var box = document.getElementById('iv-dossier'), text = document.getElementById('iv-dossier-text');
  var copy = document.getElementById('iv-copy'), empty = document.getElementById('iv-empty');
  var download = document.getElementById('iv-download');
  var dstatus = document.getElementById('iv-dossier-status');
  var STORE = 'atlas.innovator.dossier.v1';
  var papers = [], dossier = read();

  function read() { try { var v = JSON.parse(localStorage.getItem(STORE) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
  function save() { try { localStorage.setItem(STORE, JSON.stringify(dossier)); } catch (e) {} }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function setStatus(msg, state) { status.textContent = msg || ''; status.setAttribute('data-state', state || ''); }
  function doiUrl(doi) { return doi ? 'https://doi.org/' + doi.split('/').map(encodeURIComponent).join('/') : ''; }

  function parse(row) {
    var title = (row.title && row.title[0] || '').replace(/\s+/g, ' ').trim();
    if (!title) return null;
    var parts = row.issued && row.issued['date-parts'] && row.issued['date-parts'][0];
    var y = parts && parts[0] ? String(parts[0]) : '';
    var iso = parts && parts[0] ? parts.map(function (p, i) { return String(p).padStart(i === 0 ? 4 : 2, '0'); }).join('-') : '';
    var journal = (row['container-title'] && row['container-title'][0] || '').trim();
    var authors = (row.author || []).map(function (a) { return a.family || a.name; }).filter(Boolean);
    return { title: title, doi: row.DOI || '', year: y, iso: iso, journal: journal,
             author: authors[0] || '', authors: authors.length, type: row.type || '' };
  }

  function render() {
    list.innerHTML = '';
    papers.forEach(function (p) {
      var li = document.createElement('li');
      var has = dossier.some(function (d) { return d.doi === p.doi; });
      li.innerHTML = '<p class="rt">' + esc(p.title) + '</p>' +
        '<div class="rm">' + (p.author ? '<span>' + esc(p.author) + (p.authors > 1 ? ' +' + (p.authors - 1) : '') + '</span><span class="sep">·</span>' : '') +
        (p.journal ? '<span>' + esc(p.journal) + '</span><span class="sep">·</span>' : '') +
        (p.year ? '<span>' + esc(p.year) + '</span>' : '') +
        (p.type ? '<span class="sep">·</span><span>' + esc(p.type) + '</span>' : '') +
        (p.doi ? '<span class="sep">·</span><a href="' + doiUrl(p.doi) + '" rel="noopener">' + esc(p.doi) + '</a>' : '') + '</div>';
      var acts = document.createElement('div'); acts.className = 'acts';
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'btn ghost small'; b.textContent = has ? t.added : t.attach;
      b.disabled = has;
      b.addEventListener('click', function () {
        dossier.push(p); save(); b.textContent = t.added; b.disabled = true; paintDossier();
      });
      acts.appendChild(b); li.appendChild(acts); list.appendChild(li);
    });
  }

  function dossierText() {
    var head = 'Atlas Workbench · Innovator dossier · ' + new Date().toISOString().slice(0, 10);
    var body = dossier.map(function (p, i) {
      return (i + 1) + '. ' + p.title + '\n   ' + [p.author, p.journal, p.year].filter(Boolean).join(' · ') +
        (p.doi ? '\n   https://doi.org/' + p.doi : '');
    });
    return [head, '', body.join('\n\n'), '', 'Records from the Crossref public API (api.crossref.org).'].join('\n');
  }

  function paintDossier() {
    if (!dossier.length) { box.hidden = true; return; }
    box.hidden = false;
    text.textContent = dossierText();
    dstatus.textContent = fmt(t.count, { n: dossier.length });
  }

  function search() {
    var term = (q.value || '').trim();
    if (!term) { setStatus(t.need, 'error'); q.focus(); return; }
    var cutoff = cut.value || '';
    setStatus(t.searching);
    run.disabled = true;
    var field = mode && mode.value === 'title' ? 'query.title' : 'query.bibliographic';
    var url = 'https://api.crossref.org/works?rows=20&sort=published&order=desc' +
      '&select=DOI,title,container-title,issued,author,type' +
      '&' + field + '=' + encodeURIComponent(term) +
      (cutoff ? '&filter=until-pub-date:' + cutoff : '');
    var started = performance.now();
    fetch(url, { headers: { Accept: 'application/json' } }).then(function (r) {
      if (!r.ok) throw new Error('http ' + r.status);
      return r.json();
    }).then(function (data) {
      var took = Math.round(performance.now() - started);
      var items = (data && data.message && data.message.items) || [];
      papers = items.map(parse).filter(Boolean).filter(function (p) {
        return !cutoff || (p.iso && p.iso.slice(0, 10) <= cutoff);
      });
      render();
      if (!papers.length) setStatus(t.none, 'error');
      else setStatus(fmt(t.results, { n: papers.length }) + ' · ' + fmt(t.took, { n: took }) +
        (cutoff ? ' · ' + fmt(t.cutoff, { d: cutoff }) : ''), 'ok');
    }).catch(function () { setStatus(t.failed, 'error'); }).then(function () { run.disabled = false; });
  }

  if (!q || !run) return;
  run.addEventListener('click', search);
  q.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); search(); } });
  cut.addEventListener('change', function () { if (q.value) search(); });
  if (mode) mode.addEventListener('change', function () { if (q.value) search(); });
  clear.addEventListener('click', function () {
    q.value = ''; cut.value = ''; papers = []; list.innerHTML = ''; setStatus(''); q.focus();
  });
  Array.prototype.forEach.call(document.querySelectorAll('#iv-examples button'), function (b) {
    b.addEventListener('click', function () { q.value = b.getAttribute('data-q'); search(); });
  });
  copy.addEventListener('click', function () {
    window.atlasCopy(dossierText(), function () { dstatus.textContent = t.copy; }, function () { dstatus.textContent = t.copyfail; });
  });
  if (download) download.addEventListener('click', function () {
    var blob = new Blob([dossierText()], { type: 'text/plain;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = t.downloadname || 'dossier.txt';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    dstatus.textContent = t.download;
  });
  empty.addEventListener('click', function () { dossier = []; save(); box.hidden = true; render(); });
  paintDossier();
})();
