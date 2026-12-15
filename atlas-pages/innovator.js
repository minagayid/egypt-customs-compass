'use strict';
(function () {
  var t = window.atlasI18n(), fmt = window.atlasFmt;
  var q = document.getElementById('iv-q'), cut = document.getElementById('iv-cut');
  var run = document.getElementById('iv-run'), clear = document.getElementById('iv-clear');
  var status = document.getElementById('iv-status'), list = document.getElementById('iv-results');
  var box = document.getElementById('iv-dossier'), text = document.getElementById('iv-dossier-text');
  var copy = document.getElementById('iv-copy'), empty = document.getElementById('iv-empty');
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
    var author = (row.author && row.author[0] && (row.author[0].family || row.author[0].name)) || '';
    return { title: title, doi: row.DOI || '', year: y, iso: iso, journal: journal, author: author, type: row.type || '' };
  }

  function render() {
    list.innerHTML = '';
    papers.forEach(function (p) {
      var li = document.createElement('li');
      var has = dossier.some(function (d) { return d.doi === p.doi; });
      li.innerHTML = '<p class="rt">' + esc(p.title) + '</p>' +
        '<div class="rm">' + (p.author ? '<span>' + esc(p.author) + '</span><span class="sep">·</span>' : '') +
        (p.journal ? '<span>' + esc(p.journal) + '</span><span class="sep">·</span>' : '') +
        (p.year ? '<span>' + esc(p.year) + '</span>' : '') +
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

  function paintDossier() {
    if (!dossier.length) { box.hidden = true; return; }
    box.hidden = false;
    var lines = dossier.map(function (p, i) {
      return (i + 1) + '. ' + p.title + '\n   ' + [p.author, p.journal, p.year].filter(Boolean).join(' · ') +
        (p.doi ? '\n   https://doi.org/' + p.doi : '');
    });
    text.textContent = lines.join('\n\n');
    dstatus.textContent = fmt(t.count, { n: dossier.length });
  }

  function search() {
    var term = (q.value || '').trim();
    if (!term) { setStatus(t.need, 'error'); q.focus(); return; }
    var cutoff = cut.value || '';
    setStatus(t.searching);
    run.disabled = true;
    var url = 'https://api.crossref.org/works?rows=20&sort=published&order=desc&select=DOI,title,container-title,issued,author,type&query.bibliographic=' + encodeURIComponent(term);
    fetch(url, { headers: { Accept: 'application/json' } }).then(function (r) {
      if (!r.ok) throw new Error('http ' + r.status);
      return r.json();
    }).then(function (data) {
      var items = (data && data.message && data.message.items) || [];
      papers = items.map(parse).filter(Boolean).filter(function (p) {
        return !cutoff || (p.iso && p.iso.slice(0, 10) <= cutoff);
      });
      render();
      if (!papers.length) setStatus(t.none, 'error');
      else setStatus(fmt(t.results, { n: papers.length }) + (cutoff ? ' · ' + fmt(t.cutoff, { d: cutoff }) : ''), 'ok');
    }).catch(function () { setStatus(t.failed, 'error'); }).then(function () { run.disabled = false; });
  }

  if (!q || !run) return;
  run.addEventListener('click', search);
  q.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); search(); } });
  cut.addEventListener('change', function () { if (papers.length) search(); });
  clear.addEventListener('click', function () {
    q.value = ''; cut.value = ''; papers = []; list.innerHTML = ''; setStatus(''); q.focus();
  });
  Array.prototype.forEach.call(document.querySelectorAll('#iv-examples button'), function (b) {
    b.addEventListener('click', function () { q.value = b.getAttribute('data-q'); search(); });
  });
  copy.addEventListener('click', function () {
    window.atlasCopy(text.textContent, function () { dstatus.textContent = t.copy; }, function () { dstatus.textContent = t.copyfail; });
  });
  empty.addEventListener('click', function () { dossier = []; save(); box.hidden = true; render(); });
  paintDossier();
})();
