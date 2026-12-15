'use strict';
(function () {
  var t = window.atlasI18n(), fmt = window.atlasFmt;
  var q = document.getElementById('gp-q'), run = document.getElementById('gp-run');
  var status = document.getElementById('gp-status'), list = document.getElementById('gp-results');
  if (!q || !run) return;
  var cache = {};
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function setStatus(m, s) { status.textContent = m || ''; status.setAttribute('data-state', s || ''); }
  var FIELDS = 'accession,id,protein_name,gene_names,length,organism_name,reviewed';

  function comment(row, type) {
    var list = (row.comments || []).filter(function (c) { return (c.commentType || '').toUpperCase() === type; });
    if (!list.length) return '';
    var texts = (list[0].texts || []).map(function (x) { return x.value; }).filter(Boolean);
    return texts.join(' ');
  }
  function locations(row) {
    var c = (row.comments || []).filter(function (x) { return (x.commentType || '').toUpperCase() === 'SUBCELLULAR LOCATION'; })[0];
    if (!c || !c.subcellularLocations) return '';
    return c.subcellularLocations.map(function (l) { return l.location && l.location.value; }).filter(Boolean).join(', ');
  }
  function diseases(row) {
    var c = (row.comments || []).filter(function (x) { return (x.commentType || '').toUpperCase() === 'DISEASE'; })[0];
    if (!c || !c.disease) return '';
    return c.disease.diseaseId || '';
  }
  function pubmed(row) {
    var ids = [];
    (row.references || []).forEach(function (r) {
      if (r.citation && r.citation.id && r.citation.idType === 'PubMed') ids.push(r.citation.id);
    });
    return ids.slice(0, 4);
  }

  function detailHtml(row) {
    var parts = [];
    function block(label, text) {
      if (!text) return;
      parts.push('<dt>' + esc(label) + '</dt><dd>' + esc(text.length > 420 ? text.slice(0, 420) + '…' : text) + '</dd>');
    }
    block(t.function, comment(row, 'FUNCTION'));
    block(t.disease, diseases(row));
    block(t.location, locations(row));
    var seq = row.sequence && row.sequence.value ? row.sequence.value : '';
    if (seq) block(t.sequence, seq.slice(0, 90) + (seq.length > 90 ? '…' : '') + '  (' + seq.length + ')');
    var pm = pubmed(row);
    var html = '<dl class="kv" style="margin-top:10px">' + parts.join('') + '</dl>';
    if (pm.length) {
      html += '<p class="sub" style="margin-top:8px">' + esc(t.refs) + ': ' + pm.map(function (id) {
        return '<a class="textlink" href="https://pubmed.ncbi.nlm.nih.gov/' + encodeURIComponent(id) + '/" rel="noopener">PMID ' + esc(id) + '</a>';
      }).join(' · ') + '</p>';
    }
    if (!parts.length && !pm.length) html = '<p class="sub" style="margin-top:10px">' + esc(t.nofield) + '</p>';
    return html;
  }

  function toggle(li, acc, btn) {
    var holder = li.querySelector('.gp-detail');
    if (holder && !holder.hidden) { holder.hidden = true; btn.textContent = t.detailShow || 'Show record'; return; }
    if (!holder) {
      holder = document.createElement('div');
      holder.className = 'gp-detail';
      holder.innerHTML = '<p class="sub" style="margin-top:10px">' + esc(t.detail) + '</p>';
      li.appendChild(holder);
    }
    holder.hidden = false;
    btn.textContent = t.close;
    if (cache[acc]) { holder.innerHTML = detailHtml(cache[acc]); return; }
    fetch('https://rest.uniprot.org/uniprotkb/' + encodeURIComponent(acc) + '.json', { headers: { Accept: 'application/json' } })
      .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
      .then(function (row) { cache[acc] = row; holder.innerHTML = detailHtml(row); })
      .catch(function () { holder.innerHTML = '<p class="sub" style="margin-top:10px;color:var(--danger)">' + esc(t.detailfail) + '</p>'; });
  }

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
          '<span class="sep">·</span><span class="tag">' + (reviewed ? t.reviewed : t.unreviewed) + '</span></div>';
        var acts = document.createElement('div'); acts.className = 'acts';
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'btn ghost small'; b.textContent = t.detailShow || 'Show record';
        b.addEventListener('click', function () { toggle(li, row.primaryAccession, b); });
        var a = document.createElement('a');
        a.className = 'btn ghost small'; a.rel = 'noopener'; a.textContent = t.open + ' ↗';
        a.href = 'https://www.uniprot.org/uniprotkb/' + encodeURIComponent(row.primaryAccession) + '/entry';
        acts.appendChild(b); acts.appendChild(a); li.appendChild(acts);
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
