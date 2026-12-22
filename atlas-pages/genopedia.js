'use strict';
/* RETIRED, and not loaded by any served page. The live GenoPedia route mounts
   atlas-genopedia/profile.mjs; this file is the older atlas-pages widget, kept
   only for the atlas-pages generator spec and its UI test. If you are about to
   change a protein view, change atlas-genopedia/profile.mjs: a fix made here
   reaches nobody.
   GenoPedia: search UniProt's human protein records and read one properly:
   what it does, where it sits, what it is involved in, its sequence, its
   structures and the papers behind it. The record text is UniProt's own. */
(function () {
  var t = window.atlasI18n() || {}, fmt = window.atlasFmt;
  function L(k, d) { return (t[k] == null || t[k] === '') ? d : t[k]; }
  var q = document.getElementById('gp-q'), run = document.getElementById('gp-run');
  if (!q || !run) return;
  var status = document.getElementById('gp-status'), list = document.getElementById('gp-results');
  var reviewedBtn = document.getElementById('gp-reviewed');
  var recentBox = document.getElementById('gp-recent');
  var rowsEl = document.getElementById('gp-rows');
  var cache = {}, ctrl = null;
  var RECENT = 'atlas.genopedia.recent.v1';
  function readRecent() {
    try { var v = JSON.parse(localStorage.getItem(RECENT) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; }
  }
  function remember(acc, name) {
    var list = readRecent().filter(function (x) { return x.acc !== acc; });
    list.unshift({ acc: acc, name: name });
    try { localStorage.setItem(RECENT, JSON.stringify(list.slice(0, 6))); } catch (e) {}
    paintRecent();
  }
  function paintRecent() {
    if (!recentBox) return;
    var list = readRecent();
    recentBox.innerHTML = '';
    recentBox.hidden = !list.length;
    if (!list.length) return;
    var lab = document.createElement('span');
    lab.className = 'hint';
    lab.textContent = L('recent', 'Recent') + ':';
    recentBox.appendChild(lab);
    list.forEach(function (x) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = x.acc;
      b.title = x.name || x.acc;
      b.addEventListener('click', function () { q.value = x.acc; openRecord(x.acc); });
      recentBox.appendChild(b);
    });
  }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function say(m, s) { status.textContent = m || ''; status.setAttribute('data-state', s || ''); }
  var FIELDS = 'accession,id,protein_name,gene_names,length,organism_name,reviewed';

  function textsOf(c) { return (c && (c.texts || [])).map(function (x) { return x.value; }).filter(Boolean).join(' '); }
  function comment(row, type) {
    var found = (row.comments || []).filter(function (c) { return (c.commentType || '').toUpperCase() === type; });
    return found.map(textsOf).filter(Boolean).join(' ');
  }
  function locList(row) {
    var out = [];
    (row.comments || []).forEach(function (c) {
      if ((c.commentType || '').toUpperCase() !== 'SUBCELLULAR LOCATION') return;
      (c.subcellularLocations || []).forEach(function (l) { if (l.location && l.location.value) out.push(l.location.value); });
    });
    return out;
  }
  function diseases(row) {
    var out = [];
    (row.comments || []).forEach(function (c) {
      if ((c.commentType || '').toUpperCase() !== 'DISEASE') return;
      if (c.disease && c.disease.diseaseId) out.push(c.disease.diseaseId);
    });
    return out;
  }
  function refs(row) {
    return (row.references || []).map(function (r) {
      var c = r.citation || {};
      var pm = '';
      (c.citationCrossReferences || []).forEach(function (x) { if (x.database === 'PubMed' && x.id) pm = x.id; });
      if (!pm) return null;
      return { pmid: pm, title: c.title || '', journal: c.journal || c.journalTitle || '', year: c.publicationDate || '' };
    }).filter(Boolean).slice(0, 6);
  }
  function structures(row) {
    var pdb = [], af = '';
    (row.uniProtKBCrossReferences || []).forEach(function (x) {
      if (x.database === 'PDB') pdb.push(x.id);
      if (x.database === 'AlphaFoldDB') af = x.id;
    });
    return { pdb: pdb.slice(0, 8), pdbCount: pdb.length, af: af };
  }
  function keywords(row) {
    return (row.keywords || []).map(function (k) { return k.name; }).filter(Boolean).slice(0, 12);
  }
  function seqText(seq) {
    var out = [];
    for (var i = 0; i < seq.length; i += 60) out.push(String(i + 1).padStart(6, ' ') + '  ' + seq.slice(i, i + 60));
    return out.join('\n');
  }
  function fasta(row) {
    var name = (row.proteinDescription && row.proteinDescription.recommendedName &&
      row.proteinDescription.recommendedName.fullName && row.proteinDescription.recommendedName.fullName.value) || row.uniProtkbId || row.primaryAccession;
    var seq = (row.sequence && row.sequence.value) || '';
    return '>' + (row.uniProtkbId || row.primaryAccession) + ' ' + name + ' OS=' + (row.organism && row.organism.scientificName || '') +
      ' OX=' + (row.organism && row.organism.taxonId || '') + '\n' + (seq.match(/.{1,60}/g) || []).join('\n') + '\n';
  }

  function section(label, body) {
    if (!body) return '';
    return '<div class="sect"><h5>' + esc(label) + '</h5>' + body + '</div>';
  }
  /* The record's own PubMed ids become links, so a reader can go straight to the paper. */
  function linkify(txt) {
    return esc(txt).replace(/PubMed:(\d+)/g, function (all, id) {
      return '<a class="textlink" href="https://pubmed.ncbi.nlm.nih.gov/' + id + '/" rel="noopener">PubMed:' + id + '</a>';
    });
  }
  function para(txt) { return txt ? '<p>' + linkify(txt) + '</p>' : ''; }

  function nameOf(row) {
    return (row.proteinDescription && row.proteinDescription.recommendedName &&
      row.proteinDescription.recommendedName.fullName && row.proteinDescription.recommendedName.fullName.value) || row.uniProtkbId || row.primaryAccession;
  }
  /* ---- compare two records field by field ---- */
  function shorten(txt, n) {
    if (!txt) return '';
    var s = String(txt).replace(/\s+/g, ' ').trim();
    var dot = s.indexOf('. ');
    if (dot > 40 && dot < n) s = s.slice(0, dot + 1);
    if (s.length > n) s = s.slice(0, n - 1).replace(/[,;: ]+$/, '') + '\u2026';
    return s;
  }
  function cmpCells(row) {
    var genes = (row.genes || []).map(function (g) { return g.geneName && g.geneName.value; }).filter(Boolean);
    var st = structures(row);
    var dis = diseases(row);
    var locs = locList(row);
    var mass = row.sequence && row.sequence.molWeight;
    return {
      name: nameOf(row),
      acc: row.primaryAccession,
      gene: genes.length ? genes.join(', ') : '',
      length: row.sequence && row.sequence.length ? fmt(L('length', '{n} aa'), { n: row.sequence.length }) : '',
      mass: mass ? fmt(L('cmp_da', '{n} Da'), { n: Math.round(mass).toLocaleString({ es: 'es-ES', de: 'de-DE', fr: 'fr-FR', ru: 'ru-RU', hi: 'hi-IN', 'zh-hans': 'zh-Hans-CN' }[document.documentElement.lang] || 'en-US') }) : '',
      status: /unreviewed/i.test(row.entryType || '') ? L('unreviewed', 'Unreviewed') : L('reviewed', 'Reviewed'),
      fn: shorten(comment(row, 'FUNCTION'), 130),
      loc: locs.length ? shorten(locs.slice(0, 2).join(' \u00b7 '), 140) : '',
      dis: dis.length ? shorten(dis.slice(0, 3).join(' \u00b7 '), 160) : '',
      str: (st.pdbCount ? fmt(L('cmp_pdb', '{n} PDB'), { n: st.pdbCount }) : '') + (st.af ? (st.pdbCount ? ' \u00b7 ' : '') + 'AlphaFold' : '')
    };
  }
  function compareHtml(a, b) {
    var A = cmpCells(a), B = cmpCells(b);
    var rows = [
      [L('cmp_gene', 'Gene'), A.gene, B.gene],
      [L('cmp_length', 'Length'), A.length, B.length],
      [L('cmp_mass', 'Molecular weight'), A.mass, B.mass],
      [L('cmp_status', 'Record'), A.status, B.status],
      [L('cmp_function', 'Function'), A.fn, B.fn],
      [L('cmp_location', 'Where it is found'), A.loc, B.loc],
      [L('cmp_disease', 'Linked diseases'), A.dis, B.dis],
      [L('cmp_struct', 'Known structures'), A.str, B.str]
    ];
    var html = '<div class="table-wrap" style="margin-top:10px"><table class="cmp"><thead><tr><th></th><th>' +
      '<span class="mono">' + esc(A.acc) + '</span><br><span class="sub">' + esc(shorten(A.name, 60)) + '</span></th><th>' +
      '<span class="mono">' + esc(B.acc) + '</span><br><span class="sub">' + esc(shorten(B.name, 60)) + '</span></th></tr></thead><tbody>';
    rows.forEach(function (r) {
      html += '<tr><th scope="row">' + esc(r[0]) + '</th><td>' + (r[1] ? esc(r[1]) : '\u2014') + '</td><td>' + (r[2] ? esc(r[2]) : '\u2014') + '</td></tr>';
    });
    html += '</tbody></table></div><p class="sub" style="margin-top:8px">' +
      esc(L('cmp_note', 'This compares the two records. It does not align their sequences.')) + '</p>';
    return html;
  }

  function readerHtml(row) {
    var name = (row.proteinDescription && row.proteinDescription.recommendedName &&
      row.proteinDescription.recommendedName.fullName && row.proteinDescription.recommendedName.fullName.value) || row.uniProtkbId || row.primaryAccession;
    var alt = ((row.proteinDescription && row.proteinDescription.alternativeNames) || [])
      .map(function (a) { return a.fullName && a.fullName.value; }).filter(Boolean).slice(0, 3);
    var genes = (row.genes || []).map(function (g) { return g.geneName && g.geneName.value; }).filter(Boolean);
    var seq = (row.sequence && row.sequence.value) || '';
    var st = structures(row), kw = keywords(row), pm = refs(row);
    var html = '<div class="gp-read">';
    html += '<div class="gp-head"><p class="rt" style="margin:0">' + esc(name) + '</p>' +
      '<div class="rm"><span class="mono">' + esc(row.primaryAccession) + '</span>' +
      (row.uniProtkbId ? '<span class="sep">·</span><span class="mono">' + esc(row.uniProtkbId) + '</span>' : '') +
      (genes.length ? '<span class="sep">·</span><span>' + esc(L('genes', 'Gene')) + ' ' + esc(genes.join(', ')) + '</span>' : '') +
      (seq ? '<span class="sep">·</span><span>' + esc(fmt(L('length', '{n} aa'), { n: seq.length })) + '</span>' : '') +
      '<span class="sep">·</span><span>' + esc(row.organism && row.organism.scientificName || '') + '</span>' +
      '<span class="sep">·</span><span class="tag">' + esc(/unreviewed/i.test(row.entryType || '') ? L('unreviewed', 'Unreviewed') : L('reviewed', 'Reviewed')) + '</span></div>' +
      (alt.length ? '<p class="sub" style="margin:6px 0 0">' + esc(alt.join(' · ')) + '</p>' : '') + '</div>';
    html += section(L('function', 'Function'), para(comment(row, 'FUNCTION')));
    html += section(L('subunit', 'Works with'), para(comment(row, 'SUBUNIT')));
    html += section(L('location', 'Where it is found'), para(locList(row).join(' · ')));
    html += section(L('disease', 'Involved in'), para(diseases(row).join(' · ')));
    html += section(L('tissue', 'Where it is expressed'), para(comment(row, 'TISSUE SPECIFICITY')));
    html += section(L('cofactor', 'Needs to work'), para(comment(row, 'COFACTOR')));
    html += section(L('induction', 'Switched on by'), para(comment(row, 'INDUCTION')));
    html += section(L('ptm', 'Modified by'), para(comment(row, 'PTM')));
    html += section(L('similarity', 'Family'), para(comment(row, 'SIMILARITY')));
    html += section(L('caution', 'Note from UniProt'), para(comment(row, 'CAUTION')));
    html += section(L('keywords', 'Keywords'), kw.length ? '<div class="kw">' + kw.map(function (k) { return '<span>' + esc(k) + '</span>'; }).join('') + '</div>' : '');
    if (seq) {
      html += '<div class="sect"><h5>' + esc(L('sequence', 'Sequence')) + ' <span class="mono">(' + seq.length + ')</span></h5>' +
        '<pre class="seq" aria-label="' + esc(L('sequence', 'Sequence')) + '">' + esc(seqText(seq)) + '</pre>' +
        '<div class="actions" style="margin-top:10px">' +
        '<button class="btn ghost small" type="button" data-act="copyseq">' + esc(L('copyseq', 'Copy sequence')) + '</button>' +
        '<button class="btn ghost small" type="button" data-act="fasta">' + esc(L('fasta', 'Download FASTA')) + '</button></div></div>';
    }
    if (st.pdbCount || st.af) {
      html += section(L('structures', 'Structures'),
        (st.pdbCount ? '<p>' + st.pdb.map(function (id) {
          return '<a class="textlink" href="https://www.rcsb.org/structure/' + encodeURIComponent(id) + '" rel="noopener">' + esc(id) + '</a>';
        }).join(' · ') + (st.pdbCount > st.pdb.length ? ' · ' + fmt(L('more', '+{n} more'), { n: st.pdbCount - st.pdb.length }) : '') + '</p>' : '') +
        (st.af ? '<p><a class="textlink" href="https://alphafold.ebi.ac.uk/entry/' + encodeURIComponent(st.af) + '" rel="noopener">AlphaFold ' + esc(st.af) + '</a></p>' : ''));
    }
    if (pm.length) {
      html += '<div class="sect"><h5>' + esc(L('refs', 'Key references')) + '</h5><ol class="reflist">' + pm.map(function (r) {
        return '<li><a class="textlink" href="https://pubmed.ncbi.nlm.nih.gov/' + encodeURIComponent(r.pmid) + '/" rel="noopener">' +
          esc(r.title || 'PMID ' + r.pmid) + '</a>' + (r.journal ? ' <span class="mono">' + esc(r.journal) + (r.year ? ' · ' + esc(r.year) : '') + '</span>' : '') + '</li>';
      }).join('') + '</ol></div>';
    }
    if (html.indexOf('class="sect"') === -1) html += '<p class="sub" style="margin-top:10px">' + esc(L('nofield', 'Not stated in the record')) + '</p>';
    html += '<p class="sub" style="margin-top:12px">' + esc(L('note_english', 'Record text is UniProt’s own English text.')) + '</p>';
    html += '<div class="actions" style="margin-top:10px"><a class="btn ghost small" rel="noopener" href="https://www.uniprot.org/uniprotkb/' +
      encodeURIComponent(row.primaryAccession) + '/entry">' + esc(L('open', 'Open entry')) + ' ↗</a>' +
      '<button class="btn ghost small" type="button" data-act="copyrec">' + esc(L('copyrec', 'Copy record')) + '</button></div>';
    html += '<div class="sect"><h5>' + esc(L('cmp_title', 'Compare with another record')) + '</h5>' +
      '<div style="display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap;margin-top:6px">' +
      '<div class="field" style="margin:0;flex:1 1 10em"><label for="gp-cmp-' + esc(row.primaryAccession) + '">' + esc(L('cmp_label', 'Accession')) + '</label>' +
      '<input class="gp-cmp-acc" id="gp-cmp-' + esc(row.primaryAccession) + '" type="text" autocomplete="off" placeholder="P69905"></div>' +
      '<button class="btn ghost small gp-cmp-run" type="button">' + esc(L('cmp_go', 'Compare')) + '</button></div>' +
      '<div class="gp-cmp-out" aria-live="polite"></div></div>';
    html += '</div>';
    return html;
  }

  function recordText(row) {
    var name = nameOf(row);
    var genes = (row.genes || []).map(function (g) { return g.geneName && g.geneName.value; }).filter(Boolean);
    var seq = (row.sequence && row.sequence.value) || '';
    var st = structures(row), pm = refs(row);
    var lines = [];
    lines.push(name + ' (' + row.primaryAccession + (row.uniProtkbId ? ' · ' + row.uniProtkbId : '') + ')');
    lines.push([genes.length ? L('genes', 'Gene') + ' ' + genes.join(', ') : '',
                row.organism && row.organism.scientificName || '',
                seq ? seq.length + ' aa' : ''].filter(Boolean).join(' · '));
    var fn = comment(row, 'FUNCTION');
    if (fn) lines.push('', L('function', 'Function') + ': ' + fn);
    var loc = locList(row);
    if (loc.length) lines.push('', L('location', 'Where it is found') + ': ' + loc.join(' · '));
    var dis = diseases(row);
    if (dis.length) lines.push('', L('disease', 'Involved in') + ': ' + dis.join(' · '));
    if (st.pdbCount || st.af) lines.push('', L('structures', 'Structures') + ': ' + st.pdb.join(', ') +
      (st.pdbCount > st.pdb.length ? ' (+' + (st.pdbCount - st.pdb.length) + ')' : '') + (st.af ? ' · AlphaFold ' + st.af : ''));
    if (pm.length) lines.push('', L('refs', 'Key references') + ': ' + pm.map(function (r) { return 'PMID ' + r.pmid; }).join(', '));
    lines.push('', 'UniProt ' + row.primaryAccession + ' · ' + L('read_on', 'read') + ' ' + new Date().toISOString().slice(0, 10));
    return lines.join('\n');
  }
  function wireReader(holder, row) {
    Array.prototype.forEach.call(holder.querySelectorAll('[data-act]'), function (b) {
      b.addEventListener('click', function () {
        var act = b.getAttribute('data-act');
        var seq = (row.sequence && row.sequence.value) || '';
        if (act === 'copyseq') window.atlasCopy(seq, function () { b.textContent = L('copied', 'Sequence copied.'); },
          function () { b.textContent = L('copyfail', 'Copy failed.'); });
        if (act === 'copyrec') window.atlasCopy(recordText(row), function () { b.textContent = L('rec_copied', 'Record copied.'); },
          function () { b.textContent = L('copyfail', 'Copy failed.'); });
        if (act === 'fasta') {
          var blob = new Blob([fasta(row)], { type: 'text/plain;charset=utf-8' });
          var a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = (row.uniProtkbId || row.primaryAccession) + '.fasta';
          document.body.appendChild(a); a.click(); document.body.removeChild(a);
          setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
          b.textContent = L('fastadone', 'FASTA downloaded.');
        }
      });
    });
    var cmpRun = holder.querySelector('.gp-cmp-run');
    if (cmpRun) cmpRun.addEventListener('click', function () {
      var inp = holder.querySelector('.gp-cmp-acc'), out = holder.querySelector('.gp-cmp-out');
      var acc = (inp.value || '').trim().toUpperCase();
      if (!acc) { out.innerHTML = '<p class="sub" style="margin-top:8px">' + esc(L('cmp_need', 'Type an accession to compare with.')) + '</p>'; inp.focus(); return; }
      out.innerHTML = '<p class="sub" style="margin-top:8px">' + esc(L('detail', 'Loading the record...')) + '</p>';
      fetch('https://rest.uniprot.org/uniprotkb/' + encodeURIComponent(acc) + '.json', { headers: { Accept: 'application/json' } })
        .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
        .then(function (other) { out.innerHTML = compareHtml(row, other); })
        .catch(function () { out.innerHTML = '<p class="sub" style="margin-top:8px;color:var(--danger)">' + esc(L('cmp_fail', 'That record did not load.')) + '</p>'; });
    });
  }

  function load(acc, holder, btn) {
    holder.hidden = false;
    if (cache[acc]) { holder.innerHTML = readerHtml(cache[acc]); wireReader(holder, cache[acc]); return; }
    holder.innerHTML = '<p class="sub" style="margin-top:10px">' + esc(L('detail', 'Loading the record…')) + '</p>';
    fetch('https://rest.uniprot.org/uniprotkb/' + encodeURIComponent(acc) + '.json', { headers: { Accept: 'application/json' } })
      .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
      .then(function (row) { cache[acc] = row; holder.innerHTML = readerHtml(row); wireReader(holder, row); remember(acc, nameOf(row)); })
      .catch(function () {
        holder.innerHTML = '<p class="sub" style="margin-top:10px;color:var(--danger)">' + esc(L('detailfail', 'The record did not load. Open the entry on uniprot.org.')) +
          '</p><div class="actions" style="margin-top:8px"><button class="btn ghost small" type="button">' + esc(L('retry', 'Try again')) + '</button></div>';
        var again = holder.querySelector('button');
        if (again) again.addEventListener('click', function () { delete cache[acc]; load(acc, holder, btn); });
      });
  }

  function toggle(li, acc, btn) {
    var holder = li.querySelector('.gp-detail');
    /* An open record replaces its own summary line, so the name and the
       accession are not printed twice on a phone. */
    if (holder && !holder.hidden) { holder.hidden = true; li.classList.remove('open'); btn.textContent = L('detailShow', 'Read record'); return; }
    li.classList.add('open');
    if (!holder) { holder = document.createElement('div'); holder.className = 'gp-detail'; li.appendChild(holder); }
    btn.textContent = L('close', 'Close');
    load(acc, holder, btn);
  }

  function rowOf(x) {
    var name = (x.proteinDescription && x.proteinDescription.recommendedName &&
      x.proteinDescription.recommendedName.fullName && x.proteinDescription.recommendedName.fullName.value) || x.uniProtkbId || x.primaryAccession;
    var genes = (x.genes || []).map(function (g) { return g.geneName && g.geneName.value; }).filter(Boolean).slice(0, 3).join(', ');
    var reviewed = x.entryType && /reviewed/i.test(x.entryType) && !/unreviewed/i.test(x.entryType);
    var li = document.createElement('li');
    li.innerHTML = '<p class="rt">' + esc(name) + '</p>' +
      '<div class="rm"><span class="mono">' + esc(x.primaryAccession) + '</span>' +
      (genes ? '<span class="sep">·</span><span>' + esc(L('genes', 'Gene')) + ' ' + esc(genes) + '</span>' : '') +
      (x.sequence && x.sequence.length ? '<span class="sep">·</span><span>' + esc(fmt(L('length', '{n} aa'), { n: x.sequence.length })) + '</span>' : '') +
      '<span class="sep">·</span><span>' + esc(x.organism && x.organism.scientificName || '') + '</span>' +
      '<span class="sep">·</span><span class="tag">' + esc(reviewed ? L('reviewed', 'Reviewed') : L('unreviewed', 'Unreviewed')) + '</span></div>';
    var acts = document.createElement('div'); acts.className = 'acts';
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'btn ghost small'; b.textContent = L('detailShow', 'Read record');
    b.addEventListener('click', function () { toggle(li, x.primaryAccession, b); });
    acts.appendChild(b); li.appendChild(acts);
    list.appendChild(li);
  }

  function openRecord(acc) {
    list.innerHTML = '';
    say(L('detail', 'Loading the record…'));
    fetch('https://rest.uniprot.org/uniprotkb/' + encodeURIComponent(acc) + '.json', { headers: { Accept: 'application/json' } })
      .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
      .then(function (row) {
        cache[acc] = row;
        remember(acc, nameOf(row));
        rowOf(row);
        var li = list.querySelector('li'), btn = li && li.querySelector('.acts button');
        if (btn) {
          var holder = document.createElement('div'); holder.className = 'gp-detail'; li.appendChild(holder);
          btn.textContent = L('close', 'Close'); load(acc, holder, btn);
        }
        say(fmt(L('results', '{n} human records'), { n: 1 }), 'ok');
      })
      .catch(function () { say(L('failed', 'UniProt did not answer.'), 'error'); });
  }

  function search() {
    var term = (q.value || '').trim();
    if (!term) { say(L('need', 'Type a protein or gene first.'), 'error'); q.focus(); return; }
    if (/^[A-Z0-9]{6,10}$/.test(term.toUpperCase()) && /[0-9]/.test(term) && /^[OPQ][0-9][A-Z0-9]{3}[0-9]$|^[A-NR-Z][0-9]([A-Z][A-Z0-9]{2}[0-9]){1,2}$/.test(term.toUpperCase())) {
      openRecord(term.toUpperCase()); return;
    }
    var onlyReviewed = !reviewedBtn || reviewedBtn.getAttribute('aria-pressed') === 'true';
    var safe = term.replace(/["\\]/g, ' ').replace(/\s+/g, ' ').trim();
    var query = '(' + safe + ') AND organism_id:9606' + (onlyReviewed ? ' AND reviewed:true' : '');
    var url = 'https://rest.uniprot.org/uniprotkb/search?query=' + encodeURIComponent(query) +
      '&format=json&size=' + (rowsEl ? rowsEl.value : '10') + '&fields=' + FIELDS;
    say(L('searching', 'Searching UniProt…'));
    run.disabled = true; list.innerHTML = '';
    if (ctrl) ctrl.abort();
    ctrl = window.AbortController ? new AbortController() : null;
    fetch(url, { headers: { Accept: 'application/json' }, signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
      .then(function (data) {
        var rows = (data && data.results) || [];
        if (!rows.length) {
          var arabic = /[\u0600-\u06FF]/.test(term);
          say(arabic ? L('none_ar', 'UniProt records are written in English. Try the English protein name, the gene symbol, or an accession such as P04637.')
            : L('none', 'No human records matched.'), 'error');
          return;
        }
        rows.forEach(rowOf);
        say(fmt(L('results', '{n} human records'), { n: rows.length }), 'ok');
      })
      .catch(function (err) {
        if (err && err.name === 'AbortError') return;
        say(navigator.onLine === false ? L('offline', 'No connection. UniProt needs the network.') : L('failed', 'UniProt did not answer. Check the connection and try again.'), 'error');
      })
      .then(function () { run.disabled = false; });
  }

  if (rowsEl) rowsEl.addEventListener('change', function () { if (q.value) search(); });
  run.addEventListener('click', search);
  q.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); search(); } });
  if (reviewedBtn) reviewedBtn.addEventListener('click', function () {
    var on = reviewedBtn.getAttribute('aria-pressed') === 'true';
    reviewedBtn.setAttribute('aria-pressed', String(!on));
    reviewedBtn.textContent = !on ? L('reviewed_only', 'Reviewed only') : L('all_records', 'Including unreviewed');
    if (q.value) search();
  });
  paintRecent();
  Array.prototype.forEach.call(document.querySelectorAll('#gp-examples button'), function (b) {
    b.addEventListener('click', function () { q.value = b.getAttribute('data-q'); search(); });
  });
})();
