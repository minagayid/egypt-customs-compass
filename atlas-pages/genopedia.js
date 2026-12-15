'use strict';
(function () {
  var t = window.atlasI18n(), fmt = window.atlasFmt;
  var q = document.getElementById('gp-q'), run = document.getElementById('gp-run');
  var status = document.getElementById('gp-status'), list = document.getElementById('gp-results');
  if (!q || !run) return;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function setStatus(m, s) { status.textContent = m || ''; status.setAttribute('data-state', s || ''); }
  var FIELDS = 'accession,id,protein_name,gene_names,length,organism_name,reviewed';

  function search() {
    var term = (q.value || '').trim();
    if (!term) { setStatus(t.need, 'error'); q.focus(); return; }
    setStatus(t.searching); run.disabled = true; list.innerHTML = '';
    var query = '(' + term + ') AND organism_id:9606';
    var url = 'https://rest.uniprot.org/uniprotkb/search?query=' + encodeURIComponent(query) +
      '&format=json&size=10&fields=' + FIELDS;
    fetch(url, { headers: { Accept: 'application/json' } }).then(function (r) {
      if (!r.ok) throw new Error('http ' + r.status);
      return r.json();
    }).then(function (data) {
      var rows = (data && data.results) || [];
      if (!rows.length) { setStatus(t.none, 'error'); return; }
      rows.forEach(function (row) {
        var name = (row.proteinDescription && row.proteinDescription.recommendedName &&
          row.proteinDescription.recommendedName.fullName && row.proteinDescription.recommendedName.fullName.value) || row.uniProtkbId || row.primaryAccession;
        var genes = (row.genes || []).map(function (g) { return g.geneName && g.geneName.value; }).filter(Boolean).slice(0, 3).join(', ');
        var reviewed = row.entryType && /reviewed/i.test(row.entryType) && !/unreviewed/i.test(row.entryType);
        var li = document.createElement('li');
        li.innerHTML = '<p class="rt">' + esc(name) + '</p>' +
          '<div class="rm"><span class="mono">' + esc(row.primaryAccession) + '</span>' +
          (genes ? '<span class="sep">·</span><span>' + t.genes + ' ' + esc(genes) + '</span>' : '') +
          (row.sequence && row.sequence.length ? '<span class="sep">·</span><span>' + fmt(t.length, { n: row.sequence.length }) + '</span>' : '') +
          '<span class="sep">·</span><span>' + esc(row.organism && row.organism.scientificName || '') + '</span>' +
          '<span class="sep">·</span><span class="tag">' + (reviewed ? t.reviewed : t.unreviewed) + '</span></div>' +
          '<div class="acts"><a class="btn ghost small" href="https://www.uniprot.org/uniprotkb/' + encodeURIComponent(row.primaryAccession) +
          '/entry" rel="noopener">' + t.open + ' ↗</a></div>';
        list.appendChild(li);
      });
      setStatus(fmt(t.results, { n: rows.length }), 'ok');
    }).catch(function () { setStatus(t.failed, 'error'); }).then(function () { run.disabled = false; });
  }

  run.addEventListener('click', search);
  q.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); search(); } });
  Array.prototype.forEach.call(document.querySelectorAll('#gp-examples button'), function (b) {
    b.addEventListener('click', function () { q.value = b.getAttribute('data-q'); search(); });
  });
})();
