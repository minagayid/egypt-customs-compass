'use strict';
/* Innovator: one box, as much of the field as the free registers will return,
   and a concept step built from the records a person ticks.

   Search goes through this site's own /api/innovator/papers, which asks Crossref
   and OpenAlex and returns each one's own match count and its own status. A
   source that failed keeps a failed line: it never becomes "no results".
   A separate, explicit topic action uses the bounded patent metadata service when configured.

   The concept step posts the ticked records to /api/innovator/concepts, which
   reads their full text where a free open-access copy exists and returns three
   to five concepts. Every concept shows what it was built from, and the
   schematic is labelled illustrative: it is not a manufacturing drawing. */
/* Consent is for this exact disclosure version and this page visit. A previous
   Boolean or a previous page's tick is never permission for a new disclosure.
   The UI gate is not a server authorization boundary. */
var innovatorDisclosureConsent = (function () {
  var KEY = 'atlas.innovator.consent.v2', VERSION = 'disclosure-v2';
  var accepted = false, generation = 0;
  function current() {
    if (!accepted) return false;
    var ok = false;
    try { ok = sessionStorage.getItem(KEY) === VERSION; } catch (e) {}
    if (!ok) { accepted = false; generation += 1; }
    return ok;
  }
  function choose(event, checked, disclosureVersion) {
    if (!event || event.isTrusted !== true) return current();
    generation += 1;
    accepted = false;
    try {
      sessionStorage.removeItem('atlas.innovator.consent');
      if (checked === true && disclosureVersion === VERSION) {
        sessionStorage.setItem(KEY, VERSION);
        accepted = sessionStorage.getItem(KEY) === VERSION;
      } else sessionStorage.removeItem(KEY);
    } catch (e) {}
    return current();
  }
  function capture() { return current() ? generation : null; }
  function valid(ticket) { return current() && ticket !== null && ticket === generation; }
  function notice(stopped) {
    var lang = (document.documentElement.lang || 'en').toLowerCase();
    var texts = {
      en: ['This request was not sent. Read the disclosure and tick the box again.', 'Consent changed. No further image request will be sent; the labelled schematic remains.'],
      ar: ['الطلب ده ما اتبعتش. اقرأ الإفصاح وأشّر على الخانة من جديد.', 'الموافقة اتغيّرت. مش هيتبعت طلب صورة تاني؛ الرسم التوضيحي المعلّم هيفضل.'],
      de: ['Diese Anfrage wurde nicht gesendet. Lesen Sie den Hinweis und bestätigen Sie erneut.', 'Die Zustimmung hat sich geändert. Es wird keine weitere Bildanfrage gesendet; die beschriftete Skizze bleibt.'],
      es: ['Esta solicitud no se envió. Lee el aviso y vuelve a marcar la casilla.', 'El consentimiento cambió. No se enviará otra solicitud de imagen; se mantiene el esquema etiquetado.'],
      fr: ['Cette demande n’a pas été envoyée. Lisez l’avis puis cochez à nouveau la case.', 'Le consentement a changé. Aucune autre demande d’image ne sera envoyée ; le schéma légendé reste affiché.'],
      ru: ['Этот запрос не отправлен. Прочитайте уведомление и подтвердите согласие снова.', 'Согласие изменилось. Новых запросов изображения не будет; подписанная схема останется.'],
      hi: ['यह अनुरोध नहीं भेजा गया। सूचना पढ़ें और फिर से सहमति दें।', 'सहमति बदल गई। कोई नया चित्र अनुरोध नहीं भेजा जाएगा; लेबल वाला आरेख बना रहेगा।'],
      'zh-hans': ['此次请求未发送。请阅读披露说明并重新勾选。', '同意状态已变更。不会再发送图像请求；带标签的示意图仍会显示。']
    };
    return (texts[lang] || texts.en)[stopped ? 1 : 0];
  }
  return { current: current, choose: choose, capture: capture, valid: valid, notice: notice };
})();

(function () {
  var t = window.atlasI18n() || {}, fmt = window.atlasFmt;
  function L(k, d) { return (t[k] == null || t[k] === '') ? d : t[k]; }
  /* A count in a sentence has to agree with its noun, and English is the easy
     case. Russian needs one, few and many; Arabic needs one, two, few and many
     for the same number. So a counted sentence asks for its own form by key,
     iv_x_one, iv_x_few, ... and falls back to iv_x when a language has no
     separate form. Categories follow CLDR for the languages this page is
     written in; any other language falls back to singular or other. */
  function pluralCat(n) {
    var i = Math.abs(Math.floor(Number(n) || 0));
    var lang = String((document.documentElement && document.documentElement.lang) || 'en').toLowerCase();
    if (lang.indexOf('ru') === 0) {
      var m10 = i % 10, m100 = i % 100;
      if (m10 === 1 && m100 !== 11) return 'one';
      if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'few';
      return 'many';
    }
    if (lang.indexOf('ar') === 0) {
      if (i === 0) return 'zero';
      if (i === 1) return 'one';
      if (i === 2) return 'two';
      var m = i % 100;
      if (m >= 3 && m <= 10) return 'few';
      if (m >= 11) return 'many';
      return 'other';
    }
    if (lang.indexOf('fr') === 0 || lang.indexOf('hi') === 0) return i <= 1 ? 'one' : 'other';
    return i === 1 ? 'one' : 'other';
  }
  function LN(k, n, d) {
    var cat = pluralCat(n), v = t[k + '_' + cat];
    if (v == null || v === '') v = t[k + '_other'];
    if (v == null || v === '') v = t[k];
    return (v == null || v === '') ? d : v;
  }
  var q = document.getElementById('iv-q');
  /* Assigned when the public-patents panel is built; repainted after each search. */
  var paintPatentLinks = null;
  /* Repaints the panel's own words when the search brought patents back: the lead
     that says "not searched here" must not stand over a list of searched records. */
  var paintPatentState = null;
  /* The patent rows come from more than one register and stay one merged list. No
     control, no filter: the reader asked for one press and the results as they come.
     What each register did is a line of text under the list, not something to click. */
  var patentSources = [];
  var patentSearchedOn = '';
  var patentIndexAt = '';
  /* A cold scan that outlived the page's patience: the answer says the register is still
     reading. Measured on 25 December: the register needs 48 seconds for a wording it has
     not read before, and the platform keeps background work alive for about thirty, so the
     scan is cut before it can be kept. The line therefore promises nothing and tells the
     reader what to do instead. */
  var patentPending = false;
  var patentGeneration = 0, patentCtrl = null;
  function resetPatentSearch() {
    patentGeneration++;
    if (patentCtrl) patentCtrl.abort();
    patentCtrl = null;
    patents = []; patentSources = []; patentSearchedOn = ''; patentIndexAt = ''; patentPending = false;
    if (paintPatentSources) paintPatentSources();
    if (paintPatentState) paintPatentState([]);
  }
  var paintPatentSources = null;
  var sourceName = function (name) { return name; };
  /* The three example chips are a starting point, and after a search they sit
     directly under "Searched for: ..." with nothing between them, so read top to
     bottom they look like the words the page took from the query. They are hidden
     as soon as a search runs and come back when the query is cleared: after the
     first search the reader has a better example than ours, which is their own. */
  var exEl = document.getElementById('iv-examples');
  /* Which records this page can actually read. A record with an abstract or an
     open-access copy gives the concept step something to read; one with neither
     is metadata, and ticking it produces nothing. The list says which is which
     and can show only the readable ones, because a stranger has no way to guess
     and guessing wrong is the default. */
  var readEl = document.getElementById('iv-readable');
  /* What this page knows about a record's text, in three states and in one place.
     'text' is the abstract printed on the card, which now travels with the record,
     so Studio reads exactly the text the badge promised. 'unknown' is an open copy
     whose text has not been fetched: the card must not promise it, and says so.
     'none' is metadata only. The threshold is the server's own (TEXT_MIN), so a
     card that promises text is a card the next step will read. */
  var TEXT_MIN = 80;
  function textState(p) {
    if (!p) return 'none';
    /* A paper read from its own PDF has its text here, not on a card: that is the
       strongest case of readable, not a record with no text. */
    if (String(p.text || '').replace(/\s+/g, ' ').trim().length >= TEXT_MIN) return 'text';
    if (String(p.abstract || '').replace(/\s+/g, ' ').trim().length >= TEXT_MIN) return 'text';
    if (p.oa) return 'unknown';
    return 'none';
  }
  function readable(p) { return textState(p) !== 'none'; }
  function citeId(p) { return String((p && p.doi) || '').trim() || arxivIdOf(p); }
  /* A record is usable when this page can read it AND Studio will accept it: a
     DOI, or an arXiv number, which Studio now takes as a citation. The badge, the
     filter and the selection all call this one function, so what the list promises
     and what the next step accepts cannot drift apart. */
  function arxivIdOf(p) {
    var id = String((p && p.id) || '');
    return /^arxiv:/i.test(id) ? id.replace(/^arxiv:/i, '') : '';
  }
  /* An uploaded paper has no DOI to cite and does not need one: its text is
     already here, which is what Studio asks for. */
  /* A retracted paper is not usable evidence even when its text is right here: the
     finding it states has been withdrawn by the people who published it. It stays in
     the list, labelled, and it cannot be ticked or forwarded. */
  function usable(p) { return !!p && !p.retracted && !['outside','unverified'].includes(p.rangeStatus) && readable(p) && (!!citeId(p) || !!p.text); }
  function cutoffExplanation(status) {
    var copy = {
      en:['Outside the selected date window; not eligible as cutoff evidence.','The date window cannot be verified; not eligible as cutoff evidence.'],
      ar:['خارج النطاق الزمني المحدد؛ لا يصلح كدليل ضمنه.','لا يمكن إثبات وقوع تاريخ النشر ضمن النطاق؛ لا يصلح كدليل ضمنه.'],
      de:['Außerhalb des gewählten Zeitraums; kein Nachweis für den Stichtag.','Der Zeitraum ist nicht nachgewiesen; kein Stichtagsnachweis.'],
      es:['Fuera del intervalo seleccionado; no sirve como prueba del período.','No se puede verificar el intervalo de fechas; no sirve como prueba.'],
      fr:['Hors de la période sélectionnée ; non admissible comme preuve datée.','La période ne peut être vérifiée ; non admissible comme preuve datée.'],
      hi:['चुनी हुई तारीख सीमा से बाहर; समय सीमा के साक्ष्य के योग्य नहीं।','तारीख सीमा सत्यापित नहीं; साक्ष्य के योग्य नहीं।'],
      ru:['Вне выбранного периода; не подходит как доказательство на указанную дату.','Период не подтверждён; не подходит как доказательство.'],
      'zh-hans':['超出所选日期范围；不能作为截止日期证据。','无法验证日期范围；不能作为截止日期证据。']
    };
    var words = copy[document.documentElement.lang] || copy.en;
    return status === 'outside' ? words[0] : status === 'unverified' ? words[1] : '';
  }
  /* Why a record cannot be used, named the same way the badge names it: the
     identifier it lacks, or the text, or both. A single sentence for all three is
     what sent a reader to fix a DOI that already existed. */
  function blockedReason(p) {
    var noId = !citeId(p);
    var noText = textState(p) === 'none';
    return noId && noText ? 'both' : noId ? 'noid' : noText ? 'notext' : '';
  }
  /* Three panes, one at a time: sources, the conversation, and the studio. */
  var tabBtns = [].slice.call(document.querySelectorAll('.iv-tabbtn'));
  var panes = {
    sources: document.getElementById('iv-pane-sources'),
    chat: document.getElementById('iv-pane-chat'),
    studio: document.getElementById('iv-pane-studio')
  };
  function showTab(name) {
    if (!panes[name]) return;
    tabBtns.forEach(function (b) {
      var on = b.id === 'iv-tab-' + name;
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1;
    });
    Object.keys(panes).forEach(function (k) { if (panes[k]) panes[k].hidden = (k !== name); });
  }
  tabBtns.forEach(function (b, i) {
    b.addEventListener('click', function () { showTab(b.id.replace('iv-tab-', '')); });
    b.addEventListener('keydown', function (event) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      var next;
      var rtl = getComputedStyle(b).direction === 'rtl';
      switch (event.key) {
        case 'Home': next = 0; break;
        case 'End': next = tabBtns.length - 1; break;
        case 'ArrowLeft': next = i + (rtl ? 1 : -1); break;
        case 'ArrowRight': next = i + (rtl ? -1 : 1); break;
        default: return;
      }
      event.preventDefault();
      var target = tabBtns[(next + tabBtns.length) % tabBtns.length];
      showTab(target.id.replace('iv-tab-', ''));
      target.focus();
    });
  });

  if (!q) return;
  var EVIDENCE_HELP = {
    en:['Start in Sources. Tick at least one publication with a readable abstract or full text. Without evidence, Studio will not write a concept.','Go to Sources','These results are open publication data: Crossref, OpenAlex, arXiv, DataCite, Semantic Scholar and Europe PMC.'],
    ar:['ابدأ من المصادر وعلّم على منشور واحد على الأقل بملخّص أو نص قابل للقراءة. من غير مصدر، الاستوديو مش هيكتب فكرة.','روح للمصادر','النتائج هنا بيانات نشر مفتوحة: Crossref وOpenAlex وarXiv وDataCite وSemantic Scholar وEurope PMC.'],
    de:['Wählen Sie unter Quellen mindestens eine Publikation mit lesbarer Zusammenfassung oder Volltext. Ohne Beleg erstellt das Studio kein Konzept.','Zu den Quellen','Diese Ergebnisse sind offene Publikationsdaten: Crossref, OpenAlex, arXiv, DataCite, Semantic Scholar und Europe PMC.'],
    es:['En Fuentes, marca al menos una publicación con resumen o texto completo legible. Sin evidencia, el estudio no redacta conceptos.','Ir a Fuentes','Estos resultados son datos de publicación abiertos: Crossref, OpenAlex, arXiv, DataCite, Semantic Scholar y Europe PMC.'],
    fr:['Dans Sources, cochez au moins une publication dont le résumé ou le texte intégral est lisible. Sans source, Studio ne rédige pas de concept.','Aller aux sources','Ces résultats sont des données de publication ouvertes : Crossref, OpenAlex, arXiv, DataCite, Semantic Scholar et Europe PMC.'],
    ru:['В разделе источников отметьте хотя бы одну публикацию с доступной аннотацией или полным текстом. Без источника студия не создаст концепцию.','К источникам','Эти результаты — открытые публикационные данные: Crossref, OpenAlex, arXiv, DataCite, Semantic Scholar и Europe PMC.']
  };
  var evidenceWords = EVIDENCE_HELP[document.documentElement.lang] || EVIDENCE_HELP.en;
  var DOI_HELP = {
    en: 'These selections cannot be used and will not be sent. Each one lacks a DOI or arXiv number, or the text this page can read:',
    ar: 'الاختيارات دي مش هتتبعت: كل واحد فيها ناقصه رقم DOI أو arXiv، أو النص اللي الصفحة دي تقدر تقراه:',
    de: 'Das Studio benötigt einen DOI oder eine arXiv-Nummer. Diese ausgewählten Publikationen werden nicht gesendet:',
    es: 'El estudio necesita un DOI o un número de arXiv. No se enviarán estas publicaciones seleccionadas:',
    fr: 'Studio requiert un DOI ou un numéro arXiv. Ces publications sélectionnées ne seront pas envoyées :',
    ru: 'Для студии нужен DOI или номер arXiv. Эти выбранные публикации не будут отправлены:'
  };
  var doiHelpText = DOI_HELP[document.documentElement.lang] || DOI_HELP.en;
  var evidenceHelp = document.createElement('div');
  evidenceHelp.id = 'cc-evidence-help';
  var evidenceSentence = document.createElement('p');
  evidenceSentence.className = 'pd-note'; evidenceSentence.textContent = evidenceWords[0];
  var evidenceButton = document.createElement('button');
  evidenceButton.type = 'button'; evidenceButton.className = 'btn ghost small'; evidenceButton.textContent = evidenceWords[1];
  evidenceButton.addEventListener('click', function () { showTab('sources'); q.focus(); });
  var evidenceExcluded = document.createElement('ul');
  evidenceHelp.append(evidenceSentence, evidenceExcluded, evidenceButton);
  var evidenceList = document.getElementById('cc-evidence');
  if (evidenceList) evidenceList.before(evidenceHelp);

  var fromEl = document.getElementById('iv-from'), cutEl = document.getElementById('iv-cut');
  var modeEl = document.getElementById('iv-mode'), typeEl = document.getElementById('iv-type'), sortEl = document.getElementById('iv-sort');
  var rowsEl = document.getElementById('iv-rows');
  var runBtn = document.getElementById('iv-run'), clearBtn = document.getElementById('iv-clear');
  var statusEl = document.getElementById('iv-status'), listEl = document.getElementById('iv-results');
  var elInterpret = document.getElementById('iv-interpret');
  var srcEl = document.getElementById('iv-sources'), moreBtn = document.getElementById('iv-more');
  var retryBtn = document.getElementById('iv-retry');
  var selBar = document.getElementById('iv-selection'), selCount = document.getElementById('iv-selcount');
  var box = document.getElementById('iv-dossier'), dlist = document.getElementById('iv-dossier-list');
  var copyBtn = document.getElementById('iv-copy'), emptyBtn = document.getElementById('iv-empty'), dlBtn = document.getElementById('iv-download');
  var dstatus = document.getElementById('iv-dossier-status');
  var logBox = document.getElementById('iv-log'), logList = document.getElementById('iv-log-list');
  var logCopy = document.getElementById('iv-log-copy'), logClear = document.getElementById('iv-log-clear');
  var DSTORE = 'atlas.innovator.dossier.v1', PSTORE = 'atlas.innovator.patents.v1', LSTORE = 'atlas.innovator.log.v1';
  var papers = [], dossier = readArr(DSTORE), log = readArr(LSTORE), ctrl = null;
  var sources = [], hasMore = false, page = 0, picked = {}, lastParams = null, futureDropped = 0, dateDropped = 0, noDateDropped = 0, conflictingDateDropped = 0, relevanceDropped = 0;
  /* The register rows a search brought back are candidates, not the person's dossier.
     A patent reaches the dossier only when the person adds it, and only the dossier
     reaches an export: a file a person did not choose the contents of is not their
     dossier, however useful the rows were. */
  var patents = [], dossierPatents = readArr(PSTORE);
  var SLOW_MS = 20000, seq = 0, timer = null, timedOut = false;
  function showRetry(on) { if (retryBtn) retryBtn.hidden = !on; }

  function readArr(k) { try { var v = JSON.parse(localStorage.getItem(k) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
  function writeArr(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function say(el, msg, state) { if (!el) return; el.textContent = msg || ''; el.setAttribute('data-state', state || ''); }
  /* A phone on a slow connection gets the shape of the answer before the answer. */
  function skeleton() { listEl.innerHTML = '<li class="skel-li" aria-hidden="true"></li><li class="skel-li" aria-hidden="true"></li><li class="skel-li" aria-hidden="true"></li>'; }
  function doiUrl(doi) { return doi ? 'https://doi.org/' + doi.split('/').map(encodeURIComponent).join('/') : ''; }
  /* A record Studio can use is cited by its DOI, or, when it has none, by its
     arXiv number. Both are labels a reader can check, and both open the record. */
  function citeLabel(o) {
    if (!o) return '';
    if (String(o.doi || '').trim()) return o.doi;
    if (o.arxiv) return 'arXiv ' + o.arxiv;
    return String(o.id || '').replace(/^arxiv:/i, '');
  }
  function citeUrl(o) {
    if (!o) return '';
    if (String(o.doi || '').trim()) return doiUrl(o.doi);
    var key = o.arxiv || String(o.id || '').replace(/^arxiv:/i, '');
    return key ? 'https://arxiv.org/abs/' + encodeURIComponent(key) : '';
  }
  function stamp() {
    var d = new Date(), p = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function num(n) { return Number(n || 0).toLocaleString(); }

  /* The type in the person's language; the register as its own name, which is a
     proper noun and is not translated. */
  function typeLabel(type) {
    var map = {
      'journal-article': L('type_journal', 'Journal article'),
      'proceedings-article': L('type_proc', 'Conference paper'),
      'book-chapter': L('type_chapter', 'Book chapter'),
      'posted-content': L('type_preprint', 'Preprint'),
      'preprint': L('type_preprint', 'Preprint')
    };
    return map[type] || type;
  }
  function provLine(rec) {
    var bits = [];
    if (rec.register) bits.push(rec.register);
    if (rec.type) bits.push(typeLabel(rec.type));
    return bits.join(' · ');
  }

  /* A record carries where it came from and what it is, all the way: the card,
     the dossier and the chat payload. A preprint and a published article from two
     registers are not the same thing and must not read as one. */
  /* What travels with a record into the dossier and out to a file: its identity, where
     it came from, how precise its date is and what that precision rests on, and whether
     it still stands. A record exported without those is a citation nobody can check. */
  function keep(p) {
    return { title: p.title, doi: p.doi, id: p.id || '', sources: p.sources || (p.source ? [p.source] : []),
             year: p.year, iso: p.date, dateStatus: p.dateStatus || '', dateSources: p.dateSources || [],
             dateEvidence: p.dateEvidence || [], rangeStatus:p.rangeStatus || '', rangeFrom:p.rangeFrom || '', rangeTo:p.rangeTo || '', journal: p.journal,
             author: p.author, authors: p.authorCount, authorList: p.authorList || [],
             type: p.type, register: p.source || p.register || '', cited: p.cited,
             retracted: p.retracted === true, corrected: p.corrected === true,
             url: p.url || '', oa: p.oa || null, added: stamp().slice(0, 10) };
  }
  /* The chat panel is in the next closure. What it needs from this one — the
     ticked records, with their register and type — is published here. */
  function tickedItems() {
    return pickedIds().filter(function(id){return papers.some(function(p){return p.id===id && usable(p);});}).map(function (id) {
      var p = papers.filter(function (x) { return x.id === id; })[0] || {};
      return { doi: (p.doi || String(id).replace(/^doi:/, '')), title: p.title || '',
               register: p.source || '', type: p.type || '' };
    }).filter(function (x) { return x.doi; });
  }
  window.atlasInnovatorTicked = tickedItems;
  function studioSelection() {
    var items = [], excluded = [];
    papers.forEach(function (p) {
      if (!picked[p.id]) return;
      /* Same gate as the badge and the filter: a record goes to Studio only when
         this page can read it and Studio will take the citation. */
      if (!usable(p)) { excluded.push(p.title || p.id); return; }
      /* The abstract goes with the record: it is the text the badge promised, and
         without it Studio would fetch again, find nothing and drop the record. */
      /* A record read from a file travels as its text. There is no identifier to
         fetch it by, and fetching is what the next step would otherwise do. */
      /* A file read from disk carries its whole text, and the route sends at most
         TEXT_BUDGET.perDocument bytes of each record to the model. Cutting here to the same
         number means the preview the page shows is what the model reads. */
      if (p.text) { items.push({title: p.title, text: String(p.text).slice(0, 8000)}); return; }
      var sent = String(p.abstract || '').replace(/\s+/g, ' ').trim().slice(0, 1600);
      if (String(p.doi || '').trim()) items.push({doi: p.doi.trim(), title: p.title, abstract: sent});
      else items.push({arxiv: arxivIdOf(p), title: p.title, abstract: sent});
    });
    return {items: items, excluded: excluded};
  }
  function paintSelection() {
    if (window.atlasInnovatorMode) window.atlasInnovatorMode();
    if (typeof paintCcCost === 'function') paintCcCost();
    var n = pickedIds().length;
    if (selBar) selBar.hidden = n === 0;
    if (selCount) selCount.textContent = fmt(L('sel_count', '{n} selected'), { n: n });
    var btn = document.getElementById('cc-run');
    var studio = studioSelection();
    evidenceHelp.hidden = studio.items.length > 0 && studio.excluded.length === 0;
    evidenceSentence.textContent = studio.excluded.length ? doiHelpText : evidenceWords[0];
    evidenceExcluded.replaceChildren();
    evidenceExcluded.hidden = studio.excluded.length === 0;
    studio.excluded.forEach(function (name) {
      var li = document.createElement('li'); li.dir = 'auto'; li.textContent = name;
      evidenceExcluded.appendChild(li);
    });
    /* A ticked record that cannot be used must still be able to explain itself.
       Disabling the button left a person with a greyed control and no sentence;
       the click now reaches the refusal, which names each record and its reason. */
    /* Nothing usable ticked means nothing to compose. The button stays off, and the
       sentence above it names the records and the reason, so the refusal is read
       before it is pressed rather than after. */
    if (btn) btn.disabled = studio.items.length === 0 || busy === true;
    paintEvidence();
  }

  /* Five different answers must read as five different sentences. A withdrawn
     publication, a number that was never used, a document the office cannot serve,
     a snapshot that missed and a timeout are not the same thing as an absent record,
     and only the unused number says there is nothing there. */
  var STATE_KEY = { present: 'iv_state_present', unreadable: 'iv_state_unreadable',
    withdrawn: 'iv_state_withdrawn', number_unused: 'iv_state_number_unused',
    document_missing: 'iv_state_document_missing', snapshot_miss: 'iv_state_snapshot_miss',
    timeout: 'iv_state_timeout', linked: 'iv_state_linked' };
  var STATE_DEFAULT = { present: 'Record present', unreadable: 'Record exists, text could not be read',
    withdrawn: 'Withdrawn publication', number_unused: 'Number never used',
    document_missing: 'Document missing at the office', snapshot_miss: 'Not in this dated snapshot',
    timeout: 'The office did not answer',
    linked: 'The register has this record; the link opens its own document. Its text was not read here.' };
  /* Studio is where a person assembles their evidence, so it has to show what kind of
     document each record is and whether it could be read, not only its number. */
  function paintEvidence() {
    if (!ccEvidence) return;
    var lines = [];
    studioSelection().items.forEach(function (it) {
      lines.push('<li>' + esc(citeLabel(it)) + ' · ' + esc(it.title) + '</li>');
    });
    /* A patent in the dossier is printed with its identity and its state. The
       payload has carried both since the identity work landed, but this panel only
       ever showed the publications that go to the model, so a reader could not see
       that a patent was there, which number it was, or whether the register had it.
       It also says plainly that patents are not sent to the model, because the
       heading above this list is "What the model read". */
    if (dossierPatents.length) {
      lines.push('<li data-state="head">' + esc(L('cc_patents_head', 'Patents in the dossier')) + '</li>');
      dossierPatents.forEach(function (pt) {
        /* A topic row carries no availability check: we asked the register for titles and got
           a document link, and no text was read here. Claiming otherwise was the row telling a
           small lie about work that never happened. */
        var av = pt.availability || { state: 'linked' };
        var pub = patentPublicationMeta(pt);
        var meta = [pub.kind, pub.date, pt.source, patentCategoryWords(pub)].filter(Boolean).join(' · ');
        lines.push('<li data-state="patent" data-availability="' + esc(av.state || '') + '">' +
          '<a href="' + esc(pt.url || '#') + '" rel="noopener" target="_blank">' + esc(pub.number) + '</a>' +
          (meta ? ' · ' + esc(meta) : '') + ' \u2014 ' + esc(stateText(av.state)) +
          (av.snapshot ? ' (' + esc(av.snapshot) + ')' : '') +
          (av.retrieved ? ' · ' + esc(av.retrieved) : '') + '</li>');
      });
      lines.push('<li data-state="note">' + esc(L('cc_patents_not_sent',
        'Patents are listed with their number and status. They are not sent to the model: concepts are built from the publications you tick.')) + '</li>');
    }
    /* Studio shows the evidence it would use before anything is run, so a person can
       see what kind of document each record is without generating a concept first. */
    ccEvidence.innerHTML = lines.length ? lines.join('')
      : '<li data-state="note">' + esc(L('cc_evidence_none',
        'Tick a record to see the evidence Studio would use.')) + '</li>';
  }


  /* Nothing leaves the page until the person has been told what leaves and where it goes.
     The flag is per browser session: it is a disclosure, not a signature. */
  function consented() { return innovatorDisclosureConsent.current(); }

  function stateText(state) {
    if (state === 'metadata_only') return document.documentElement.lang === 'ar'
      ? 'بيانات النشر فقط؛ لم يتم فحص نص المستند'
      : 'Publication metadata only; document text not checked';
    return L(STATE_KEY[state] || 'iv_state_present', STATE_DEFAULT[state] || STATE_DEFAULT.present);
  }

  var REASON_TEXT = {
    /* Not a budget with a reset we can promise: the keyless pool belongs to the
       network, and on 22 December it was empty again within twenty minutes of the
       reset it named. A countdown that keeps slipping teaches a reader not to
       trust the page, so the sentence says what the pool is and stops there. */
    reason_rate_limited: 'rate-limited on the shared keyless pool; it returns when it can',
    /* A shared pool with no reset time is not a daily budget: telling a reader to
       come back tomorrow promises something the source never said. */
    reason_shared_pool: 'its shared free pool is exhausted; it does not say when it refills',
    reason_timeout: 'too slow to answer',
    reason_upstream: 'answered with an error',
    reason_request: 'could not be reached',
    reason_unknown: 'no answer',
    /* A register that looked a DOI up and does not hold it has answered. Saying "no
       answer" here would put the page's own wording at odds with the sentence below it. */
    reason_not_found: L('reason_not_found', 'no record for this DOI'),
    reason_access_denied: 'refused this deployment',
    reason_key_refused: 'refused this deployment\u2019s key',
    reason_blocked: 'refused automated queries',
    reason_not_configured: 'not configured on this deployment',
  };
  function reasonText(source) {
    var reason = source && typeof source === 'object' ? source.reason : source;
    /* These are the response codes returned by our source adapters. Reuse the
       existing localized copy instead of showing raw English underscored codes. */
    if (reason === 'upstream_error') reason = 'upstream';
    else if (reason === 'request_failed') reason = 'request';
    var key = 'reason_' + String(reason || 'unknown');
    if (REASON_TEXT[key]) return L(key, REASON_TEXT[key]);
    return reason ? String(reason).replace(/_/g, ' ') : L('reason_unknown', 'no answer');
  }

  /* A register that answered "I do not hold this number" has answered. The line used to
     read "Crossref · did not answer (no record for this DOI)", which contradicts itself
     in one clause and tells a reader the opposite of what happened. */
  function sourceWords(s) {
    if (s && s.reason === 'not_found') return L('reason_not_found', 'no record for this DOI');
    if (s && (s.reason === 'upstream_error' || s.reason === 'upstream')) return reasonText(s);
    if (s && s.reason === 'unsupported_record') return L('reason_unsupported_record', document.documentElement.lang === 'ar' ? 'نوع السجل غير مدعوم هنا' : 'record type not supported here');
    if (s && s.reason === 'identity_mismatch') return L('reason_identity_mismatch', document.documentElement.lang === 'ar' ? 'المعرّف في الرد لا يطابق المطلوب' : 'returned identifier did not match');
    return fmt(L('src_failed', 'did not answer ({s})'), { s: reasonText(s) });
  }

  function renderSources() {
    if (!srcEl) return;
    var lines = sources.map(function (s) {
      if (s.status === 'ok') {
        return '<li data-state="ok"><strong>' + esc(s.name) + '</strong> · ' +
          esc(fmt(L('src_matches', '{n} matches'), { n: num(s.count) })) + ' · ' +
          esc(fmt(L('src_returned', '{n} on this page'), { n: num(s.returned) })) + '</li>';
      }
      /* The reason was printed as the API's own token: "did not answer
         (rate_limited)" on a Spanish page, and on an English one. A reader gets a
         phrase they can act on, in their own language, or the token as a last
         resort. */
      return '<li data-state="error"><strong>' + esc(s.name) + '</strong> · ' +
        esc(sourceWords(s)) + '</li>';
    });
    /* A source rate-limited on a shared pool is not a source with nothing in it,
       and the reader should know where the results on the page did come from. */
    var limited = sources.filter(function (s) { return s.reason === 'rate_limited'; });
    if (limited.length) {
      lines.push('<li data-state="note">' + esc(fmt(L('iv_pool_note',
        '{name} is rate-limited on the shared keyless pool, so its results are missing right now. What this page shows comes from the sources that answered, and {name} returns when it can.'),
        { name: limited.map(function (s) { return s.name; }).join(', ') })) + '</li>');
    }
    if (conflictingDateDropped > 0) {
      lines.push('<li data-state="note">' + esc(fmt(L('iv_date_conflicts', 'Excluded because sources disagree on the date: {n}.'), { n: num(conflictingDateDropped) })) + '</li>');
    }
    /* Two counts in one sentence would have to agree with two nouns at once, and
       that is where "1 records were left out" comes from. Each count gets its
       own line and its own form. */
    if (dateDropped > 0) {
      lines.push('<li data-state="note">' + esc(fmt(LN('iv_window', dateDropped,
        '{n} records were left out because their date is outside the dates you chose.'),
        { n: num(dateDropped) })) + '</li>');
    }
    if (noDateDropped > 0) {
      lines.push('<li data-state="note">' + esc(fmt(LN('iv_nodate', noDateDropped,
        '{n} records had no date and could not be placed.'),
        { n: num(noDateDropped) })) + '</li>');
    }
    /* A field that no source carried is said once for the search, not repeated on
       every card: a reader needs to know the gap exists, not to read it forty times. */
    if (papers.length) {
      /* The list puts the records this page can read first on a relevance search,
         and somebody who knows the registers' own order should be told why their
         list is not in it. Said once per search, and only when something moved. */
      var sortNow = lastParams && lastParams.sort;
      var usableNow = papers.filter(usable).length;
      if (sortNow !== 'new' && sortNow !== 'old' && usableNow > 0 && usableNow < papers.length) {
        lines.push('<li data-state="note">' + esc(L('iv_order_note',
          'Records this page can read come first; the rest follow below in the same order.')) + '</li>');
      }
      var noAbstract = papers.filter(function (p) { return !p.abstract; }).length;
      var noVenue = papers.filter(function (p) { return !p.journal; }).length;
      if (noAbstract) {
        lines.push('<li data-state="note">' + esc(fmt(L('iv_no_abstract',
          'Without an abstract: {n} of {m} on this page.'),
          { n: num(noAbstract), m: num(papers.length) })) + '</li>');
      }
      if (noVenue) {
        lines.push('<li data-state="note">' + esc(fmt(L('iv_no_venue',
          'Without a journal or venue: {n} of {m} on this page.'),
          { n: num(noVenue), m: num(papers.length) })) + '</li>');
      }
    }
    if (relevanceDropped > 0) {
      lines.push('<li data-state="note">' + esc(fmt(LN('iv_relevance', relevanceDropped,
        '{n} records were left out because they carried too few of your words, so what is shown answers the question you asked.'),
        { n: num(relevanceDropped) })) + '</li>');
    }
    if (futureDropped > 0) {
      lines.push('<li data-state="note">' + esc(fmt(LN('iv_future', futureDropped,
        '{n} records were left out because the registry gives them a publication date in the future.'),
        { n: num(futureDropped) })) + '</li>');
    }
    if (patents.length) {
      lines.push('<li data-state="head">' + esc(L('iv_patents_head', 'Patents')) + '</li>');
      patents.forEach(function (pt) {
        /* The same rule as the other row renderer: no availability check means no text was
           read, so the row says the link opens the register's own document. */
        var av = pt.availability || { state: 'linked' };
        /* The date a register publishes lives in two shapes: the USPTO adapter puts it
           on pt.date, the EPO rows carry pt.dates.publication. Reading only the first
           printed rows with no date at all. */
        var published = pt.date || (pt.dates && pt.dates.publication) || '';
        var meta = [pt.assignee || '', pt.kind || '', published].filter(Boolean).join(' \u00b7 ');
        var registers = (pt.sources || []).map(function (x) { return sourceName(x.source); }).join(' \u00b7 ');
        lines.push('<li data-state="patent" data-number="' + esc(pt.number || pt.publicationNumber || '') + '" data-availability="' + esc(av.state || '') + '">' +
          /* The EPO rows carry publicationNumber and the USPTO adapter carries number.
             Reading only the second printed rows with an empty number. */
          '<a href="' + esc(pt.url || '#') + '" target="_blank" rel="noopener"><strong>' + esc(pt.number || pt.publicationNumber || '') + '</strong></a> ' +
          esc(pt.title || '') +
          (pt.abstract ? '<br><span class="iv-meta">' + esc(pt.abstract) + '</span>' : '') +
          (meta ? '<br><span class="iv-meta">' + esc(meta) + '</span>' : '') +
          /* The register, said once. It used to be in the line above as well. */
          (registers ? '<br><span class="iv-meta">' + esc(registers) + '</span>' : '') +
          /* One row per invention: the other publication numbers it stands for are
             listed here rather than as rows of their own. */
          (Array.isArray(pt.alsoPublishedAs) && pt.alsoPublishedAs.length
            ? '<br><span class="iv-meta">' + esc(L('iv_also_published', 'Also published as')) + ': ' +
              pt.alsoPublishedAs.map(function (x) { return esc(x.number); }).join(', ') + '</span>'
            : '') +
        '<br><span class="iv-state" data-state="' + esc(av.state || '') + '">' + esc(stateText(av.state)) +
          (av.snapshot ? ' \u00b7 ' + esc(av.snapshot) : '') + (av.retrieved ? ' \u00b7 ' + esc(av.retrieved) : '') +
          '</span></li>');
      });
    } else {
      lines.push('<li data-state="note">' + esc(evidenceWords[2]) + '</li>');
    }
    srcEl.innerHTML = lines.join('');
    wirePatentAddButtons();
    if (paintPatentLinks) paintPatentLinks((lastParams && lastParams.q) || '');
  }

  if (srcEl) {
    /* No patent box. No free source will search patents by topic without a key,
       so a box here would promise a search this deployment cannot do. One line
       says that, and the route out is a link that carries the person's own query
       into a register their own browser opens. The
       line is translated in every language this page is written in, because a
       paragraph that switches to English mid-panel reads as an unfinished page. */
    var EP = {
      en: ['Patents', 'Patents are not searched on this page: the automated routes to the registers need a registered key, and the free ones refuse automated queries. Each link below opens a public register in a new tab with your query filled in. Those results are theirs to read, not ours: this page shows no patent counts, titles or previews, because it has not fetched any. Everything above is open publication data: Crossref, OpenAlex, arXiv, DataCite, Semantic Scholar and Europe PMC. The exact lookup answers from the EPO Publication Server, which is public and keyless; it is not the register, and patents are not searched.', 'Search {name} with this query'],
      ar: ['البراءات', 'البراءات مش بتتبحث في الصفحة دي: الطرق الآلية للسجلات محتاجة مفتاح مسجّل، والمجانية منها بترفض الاستعلامات الآلية. كل لينك تحت بيفتح سجل عام في تاب جديد والاستعلام بتاعك جوّاه. النتايج دي بتتقرا عندك، مش عندنا: الصفحة دي مش بتعرض أعداد براءات ولا عناوين ولا معاينات، لأنها مجابتش حاجة. كل اللي فوق بيانات نشر مفتوحة: Crossref وOpenAlex وarXiv وDataCite وSemantic Scholar وEurope PMC. البحث برقم النشر بيجاوب من سجل النشر الأوروبي (EPO Publication Server)، وهو عام ومن غير مفتاح؛ ده مش السجل، والبراءات مش بتتبحث.', 'ابحث في {name} بالاستعلام ده'],
      es: ['Patentes', 'Las patentes no se buscan en esta página: las vías automatizadas a los registros exigen una clave registrada, y las gratuitas rechazan las consultas automatizadas. Cada enlace de abajo abre un registro público en una pestaña nueva con tu búsqueda dentro. Esos resultados los lees tú, no nosotros: esta página no muestra recuentos, títulos ni vistas previas de patentes, porque no ha descargado ninguna. Todo lo de arriba son datos de publicación abiertos: Crossref, OpenAlex, arXiv, DataCite, Semantic Scholar y Europe PMC. La búsqueda exacta responde desde el EPO Publication Server, que es público y no necesita clave; no es el registro, y las patentes no se buscan.', 'Buscar en {name} con esta consulta'],
      de: ['Patente', 'Patente werden auf dieser Seite nicht durchsucht: Die automatisierten Zugänge zu den Registern verlangen einen registrierten Schlüssel, und die kostenlosen wehren automatisierte Abfragen ab. Jeder Link unten öffnet ein öffentliches Register in einem neuen Tab, mit Ihrer Suche darin. Diese Treffer lesen Sie, nicht wir: Diese Seite zeigt keine Patentzahlen, Titel oder Vorschauen, weil sie keine abgerufen hat. Alles oben sind offene Publikationsdaten: Crossref, OpenAlex, arXiv, DataCite, Semantic Scholar und Europe PMC. Die genaue Suche antwortet vom EPO Publication Server, der öffentlich und ohne Schlüssel zugänglich ist; das ist nicht das Register, und Patente werden nicht durchsucht.', '{name} mit dieser Suche öffnen'],
      fr: ['Brevets', 'Les brevets ne sont pas recherchés sur cette page : les accès automatisés aux registres demandent une clé enregistrée, et les gratuits refusent les requêtes automatisées. Chaque lien ci-dessous ouvre un registre public dans un nouvel onglet, avec votre requête dedans. Ces résultats se lisent chez vous, pas ici : cette page n’affiche ni nombre, ni titres, ni aperçus de brevets, parce qu’elle n’en a récupéré aucun. Tout ce qui précède sont des données de publication ouvertes : Crossref, OpenAlex, arXiv, DataCite, Semantic Scholar et Europe PMC. La recherche exacte répond depuis l’EPO Publication Server, qui est public et sans clé ; ce n’est pas le registre, et les brevets ne sont pas recherchés.', 'Chercher dans {name} avec cette requête'],
      ru: ['Патенты', 'На этой странице патенты не ищутся: автоматические доступы к реестрам требуют зарегистрированного ключа, а бесплатные отклоняют автоматические запросы. Каждая ссылка ниже открывает открытый реестр в новой вкладке, с вашим запросом внутри. Эти результаты читаете вы, а не мы: страница не показывает ни числа патентов, ни заголовков, ни превью, потому что ничего не загружала. Всё выше — открытые данные публикаций: Crossref, OpenAlex, arXiv, DataCite, Semantic Scholar и Europe PMC. Точный поиск отвечает с EPO Publication Server — он открытый и не требует ключа; это не реестр, и патенты не ищутся.', 'Искать в {name} с этим запросом'],
    };
    /* The number box speaks for itself: it takes one number a person already
       has and reads the record the EPO publishes for it. It is not a topic
       search, and the paragraph above says patents are not searched here. */
    var EPX = {
      en: {label: 'Patent number', button: 'Look up', hint: 'A number you already have. This is a lookup, not a search.',
        applicant: 'Applicant', open: 'Open the document', busy: 'Reading {n} from the EPO Publication Server...',
        bad: 'That is not a European publication number. Type one number, such as EP4369598A1 or 4369598.',
        none: 'The EPO Publication Server did not return a document for {n}. That can mean the number is not published, or that the number or the kind is wrong. This page cannot tell which.',
        down: 'The EPO Publication Server did not answer, so nothing was found either way.',
        from: 'Read from the EPO Publication Server. The document is the office\u2019s, not ours.'},
      ar: {label: '\u0631\u0642\u0645 \u0627\u0644\u0628\u0631\u0627\u0621\u0629', button: '\u0627\u0628\u062d\u062b \u0628\u0627\u0644\u0631\u0642\u0645', hint: '\u0631\u0642\u0645 \u0639\u0646\u062f\u0643 \u0628\u0627\u0644\u0641\u0639\u0644. \u062f\u0647 \u0628\u062d\u062b \u0628\u0631\u0642\u0645\u060c \u0645\u0634 \u0628\u062d\u062b \u0628\u0627\u0644\u0645\u0648\u0636\u0648\u0639.',
        applicant: '\u0627\u0644\u0645\u0648\u062f\u0639', open: '\u0627\u0641\u062a\u062d \u0627\u0644\u0645\u0633\u062a\u0646\u062f', busy: '\u0628\u064a\u0642\u0631\u0627 {n} \u0645\u0646 \u0633\u062c\u0644 \u0627\u0644\u0646\u0634\u0631 \u0627\u0644\u0623\u0648\u0631\u0648\u0628\u064a...',
        bad: '\u062f\u0647 \u0645\u0634 \u0631\u0642\u0645 \u0646\u0634\u0631 \u0623\u0648\u0631\u0648\u0628\u064a. \u0627\u0643\u062a\u0628 \u0631\u0642\u0645 \u0648\u0627\u062d\u062f\u060c \u0632\u064a EP4369598A1 \u0623\u0648 4369598.',
        none: '\u0633\u062c\u0644 \u0627\u0644\u0646\u0634\u0631 \u0627\u0644\u0623\u0648\u0631\u0648\u0628\u064a \u0645\u0631\u062c\u0651\u0639\u0634 \u0645\u0633\u062a\u0646\u062f \u0644\u0644\u0631\u0642\u0645 {n}. \u062f\u0647 \u0645\u0645\u0643\u0646 \u064a\u0639\u0646\u064a \u0625\u0646 \u0627\u0644\u0631\u0642\u0645 \u0645\u0634 \u0645\u0646\u0634\u0648\u0631\u060c \u0623\u0648 \u0625\u0646 \u0627\u0644\u0631\u0642\u0645 \u0623\u0648 \u0646\u0648\u0639 \u0627\u0644\u0645\u0633\u062a\u0646\u062f \u063a\u0644\u0637. \u0627\u0644\u0635\u0641\u062d\u0629 \u062f\u064a \u0645\u0634 \u0642\u0627\u062f\u0631\u0629 \u062a\u062d\u062f\u062f.',
        down: '\u0633\u062c\u0644 \u0627\u0644\u0646\u0634\u0631 \u0627\u0644\u0623\u0648\u0631\u0648\u0628\u064a \u0645\u0631\u062f\u0651\u0634\u060c \u0641\u0645\u0641\u064a\u0634 \u0646\u062a\u064a\u062c\u0629 \u0627\u062a\u0623\u0643\u062f\u062a \u0641\u064a \u0623\u064a \u0627\u062a\u062c\u0627\u0647.',
        from: '\u0645\u0642\u0631\u0648\u0621 \u0645\u0646 \u0633\u062c\u0644 \u0627\u0644\u0646\u0634\u0631 \u0627\u0644\u0623\u0648\u0631\u0648\u0628\u064a. \u0627\u0644\u0645\u0633\u062a\u0646\u062f \u0628\u062a\u0627\u0639 \u0627\u0644\u0645\u0643\u062a\u0628\u060c \u0645\u0634 \u0628\u062a\u0627\u0639\u0646\u0627.'},
      de: {label: 'Patentnummer', button: 'Nachschlagen', hint: 'Eine Nummer, die Sie schon haben. Das ist ein Nachschlagen, keine Suche.',
        applicant: 'Anmelder', open: 'Dokument \u00f6ffnen', busy: '{n} wird beim EPO Publication Server gelesen...',
        bad: 'Das ist keine europ\u00e4ische Ver\u00f6ffentlichungsnummer. Geben Sie eine Nummer ein, etwa EP4369598A1 oder 4369598.',
        none: 'Der EPO Publication Server hat f\u00fcr {n} kein Dokument geliefert. Das kann hei\u00dfen, dass die Nummer nicht ver\u00f6ffentlicht ist oder dass Nummer oder Art falsch sind. Diese Seite kann das nicht unterscheiden.',
        down: 'Der EPO Publication Server hat nicht geantwortet, es steht also nichts fest.',
        from: 'Gelesen vom EPO Publication Server. Das Dokument geh\u00f6rt dem Amt, nicht uns.'},
      es: {label: 'N\u00famero de patente', button: 'Consultar', hint: 'Un n\u00famero que ya tienes. Esto es una consulta, no una b\u00fasqueda.',
        applicant: 'Solicitante', open: 'Abrir el documento', busy: 'Leyendo {n} del EPO Publication Server...',
        bad: 'Eso no es un n\u00famero de publicaci\u00f3n europeo. Escribe un n\u00famero, por ejemplo EP4369598A1 o 4369598.',
        none: 'El EPO Publication Server no devolvi\u00f3 ning\u00fan documento para {n}. Puede significar que el n\u00famero no est\u00e1 publicado, o que el n\u00famero o el tipo est\u00e1n mal. Esta p\u00e1gina no puede distinguirlo.',
        down: 'El EPO Publication Server no respondi\u00f3, as\u00ed que nada qued\u00f3 confirmado.',
        from: 'Le\u00eddo del EPO Publication Server. El documento es de la oficina, no nuestro.'},
      fr: {label: 'Num\u00e9ro de brevet', button: 'Consulter', hint: 'Un num\u00e9ro que vous avez d\u00e9j\u00e0. C\u2019est une consultation, pas une recherche.',
        applicant: 'Demandeur', open: 'Ouvrir le document', busy: 'Lecture de {n} depuis l\u2019EPO Publication Server...',
        bad: 'Ce n\u2019est pas un num\u00e9ro de publication europ\u00e9en. Saisissez un num\u00e9ro, par exemple EP4369598A1 ou 4369598.',
        none: 'L\u2019EPO Publication Server n\u2019a renvoy\u00e9 aucun document pour {n}. Cela peut vouloir dire que le num\u00e9ro n\u2019est pas publi\u00e9, ou que le num\u00e9ro ou le type est faux. Cette page ne peut pas trancher.',
        down: 'L\u2019EPO Publication Server n\u2019a pas r\u00e9pondu : rien n\u2019est \u00e9tabli.',
        from: 'Lu depuis l\u2019EPO Publication Server. Le document appartient \u00e0 l\u2019office, pas \u00e0 nous.'},
      ru: {label: '\u041d\u043e\u043c\u0435\u0440 \u043f\u0430\u0442\u0435\u043d\u0442\u0430', button: '\u041d\u0430\u0439\u0442\u0438 \u043f\u043e \u043d\u043e\u043c\u0435\u0440\u0443', hint: '\u041d\u043e\u043c\u0435\u0440, \u043a\u043e\u0442\u043e\u0440\u044b\u0439 \u0443 \u0432\u0430\u0441 \u0443\u0436\u0435 \u0435\u0441\u0442\u044c. \u042d\u0442\u043e \u043f\u043e\u0438\u0441\u043a \u043f\u043e \u043d\u043e\u043c\u0435\u0440\u0443, \u0430 \u043d\u0435 \u043f\u043e \u0442\u0435\u043c\u0435.',
        applicant: '\u0417\u0430\u044f\u0432\u0438\u0442\u0435\u043b\u044c', open: '\u041e\u0442\u043a\u0440\u044b\u0442\u044c \u0434\u043e\u043a\u0443\u043c\u0435\u043d\u0442', busy: '\u0427\u0438\u0442\u0430\u0435\u043c {n} \u0441 EPO Publication Server...',
        bad: '\u042d\u0442\u043e \u043d\u0435 \u0435\u0432\u0440\u043e\u043f\u0435\u0439\u0441\u043a\u0438\u0439 \u043d\u043e\u043c\u0435\u0440 \u043f\u0443\u0431\u043b\u0438\u043a\u0430\u0446\u0438\u0438. \u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u043e\u0434\u0438\u043d \u043d\u043e\u043c\u0435\u0440, \u043d\u0430\u043f\u0440\u0438\u043c\u0435\u0440 EP4369598A1 \u0438\u043b\u0438 4369598.',
        none: 'EPO Publication Server \u043d\u0435 \u0432\u0435\u0440\u043d\u0443\u043b \u0434\u043e\u043a\u0443\u043c\u0435\u043d\u0442 \u043f\u043e \u043d\u043e\u043c\u0435\u0440\u0443 {n}. \u042d\u0442\u043e \u043c\u043e\u0436\u0435\u0442 \u0437\u043d\u0430\u0447\u0438\u0442\u044c, \u0447\u0442\u043e \u043d\u043e\u043c\u0435\u0440 \u043d\u0435 \u043e\u043f\u0443\u0431\u043b\u0438\u043a\u043e\u0432\u0430\u043d, \u0438\u043b\u0438 \u0447\u0442\u043e \u043d\u043e\u043c\u0435\u0440 \u0438\u043b\u0438 \u0432\u0438\u0434 \u0434\u043e\u043a\u0443\u043c\u0435\u043d\u0442\u0430 \u0443\u043a\u0430\u0437\u0430\u043d\u044b \u043d\u0435\u0432\u0435\u0440\u043d\u043e. \u042d\u0442\u0430 \u0441\u0442\u0440\u0430\u043d\u0438\u0446\u0430 \u043d\u0435 \u043c\u043e\u0436\u0435\u0442 \u044d\u0442\u043e \u0440\u0430\u0437\u043b\u0438\u0447\u0438\u0442\u044c.',
        down: 'EPO Publication Server \u043d\u0435 \u043e\u0442\u0432\u0435\u0442\u0438\u043b, \u043f\u043e\u044d\u0442\u043e\u043c\u0443 \u043d\u0438\u0447\u0435\u0433\u043e \u043d\u0435 \u0443\u0441\u0442\u0430\u043d\u043e\u0432\u043b\u0435\u043d\u043e.',
        from: '\u041f\u0440\u043e\u0447\u0438\u0442\u0430\u043d\u043e \u0441 EPO Publication Server. \u0414\u043e\u043a\u0443\u043c\u0435\u043d\u0442 \u043f\u0440\u0438\u043d\u0430\u0434\u043b\u0435\u0436\u0438\u0442 \u0432\u0435\u0434\u043e\u043c\u0441\u0442\u0432\u0443, \u043d\u0435 \u043d\u0430\u043c.'},
    };
    /* The one line a person needs before reading the paragraph below: nothing on
       this page searches patents, and the three links are the manual route. The
       paragraph stays, because it says why; this says what to do. */
    var EP_LEAD = {
      en: 'Not searched here: these three open the register with your query in it, and the results are read on their site.',
      ar: 'مش بتتبحث هنا: التلاتة دول بيفتحوا السجل والاستعلام بتاعك جوّاه، والنتايج بتتقرا عندهم.',
      es: 'Aquí no se buscan: estos tres abren el registro con tu consulta dentro, y los resultados se leen en su sitio.',
      de: 'Hier wird nicht gesucht: Diese drei öffnen das Register mit Ihrer Suche darin, und die Treffer lesen Sie dort.',
      fr: 'Pas de recherche ici : ces trois ouvrent le registre avec votre requête dedans, et les résultats se lisent chez eux.',
      ru: 'Здесь не ищется: эти три открывают реестр с вашим запросом внутри, а результаты читаются у них.'
    };
    /* Hindi and Chinese, so the panel is written in every language the site
       serves rather than falling back to English inside a translated page. The
       Innovator page itself is still a stub in both, which is why nobody has seen
       this gap; it becomes visible the day the page is translated. */
    EP.hi = ['\u092a\u0947\u091f\u0947\u0902\u091f', '\u0907\u0938 \u092a\u0943\u0937\u094d\u0920 \u092a\u0930 \u092a\u0947\u091f\u0947\u0902\u091f \u0928\u0939\u0940\u0902 \u0916\u094b\u091c\u0947 \u091c\u093e\u0924\u0947: \u0930\u091c\u093f\u0938\u094d\u091f\u0930\u094b\u0902 \u0924\u0915 \u0938\u094d\u0935\u091a\u093e\u0932\u093f\u0924 \u0930\u093e\u0938\u094d\u0924\u094b\u0902 \u0915\u0947 \u0932\u093f\u090f \u092a\u0902\u091c\u0940\u0915\u0943\u0924 \u0915\u0941\u0902\u091c\u0940 \u091a\u093e\u0939\u093f\u090f, \u0914\u0930 \u092e\u0941\u092b\u093c\u094d\u0924 \u0935\u093e\u0932\u0947 \u0938\u094d\u0935\u091a\u093e\u0932\u093f\u0924 \u092a\u094d\u0930\u0936\u094d\u0928 \u0905\u0938\u094d\u0935\u0940\u0915\u093e\u0930 \u0915\u0930\u0924\u0947 \u0939\u0948\u0902\u0964 \u0928\u0940\u091a\u0947 \u0926\u093f\u092f\u093e \u0939\u0930 \u0932\u093f\u0902\u0915 \u090f\u0915 \u0938\u093e\u0930\u094d\u0935\u091c\u0928\u093f\u0915 \u0930\u091c\u093f\u0938\u094d\u091f\u0930 \u0928\u0908 \u091f\u0948\u092c \u092e\u0947\u0902 \u0916\u094b\u0932\u0924\u093e \u0939\u0948, \u0914\u0930 \u0906\u092a\u0915\u093e \u092a\u094d\u0930\u0936\u094d\u0928 \u0909\u0938\u0915\u0947 \u0938\u093e\u0925 \u091c\u093e\u0924\u093e \u0939\u0948\u0964 \u0935\u0947 \u0928\u0924\u0940\u091c\u0947 \u0906\u092a \u0935\u0939\u093e\u0902 \u092a\u0922\u093c\u0924\u0947 \u0939\u0948\u0902, \u092f\u0939\u093e\u0902 \u0928\u0939\u0940\u0902: \u092f\u0939 \u092a\u0943\u0937\u094d\u0920 \u092a\u0947\u091f\u0947\u0902\u091f \u0915\u0940 \u0915\u094b\u0908 \u0938\u0902\u0916\u094d\u092f\u093e, \u0936\u0940\u0930\u094d\u0937\u0915 \u092f\u093e \u091d\u0932\u0915 \u0928\u0939\u0940\u0902 \u0926\u093f\u0916\u093e\u0924\u093e, \u0915\u094d\u092f\u094b\u0902\u0915\u093f \u0909\u0938\u0928\u0947 \u0915\u0941\u091b \u0932\u093e\u092f\u093e \u0939\u0940 \u0928\u0939\u0940\u0902\u0964 \u090a\u092a\u0930 \u091c\u094b \u0939\u0948 \u0935\u0939 \u0916\u0941\u0932\u093e \u092a\u094d\u0930\u0915\u093e\u0936\u0928 \u0921\u0947\u091f\u093e \u0939\u0948: Crossref, OpenAlex, arXiv, DataCite, Semantic Scholar \u0914\u0930 Europe PMC\u0964 \u0938\u091f\u0940\u0915 \u0932\u0941\u0915\u0905\u092a EPO Publication Server \u0938\u0947 \u091c\u0935\u093e\u092c \u0926\u0947\u0924\u093e \u0939\u0948, \u091c\u094b \u0938\u093e\u0930\u094d\u0935\u091c\u0928\u093f\u0915 \u0939\u0948 \u0914\u0930 \u0909\u0938\u0947 \u0915\u0941\u0902\u091c\u0940 \u0928\u0939\u0940\u0902 \u091a\u093e\u0939\u093f\u090f; \u0935\u0939 \u0930\u091c\u093f\u0938\u094d\u091f\u0930 \u0928\u0939\u0940\u0902 \u0939\u0948, \u0914\u0930 \u092a\u0947\u091f\u0947\u0902\u091f \u0928\u0939\u0940\u0902 \u0916\u094b\u091c\u0947 \u091c\u093e\u0924\u0947\u0964', '{name} \u092e\u0947\u0902 \u0907\u0938 \u092a\u094d\u0930\u0936\u094d\u0928 \u0938\u0947 \u0916\u094b\u091c\u0947\u0902'];
    EP['zh-hans'] = ['\u4e13\u5229', '\u672c\u9875\u4e0d\u68c0\u7d22\u4e13\u5229\uff1a\u901a\u5f80\u5404\u767b\u8bb0\u5e93\u7684\u81ea\u52a8\u9014\u5f84\u9700\u8981\u6ce8\u518c\u5bc6\u94a5\uff0c\u800c\u514d\u8d39\u767b\u8bb0\u5e93\u4f1a\u62d2\u7edd\u81ea\u52a8\u67e5\u8be2\u3002\u4e0b\u9762\u7684\u6bcf\u4e2a\u94fe\u63a5\u90fd\u4f1a\u5728\u65b0\u6807\u7b7e\u9875\u6253\u5f00\u4e00\u4e2a\u516c\u5171\u767b\u8bb0\u5e93\uff0c\u5e76\u5e26\u4e0a\u4f60\u7684\u67e5\u8be2\u3002\u7ed3\u679c\u7531\u4f60\u5728\u90a3\u8fb9\u9605\u8bfb\uff0c\u4e0d\u5728\u8fd9\u91cc\uff1a\u672c\u9875\u4e0d\u663e\u793a\u4efb\u4f55\u4e13\u5229\u6570\u91cf\u3001\u6807\u9898\u6216\u9884\u89c8\uff0c\u56e0\u4e3a\u5b83\u6ca1\u6709\u53d6\u56de\u4efb\u4f55\u4e00\u6761\u3002\u4e0a\u9762\u7684\u4e00\u5207\u90fd\u662f\u516c\u5f00\u7684\u51fa\u7248\u6570\u636e\uff1aCrossref\u3001OpenAlex\u3001arXiv\u3001DataCite\u3001Semantic Scholar \u548c Europe PMC\u3002\u6309\u7f16\u53f7\u7684\u7cbe\u786e\u67e5\u8be2\u7531 EPO Publication Server \u56de\u7b54\uff0c\u5b83\u662f\u516c\u5f00\u7684\u3001\u4e0d\u9700\u8981\u5bc6\u94a5\uff1b\u90a3\u4e0d\u662f\u767b\u8bb0\u5e93\uff0c\u4e13\u5229\u5e76\u4e0d\u5728\u8fd9\u91cc\u68c0\u7d22\u3002', '\u7528\u8fd9\u4e2a\u67e5\u8be2\u5728 {name} \u4e2d\u68c0\u7d22'];
    EP_LEAD.hi = '\u092f\u0939\u093e\u0902 \u0928\u0939\u0940\u0902 \u0916\u094b\u091c\u093e \u091c\u093e\u0924\u093e: \u092f\u0947 \u0924\u0940\u0928 \u0930\u091c\u093f\u0938\u094d\u091f\u0930 \u0915\u094b \u0906\u092a\u0915\u0947 \u092a\u094d\u0930\u0936\u094d\u0928 \u0915\u0947 \u0938\u093e\u0925 \u0916\u094b\u0932\u0924\u0947 \u0939\u0948\u0902, \u0914\u0930 \u0928\u0924\u0940\u091c\u0947 \u0909\u0928\u0915\u0940 \u0938\u093e\u0907\u091f \u092a\u0930 \u092a\u0922\u093c\u0947 \u091c\u093e\u0924\u0947 \u0939\u0948\u0902\u0964';
    EP_LEAD['zh-hans'] = '\u8fd9\u91cc\u4e0d\u68c0\u7d22\uff1a\u4e0b\u9762\u4e09\u4e2a\u94fe\u63a5\u4f1a\u628a\u4f60\u7684\u67e5\u8be2\u5e26\u8fdb\u767b\u8bb0\u5e93\uff0c\u7ed3\u679c\u5728\u4ed6\u4eec\u7684\u7f51\u7ad9\u4e0a\u9605\u8bfb\u3002';
    EPX.hi = {label: '\u092a\u0947\u091f\u0947\u0902\u091f \u0938\u0902\u0916\u094d\u092f\u093e', button: '\u0938\u0902\u0916\u094d\u092f\u093e \u0938\u0947 \u0926\u0947\u0916\u0947\u0902', hint: '\u0910\u0938\u0940 \u0938\u0902\u0916\u094d\u092f\u093e \u091c\u094b \u0906\u092a\u0915\u0947 \u092a\u093e\u0938 \u092a\u0939\u0932\u0947 \u0938\u0947 \u0939\u0948\u0964 \u092f\u0939 \u0938\u0902\u0916\u094d\u092f\u093e \u0938\u0947 \u0926\u0947\u0916\u0928\u093e \u0939\u0948, \u0916\u094b\u091c \u0928\u0939\u0940\u0902\u0964', applicant: '\u0906\u0935\u0947\u0926\u0915', open: '\u0926\u0938\u094d\u0924\u093e\u0935\u0947\u091c\u093c \u0916\u094b\u0932\u0947\u0902', busy: 'EPO Publication Server \u0938\u0947 {n} \u092a\u0922\u093c\u093e \u091c\u093e \u0930\u0939\u093e \u0939\u0948...', bad: '\u092f\u0939 \u092f\u0942\u0930\u094b\u092a\u0940\u092f \u092a\u094d\u0930\u0915\u093e\u0936\u0928 \u0938\u0902\u0916\u094d\u092f\u093e \u0928\u0939\u0940\u0902 \u0939\u0948\u0964 \u090f\u0915 \u0938\u0902\u0916\u094d\u092f\u093e \u0932\u093f\u0916\u0947\u0902, \u091c\u0948\u0938\u0947 EP4369598A1 \u092f\u093e 4369598\u0964', none: 'EPO Publication Server \u0928\u0947 {n} \u0915\u0947 \u0932\u093f\u090f \u0915\u094b\u0908 \u0926\u0938\u094d\u0924\u093e\u0935\u0947\u091c\u093c \u0928\u0939\u0940\u0902 \u0926\u093f\u092f\u093e\u0964 \u0907\u0938\u0915\u093e \u092e\u0924\u0932\u092c \u0939\u094b \u0938\u0915\u0924\u093e \u0939\u0948 \u0915\u093f \u0938\u0902\u0916\u094d\u092f\u093e \u092a\u094d\u0930\u0915\u093e\u0936\u093f\u0924 \u0928\u0939\u0940\u0902 \u0939\u0948, \u092f\u093e \u0938\u0902\u0916\u094d\u092f\u093e \u092f\u093e \u092a\u094d\u0930\u0915\u093e\u0930 \u0917\u093c\u0932\u0924 \u0939\u0948\u0964 \u092f\u0939 \u092a\u0943\u0937\u094d\u0920 \u0907\u0928\u092e\u0947\u0902 \u092b\u093c\u0930\u094d\u0915\u093c \u0928\u0939\u0940\u0902 \u0915\u0930 \u0938\u0915\u0924\u093e\u0964', down: 'EPO Publication Server \u0928\u0947 \u091c\u0935\u093e\u092c \u0928\u0939\u0940\u0902 \u0926\u093f\u092f\u093e, \u0907\u0938\u0932\u093f\u090f \u0915\u0941\u091b \u092d\u0940 \u0924\u092f \u0928\u0939\u0940\u0902 \u0939\u0941\u0906\u0964', from: 'EPO Publication Server \u0938\u0947 \u092a\u0922\u093c\u093e \u0917\u092f\u093e\u0964 \u0926\u0938\u094d\u0924\u093e\u0935\u0947\u091c\u093c \u0909\u0938 \u0915\u093e\u0930\u094d\u092f\u093e\u0932\u092f \u0915\u093e \u0939\u0948, \u0939\u092e\u093e\u0930\u093e \u0928\u0939\u0940\u0902\u0964'};
    EPX['zh-hans'] = {label: '\u4e13\u5229\u53f7', button: '\u6309\u53f7\u67e5\u8be2', hint: '\u4e00\u4e2a\u4f60\u5df2\u7ecf\u6709\u7684\u53f7\u7801\u3002\u8fd9\u662f\u6309\u53f7\u67e5\u8be2\uff0c\u4e0d\u662f\u68c0\u7d22\u3002', applicant: '\u7533\u8bf7\u4eba', open: '\u6253\u5f00\u6587\u4ef6', busy: '\u6b63\u5728\u4ece EPO Publication Server \u8bfb\u53d6 {n}...', bad: '\u8fd9\u4e0d\u662f\u6b27\u6d32\u516c\u5f00\u53f7\u3002\u8bf7\u8f93\u5165\u4e00\u4e2a\u53f7\u7801\uff0c\u4f8b\u5982 EP4369598A1 \u6216 4369598\u3002', none: 'EPO Publication Server \u6ca1\u6709\u8fd4\u56de {n} \u7684\u6587\u4ef6\u3002\u8fd9\u53ef\u80fd\u610f\u5473\u7740\u8be5\u53f7\u5c1a\u672a\u516c\u5f00\uff0c\u6216\u8005\u53f7\u7801\u6216\u79cd\u7c7b\u6709\u8bef\u3002\u672c\u9875\u65e0\u6cd5\u533a\u5206\u3002', down: 'EPO Publication Server \u6ca1\u6709\u56de\u5e94\uff0c\u6240\u4ee5\u4ec0\u4e48\u90fd\u4e0d\u80fd\u786e\u5b9a\u3002', from: '\u8bfb\u53d6\u81ea EPO Publication Server\u3002\u6587\u4ef6\u5c5e\u4e8e\u8be5\u5c40\uff0c\u4e0d\u5c5e\u4e8e\u6211\u4eec\u3002'};

    /* What the panel says when the register did answer and the rows are below. It names the
       European register because that is the one that answers a topic without a key; the
       United States one is behind a key and is asked separately. */
    var EP_SEARCHED = {
      en: "Searched at the public patent registers; the results are below.",
      ar: "\u0627\u062a\u0628\u062d\u062b \u0641\u064a \u0633\u062c\u0644\u0627\u062a \u0627\u0644\u0628\u0631\u0627\u0621\u0627\u062a \u0627\u0644\u0639\u0627\u0645\u0629\u061b \u0627\u0644\u0646\u062a\u0627\u0626\u062c \u062a\u062d\u062a.",
      es: "Buscado en los registros p\u00fablicos de patentes; los resultados est\u00e1n abajo.",
      de: "In den \u00f6ffentlichen Patentregistern gesucht; die Treffer stehen unten.",
      fr: "Recherch\u00e9 dans les registres publics des brevets ; les r\u00e9sultats sont ci-dessous.",
      ru: "\u041f\u043e\u0438\u0441\u043a \u0432 \u043e\u0442\u043a\u0440\u044b\u0442\u044b\u0445 \u043f\u0430\u0442\u0435\u043d\u0442\u043d\u044b\u0445 \u0440\u0435\u0435\u0441\u0442\u0440\u0430\u0445; \u0440\u0435\u0437\u0443\u043b\u044c\u0442\u0430\u0442\u044b \u043d\u0438\u0436\u0435.",
      hi: "\u0938\u093e\u0930\u094d\u0935\u091c\u0928\u093f\u0915 \u092a\u0947\u091f\u0947\u0902\u091f \u0930\u091c\u093f\u0938\u094d\u091f\u0930\u094b\u0902 \u092e\u0947\u0902 \u0916\u094b\u091c\u093e \u0917\u092f\u093e; \u0928\u0924\u0940\u091c\u0947 \u0928\u0940\u091a\u0947 \u0939\u0948\u0902\u0964",
      'zh-hans': "\u5df2\u5728\u516c\u5f00\u4e13\u5229\u767b\u8bb0\u5e93\u4e2d\u68c0\u7d22\uff1b\u7ed3\u679c\u5728\u4e0b\u9762\u3002",
    };
    /* Two ways an empty patent list can happen, and neither of them is "there are no
       patents on this". One says the register answered and found nothing on its titles; the
       other says it did not answer. Written in every language the site serves. */
    var EP_STATE = {
      en: {"empty": "The registers answered and returned no patent for these words. They search publication titles, and that is not a statement that no patent exists.", "failed": "The patent registers did not answer in time, so no patents are shown. Nothing is concluded about what exists."},
      ar: {"empty": "\u0627\u0644\u0633\u062c\u0644\u0627\u062a \u0631\u062f\u0651\u062a \u0648\u0645\u0641\u064a\u0634 \u0628\u0631\u0627\u0621\u0629 \u0628\u0627\u0644\u0643\u0644\u0645\u0627\u062a \u062f\u064a. \u0628\u062a\u062f\u0648\u0651\u0631 \u0641\u064a \u0639\u0646\u0627\u0648\u064a\u0646 \u0627\u0644\u0646\u0634\u0631\u060c \u0648\u062f\u0647 \u0645\u0634 \u0645\u0639\u0646\u0627\u0647 \u0625\u0646 \u0645\u0641\u064a\u0634 \u0628\u0631\u0627\u0621\u0629 \u0645\u0648\u062c\u0648\u062f\u0629.", "failed": "\u0633\u062c\u0644\u0627\u062a \u0627\u0644\u0628\u0631\u0627\u0621\u0627\u062a \u0645\u062c\u0627\u0648\u0628\u062a\u0634 \u0641\u064a \u0627\u0644\u0648\u0642\u062a\u060c \u0641\u0645\u0641\u064a\u0634 \u0628\u0631\u0627\u0621\u0627\u062a \u0645\u0639\u0631\u0648\u0636\u0629. \u0645\u0634 \u0628\u0646\u0633\u062a\u0646\u062a\u062c \u062d\u0627\u062c\u0629 \u0639\u0646 \u0627\u0644\u0644\u064a \u0645\u0648\u062c\u0648\u062f."},
      es: {"empty": "Los registros respondieron y no devolvieron ninguna patente para estas palabras. Buscan en t\u00edtulos de publicaciones; eso no significa que no exista ninguna patente.", "failed": "Los registros de patentes no respondieron a tiempo, as\u00ed que no se muestran patentes. No se concluye nada sobre lo que existe."},
      de: {"empty": "Die Register haben geantwortet und f\u00fcr diese W\u00f6rter kein Patent gefunden. Sie durchsuchen Publikationstitel; das hei\u00dft nicht, dass es kein Patent gibt.", "failed": "Die Patentregister haben nicht rechtzeitig geantwortet, daher werden keine Patente gezeigt. \u00dcber das, was existiert, wird nichts geschlossen."},
      fr: {"empty": "Les registres ont r\u00e9pondu et n\u2019ont renvoy\u00e9 aucun brevet pour ces mots. Ils cherchent dans les titres des publications ; cela ne veut pas dire qu\u2019aucun brevet existe.", "failed": "Les registres des brevets n\u2019ont pas r\u00e9pondu \u00e0 temps, donc aucun brevet n\u2019est affich\u00e9. Rien n\u2019est conclu sur ce qui existe."},
      ru: {"empty": "\u0420\u0435\u0435\u0441\u0442\u0440\u044b \u043e\u0442\u0432\u0435\u0442\u0438\u043b\u0438 \u0438 \u043d\u0435 \u043d\u0430\u0448\u043b\u0438 \u043f\u0430\u0442\u0435\u043d\u0442\u0430 \u043f\u043e \u044d\u0442\u0438\u043c \u0441\u043b\u043e\u0432\u0430\u043c. \u041e\u043d\u0438 \u0438\u0449\u0443\u0442 \u043f\u043e \u0437\u0430\u0433\u043e\u043b\u043e\u0432\u043a\u0430\u043c \u043f\u0443\u0431\u043b\u0438\u043a\u0430\u0446\u0438\u0439; \u044d\u0442\u043e \u043d\u0435 \u0437\u043d\u0430\u0447\u0438\u0442, \u0447\u0442\u043e \u043f\u0430\u0442\u0435\u043d\u0442\u0430 \u043d\u0435 \u0441\u0443\u0449\u0435\u0441\u0442\u0432\u0443\u0435\u0442.", "failed": "\u041f\u0430\u0442\u0435\u043d\u0442\u043d\u044b\u0435 \u0440\u0435\u0435\u0441\u0442\u0440\u044b \u043d\u0435 \u043e\u0442\u0432\u0435\u0442\u0438\u043b\u0438 \u0432\u043e\u0432\u0440\u0435\u043c\u044f, \u043f\u043e\u044d\u0442\u043e\u043c\u0443 \u043f\u0430\u0442\u0435\u043d\u0442\u044b \u043d\u0435 \u043f\u043e\u043a\u0430\u0437\u0430\u043d\u044b. \u041e \u0442\u043e\u043c, \u0447\u0442\u043e \u0441\u0443\u0449\u0435\u0441\u0442\u0432\u0443\u0435\u0442, \u043d\u0438\u0447\u0435\u0433\u043e \u043d\u0435 \u0443\u0442\u0432\u0435\u0440\u0436\u0434\u0430\u0435\u0442\u0441\u044f."},
      hi: {"empty": "\u0930\u091c\u093f\u0938\u094d\u091f\u0930\u094b\u0902 \u0928\u0947 \u091c\u0935\u093e\u092c \u0926\u093f\u092f\u093e \u0914\u0930 \u0907\u0928 \u0936\u092c\u094d\u0926\u094b\u0902 \u092a\u0930 \u0915\u094b\u0908 \u092a\u0947\u091f\u0947\u0902\u091f \u0928\u0939\u0940\u0902 \u092e\u093f\u0932\u093e\u0964 \u0935\u0947 \u092a\u094d\u0930\u0915\u093e\u0936\u0928 \u0936\u0940\u0930\u094d\u0937\u0915\u094b\u0902 \u092e\u0947\u0902 \u0916\u094b\u091c\u0924\u0947 \u0939\u0948\u0902; \u0907\u0938\u0915\u093e \u092e\u0924\u0932\u092c \u092f\u0939 \u0928\u0939\u0940\u0902 \u0915\u093f \u0915\u094b\u0908 \u092a\u0947\u091f\u0947\u0902\u091f \u092e\u094c\u091c\u0942\u0926 \u0928\u0939\u0940\u0902 \u0939\u0948\u0964", "failed": "\u092a\u0947\u091f\u0947\u0902\u091f \u0930\u091c\u093f\u0938\u094d\u091f\u0930\u094b\u0902 \u0928\u0947 \u0938\u092e\u092f \u092a\u0930 \u091c\u0935\u093e\u092c \u0928\u0939\u0940\u0902 \u0926\u093f\u092f\u093e, \u0907\u0938\u0932\u093f\u090f \u0915\u094b\u0908 \u092a\u0947\u091f\u0947\u0902\u091f \u0928\u0939\u0940\u0902 \u0926\u093f\u0916\u093e\u092f\u093e \u0917\u092f\u093e\u0964 \u091c\u094b \u092e\u094c\u091c\u0942\u0926 \u0939\u0948 \u0909\u0938\u0915\u0947 \u092c\u093e\u0930\u0947 \u092e\u0947\u0902 \u0915\u0941\u091b \u0924\u092f \u0928\u0939\u0940\u0902 \u0915\u093f\u092f\u093e \u0917\u092f\u093e\u0964"},
      'zh-hans': {"empty": "\u767b\u8bb0\u5e93\u5df2\u4f5c\u7b54\uff0c\u4f46\u6ca1\u6709\u4e3a\u8fd9\u4e9b\u8bcd\u627e\u5230\u4e13\u5229\u3002\u5b83\u4eec\u68c0\u7d22\u7684\u662f\u516c\u5f00\u6587\u4ef6\u7684\u6807\u9898\uff1b\u8fd9\u4e0d\u4ee3\u8868\u4e0d\u5b58\u5728\u4e13\u5229\u3002", "failed": "\u4e13\u5229\u767b\u8bb0\u5e93\u6ca1\u6709\u53ca\u65f6\u4f5c\u7b54\uff0c\u56e0\u6b64\u4e0d\u663e\u793a\u4e13\u5229\u3002\u5bf9\u6240\u5b58\u5728\u7684\u5185\u5bb9\u4e0d\u4f5c\u4efb\u4f55\u7ed3\u8bba\u3002"},
    };
    var epLead = document.createElement('p');
    epLead.className = 'iv-patent-lead';
    epLead.textContent = EP_LEAD[document.documentElement.lang] || EP_LEAD.en;

    var epx = EPX[document.documentElement.lang] || EPX.en;
    var epCopy = EP[document.documentElement.lang] || EP.en;
    var epPanel = document.createElement('section'), epTitle = document.createElement('h3'), epIntro = document.createElement('p');
    epPanel.id = 'iv-public-patents';
    epTitle.textContent = epCopy[0];
    epIntro.textContent = epCopy[1];
    var epLinks = document.createElement('ul');
    var epAnchors = [];
    [
      ['https://patents.google.com/', 'Google Patents'],
      ['https://worldwide.espacenet.com/patent/search', 'Espacenet'],
      ['https://www.lens.org/lens/search/patent/list', 'The Lens'],
    ].forEach(function (link) {
      var item = document.createElement('li'), anchor = document.createElement('a');
      anchor.href = link[0]; anchor.rel = 'noopener noreferrer'; anchor.target = '_blank';
      anchor.textContent = link[1];
      epAnchors.push([anchor, link[0], link[1]]);
      item.append(anchor); epLinks.append(item);
    });
    /* One number in, the record the office publishes for it out. The box takes a
       number and nothing else, and the paragraph above still says patents are not
       searched here, because this cannot search. */
    var epForm = document.createElement('form');
    epForm.id = 'iv-patent-form';
    epForm.noValidate = true;
    var epLabel = document.createElement('label');
    epLabel.htmlFor = 'iv-patent-number';
    epLabel.textContent = epx.label;
    var epInput = document.createElement('input');
    epInput.id = 'iv-patent-number';
    epInput.type = 'text';
    epInput.autocomplete = 'off';
    epInput.dir = 'ltr';
    epInput.placeholder = 'EP4369598A1';
    var epGo = document.createElement('button');
    epGo.type = 'submit';
    epGo.className = 'btn ghost small';
    epGo.textContent = epx.button;
    var epHint = document.createElement('p');
    epHint.className = 'pd-note';
    epHint.textContent = epx.hint;
    var epOut = document.createElement('div');
    epOut.id = 'iv-patent-result';
    epOut.setAttribute('aria-live', 'polite');
    epForm.append(epLabel, epInput, epGo, epHint, epOut);
    epForm.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var asked = (epInput.value || '').trim();
      if (!asked) { epInput.focus(); return; }
      say(epOut, fmt(epx.busy, { n: asked }), 'busy');
      epGo.disabled = true;
      post('/api/innovator/patent', { number: asked }).then(function (res) {
        epGo.disabled = false;
        var data = (res && res.body) || {};
        if (data.ok && data.record) {
          var r = data.record;
          epOut.replaceChildren();
          var head = document.createElement('p');
          head.className = 'iv-patent-head';
          head.textContent = [r.publication || asked, r.date || ''].filter(Boolean).join(' \u00b7 ');
          var title = document.createElement('p');
          title.className = 'rt';
          title.textContent = r.title || '';
          var who = document.createElement('p');
          who.className = 'pd-note';
          who.textContent = r.applicant ? epx.applicant + ': ' + r.applicant : '';
          var doc = document.createElement('p');
          if (data.url) {
            var link = document.createElement('a');
            link.href = data.url; link.rel = 'noopener'; link.target = '_blank';
            link.textContent = epx.open;
            doc.append(link);
          }
          var from = document.createElement('p');
          from.className = 'pd-note';
          from.textContent = epx.from;
          epOut.append(head, title, who, doc, from);
          return;
        }
        var why = data.reason === 'not_a_number' ? epx.bad
          : (data.reason === 'unreachable' || data.reason === 'rate_limited' || data.reason === 'unreadable') ? epx.down
            : fmt(epx.none, { n: asked });
        say(epOut, why, 'warn');
      }).catch(function () {
        epGo.disabled = false;
        say(epOut, epx.down, 'warn');
      });
    });
    /* Which registers were asked and what each returned, as a line of text. A
       register waiting on a key is not a zero and not an error: it is a source that
       has not answered yet, and the line says which and why. */
    var epSources = document.createElement('p');
    epSources.className = 'pd-note';
    epSources.id = 'iv-patent-sources';
    epSources.setAttribute('aria-live', 'polite');
    var classRef = document.createElement('p');
    classRef.className = 'pd-note';
    var classArabic = document.documentElement.lang === 'ar';
    classRef.textContent = classArabic ? 'مراجع التصنيف الرسمية (روابط فقط): نسخة CPC 2026.08؛ نسخة 2027.01 مُعلنة مسبقًا، ويبدأ تطبيقها في 1 يناير 2027. لا تُستخدم هذه المراجع تلقائيًا في البحث.' : 'Official classification references (links only): CPC 2026.08; 2027.01 was prereleased for entry into force on 1 January 2027. These references are not automatically used for the search.';
    [['https://www.cooperativepatentclassification.org/cpcSchemeAndDefinitions/bulk','CPC — official bulk resources'],['https://www.cooperativepatentclassification.org/CPCRevisions/prereleases','CPC — prerelease / CPC to IPC concordance'],['https://www.cooperativepatentclassification.org/cpcSchemeAndDefinitions/CPCopenLinkedData','CPC linked open data — official resource']].forEach(function(entry){ var separator = document.createElement('span'); separator.textContent = ' · '; classRef.append(separator); var link = document.createElement('a'); link.href = entry[0]; link.rel = 'noopener noreferrer'; link.target = '_blank'; link.textContent = entry[1]; classRef.append(link); });
    epPanel.append(epTitle, epLead, epIntro, epSources, epLinks, epForm);
    epPanel.append(classRef);

    sourceName = function (name) {
      if (name === 'EPO Linked Open Data') return L('iv_src_epo', 'EPO Linked Open Data');
      if (name === 'USPTO Open Data Portal') return L('iv_src_uspto', 'USPTO Open Data Portal');
      return name;
    };
    paintPatentSources = function () {
      if (!epSources) return;
      if (!patentSources.length) { epSources.textContent = ''; epSources.hidden = true; return; }
      epSources.hidden = false;
      epSources.textContent = patentSources.map(function (src) {
        var name = sourceName(src.source);
        if (src.ok) return name + ': ' + (src.count || 0);
        if (src.state === 'needs_key') {
          return name + ': ' + L('iv_src_waiting', 'waiting for a free key, which the site owner sets up with an identity check');
        }
        if (src.state === 'timeout' || src.state === 'still_scanning') return name + ': ' + L('iv_src_timeout', 'did not answer in time');
        return name + ': ' + L('iv_src_failed', 'did not answer');
      }).join(' \u00b7 ') + ' \u00b7 ' + L('iv_families', 'Families are collapsed: one row per invention, with the other publication numbers on the row.')
        + (patentSearchedOn ? ' \u00b7 ' + fmt(L('iv_searched_on', 'The register was searched on {w}.'), { w: patentSearchedOn }) : '')
        /* How fresh the rows are, said plainly: they are kept so the second search is
           instant, and a kept row must not pass itself off as a live one. */
        + (patentIndexAt ? ' \u00b7 ' + fmt(L('iv_index_fetched', 'These rows were read from the register on {d}; they are kept so the next search of this topic is instant.'), { d: patentIndexAt }) : '');
    };
    var EP_CUTOFF = {
      en: ['No returned patent metadata meets the selected cutoff.', 'Display uses known publication dates on or before {date}. Returned later: {after}; missing or unverified dates: {unknown}. Source counts may be unfiltered.'],
      ar: ['لا توجد بيانات براءات مسترجعة مطابقة للتاريخ المحدد.', 'العرض يقتصر على تواريخ النشر المعروفة حتى {date}. تواريخ لاحقة: {after}؛ تواريخ ناقصة أو غير متحققة: {unknown}. قد تكون أعداد المصادر غير مفلترة.'],
      de: ['Keine zurückgegebenen Patentmetadaten erfüllen den Stichtag.', 'Angezeigt werden bekannte Veröffentlichungsdaten bis {date}. Spätere Daten: {after}; fehlende oder ungeprüfte Daten: {unknown}. Quellenzahlen können ungefiltert sein.'],
      es: ['Ningún metadato de patente devuelto cumple la fecha límite seleccionada.', 'Se muestran fechas de publicación conocidas hasta {date}. Fechas posteriores: {after}; faltantes o sin verificar: {unknown}. Los recuentos de fuentes pueden no estar filtrados.'],
      fr: ['Aucune métadonnée de brevet renvoyée ne respecte la date limite choisie.', 'Affichage des dates de publication connues jusqu’au {date}. Dates ultérieures : {after} ; dates manquantes ou non vérifiées : {unknown}. Les nombres par source peuvent être non filtrés.'],
      ru: ['Ни одна из полученных записей о патентах не соответствует выбранной предельной дате.', 'Показаны известные даты публикации не позднее {date}. Более поздние: {after}; отсутствующие или непроверенные: {unknown}. Числа по источникам могут быть без фильтра.'],
      hi: ['लौटे पेटेंट मेटाडेटा में कोई रिकॉर्ड चुनी गई अंतिम तारीख से मेल नहीं खाता।', '{date} तक की ज्ञात प्रकाशन तारीखें दिखाई जाती हैं। बाद की तारीखें: {after}; अनुपलब्ध या असत्यापित तारीखें: {unknown}। स्रोत की गिनती बिना फ़िल्टर हो सकती है।'],
      'zh-hans': ['返回的专利元数据均不符合所选截止日期。', '仅显示已知发布日期不晚于 {date} 的记录。晚于截止日期：{after}；日期缺失或未经核实：{unknown}。来源计数可能未经筛选。']
    };
    paintPatentState = function (rows, state, cutoffSummary) {
      var lang = document.documentElement.lang;
      var searched = !!(rows && rows.length);
      var say = EP_STATE[lang] || EP_STATE.en;
      var cutoffCopy = EP_CUTOFF[lang] || EP_CUTOFF.en;
      var labels = {
        en: 'Publication dates', ar: 'تواريخ النشر', fr: 'Dates de publication',
        es: 'Fechas de publicación', de: 'Veröffentlichungsdaten', ru: 'Даты публикации',
        hi: 'प्रकाशन तिथियाँ', 'zh-hans': '公开日期'
      };
      var windowNote = '';
      if (cutoffSummary && cutoffSummary.from) {
        windowNote = (labels[lang] || labels.en) + ' [' + cutoffSummary.from + ' … ' +
          (cutoffSummary.date || '∞') + ']';
      }
      /* An empty answer is not the same as no answer. When the register was read and held
         nothing, the line says when it was read, so a reader is not left with a spinner's
         worth of doubt; when the scan is still running, it says that instead. */
      var checked = '';
      if (!searched && state === 'empty') {
        if (patentPending) checked = ' ' + L('iv_index_pending', 'The register needs about a minute for wording it has not read before, so nothing from this visit was kept. Try fewer words, or come back later.');
        else if (patentIndexAt) {
          var when = '';
          try { when = new Date(patentIndexAt).toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' }); } catch (e) { when = ''; }
          if (when) checked = ' ' + fmt(L('iv_index_checked', 'Checked at {t}; nothing on the EPO register under this wording.'), { t: when });
        }
      }
      epLead.textContent = state === 'skipped' ? (lang === 'ar' ? 'لم يُبحث عن البراءات لأنك طلبت رقم DOI لورقة محددة.' : 'Patent search skipped for this exact paper DOI.') : (searched ? (EP_SEARCHED[lang] || EP_SEARCHED.en)
        : state === 'cutoff-empty' ? cutoffCopy[0]
        : state === 'empty' ? say.empty
        : state === 'failed' ? say.failed
        : (EP_LEAD[lang] || EP_LEAD.en)) + checked + (cutoffSummary ? ' ' + (windowNote || fmt(cutoffCopy[1], cutoffSummary)) : '');
      /* The paragraph explains why nothing is searched. Over a list of searched records, or
         over a register that was asked, it would be false, so it steps aside. */
      epIntro.hidden = searched || state === 'empty' || state === 'cutoff-empty' || state === 'failed' || state === 'skipped';
    };
    srcEl.before(epPanel);
    /* The query the person typed travels in the URL they click. Their own browser
       opens the register, so nothing here calls a patent register: this is a link,
       not a search. No count, title or preview is printed, because none was
       fetched; a number on this page would be invented. Three registers were
       checked to take a query in the URL on 22 December 2026: Google Patents,
       Espacenet and The Lens. PATENTSCOPE redirected to its plain form, so it is
       not offered with a query. The panel is built once and repainted on each
       search, because it is created before any query exists. */
    paintPatentLinks = function (topic) {
      var q = topic ? '?q=' + encodeURIComponent(topic) : '';
      epAnchors.forEach(function (a) {
        a[0].href = a[1] + q;
        a[0].textContent = topic ? epCopy[2].replace('{name}', a[2]) : a[2];
      });
    };
    /* end of the public-patents panel */
  }

  function sameDossierEntry(a, b) {
    var left = String(a.doi || '').trim().toLowerCase(), right = String(b.doi || '').trim().toLowerCase();
    if (left && right) return left === right;
    if (a.id && b.id) {
      // Local identifiers can repeat across registers. Saved rows call this field register.
      var ar = a.source || a.register || '', br = b.source || b.register || '';
      return a.id === b.id && ar === br;
    }
    if (a.url && b.url) return a.url === b.url;
    if (left || right || a.id || b.id || a.url || b.url) return false;
    return a.title === b.title && a.author === b.author && a.year === b.year &&
      (a.source || a.register || '') === (b.source || b.register || '') &&
      (a.iso || a.date || '') === (b.iso || b.date || '');
  }

  function renderResults() {
    listEl.innerHTML = '';
    var onlyReadable = !!(readEl && readEl.checked);
    papers.forEach(function (p) {
      if (onlyReadable && !usable(p)) return;
      var has = dossier.some(function (d) { return sameDossierEntry(d, p); });
      var li = document.createElement('li');
      /* Each fact is its own span: the row's flex gap spaces them, so a narrow
         screen wraps between facts instead of running them together. */
      var meta = [
        p.author ? esc(p.author) + (p.authorCount > 1 ? ' +' + (p.authorCount - 1) : '') : '',
        p.journal ? esc(p.journal) : '',
        p.dateStatus === 'conflicting' ? esc(L('iv_date_conflict', 'Sources disagree on the date'))
          : p.date && Array.isArray(p.dateSources) && p.dateSources.length
            ? '<bdi>' + esc(p.date + ' · ' + p.dateSources.join(', ')) + '</bdi>'
            : p.year ? esc(p.year) : '',
        cutoffExplanation(p.rangeStatus) ? '<span class="iv-read" data-read="0">' + esc(cutoffExplanation(p.rangeStatus)) + '</span>' : '',
        p.type ? esc(typeLabel(p.type)) : '',
        p.source ? '<bdi class="prov">' + esc(p.source) + '</bdi>' : '',
        usable(p)
          ? (textState(p) === 'text'
            ? '<span class="iv-read" data-read="1">' + esc(L('iv_read_yes', 'text this page can read')) + '</span>'
            : '<span class="iv-read" data-read="unknown">' + esc(L('iv_read_unknown', 'no text on this card; the open copy may have it, unknown until sent')) + '</span>')
          : readable(p)
            ? '<span class="iv-read" data-read="0">' + esc(L('iv_read_nocite', 'text this page can read, no DOI to cite')) + '</span>'
            : '<span class="iv-read" data-read="0">' + esc(L('iv_read_no', 'metadata only, no text to read')) + '</span>',
        p.cited ? esc(fmt(L('cited', 'cited {n}'), { n: p.cited })) : '',
        p.oa ? esc(L('oa', 'open access copy')) : ''
      ].filter(Boolean).map(function (x) { return '<span>' + x + '</span>'; }).join('');
      li.innerHTML = '<p class="rt">' + esc(p.title) + '</p>' +
        '<div class="rm">' + meta +
        (p.doi || arxivIdOf(p) ? '<span><a href="' + citeUrl(p) + '" rel="noopener"><bdi dir="ltr">' + esc(citeLabel(p)) + '</bdi></a></span>'
          : p.url ? '<span><a href="' + esc(p.url) + '" rel="noopener">' + esc(p.source || p.url) + '</a></span>' : '') +
        '</div>' + (p.abstract ? '<p class="abs" hidden>' + esc(p.abstract) + '</p>' : '');
      var acts = document.createElement('div'); acts.className = 'acts';
      var tick = document.createElement('label'); tick.className = 'tick';
      var cb = document.createElement('input');
      cb.type = 'checkbox'; cb.checked = !!picked[p.id];
      cb.setAttribute('aria-label', fmt(L('pick_one', 'Select {s}'), { s: p.title }));
      /* Only a record this page can read and Studio will accept may be ticked. The
         audit found forty-five metadata-only rows tickable on a live query, and a
         tick is a promise that the next step can use the record. */
      var why = '';
      if (!usable(p)) {
        cb.disabled = true;
        cb.checked = false;
        if (picked[p.id]) { delete picked[p.id]; }
        why = p.retracted ? L('pick_retracted', 'Retracted, so it cannot be selected')
          : cutoffExplanation(p.rangeStatus) || L('pick_meta', 'Metadata only: no readable text, so it cannot be selected');
        cb.title = why;
      }
      cb.addEventListener('change', function () {
        if (cb.checked && pickedIds().length >= 8) {
          cb.checked = false;
          say(statusEl, L('sel_max', 'Eight records at a time. Untick one first.'), 'warn');
          return;
        }
        picked[p.id] = cb.checked;
        paintSelection();
      });
      tick.appendChild(cb);
      tick.appendChild(document.createTextNode(' ' + L('pick', 'Select')));
      if (why) {
        var note = document.createElement('span');
        note.className = 'iv-meta'; note.dir = 'auto'; note.textContent = ' \u00b7 ' + why;
        tick.appendChild(note);
      }
      acts.appendChild(tick);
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
        if (!dossier.some(function (d) { return sameDossierEntry(d, p); })) dossier.push(keep(p));
        writeArr(DSTORE, dossier);
        b.textContent = L('added', 'In dossier'); b.disabled = true; paintDossier();
      });
      acts.appendChild(b); li.appendChild(acts); listEl.appendChild(li);
    });
  }

  function patentKey(pt) { return pt ? (pt.publicationNumber || pt.number || '') : ''; }
  function hasPatent(pt) {
    var k = patentKey(pt);
    return !!k && dossierPatents.some(function (x) { return patentKey(x) === k; });
  }
  /* A patent row is a candidate; the button is the decision. Only a patent a person
     added is exported, so a search never writes nineteen records into a dossier that
     said four. */
  function wirePatentAddButtons() {
    if (!srcEl) return;
    Array.prototype.forEach.call(srcEl.querySelectorAll('li[data-state="patent"]'), function (li) {
      var number = li.getAttribute('data-number') || '';
      if (!number) return;
      var pt = patents.filter(function (x) { return patentKey(x) === number; })[0];
      if (!pt) return;
      var added = hasPatent(pt);
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'btn ghost small';
      b.textContent = added ? L('added', 'In dossier') : L('attach', 'Add to dossier');
      b.disabled = added;
      b.setAttribute('aria-label', b.textContent + ' ' + number);
      b.addEventListener('click', function () {
        dossierPatents = readArr(PSTORE);
        if (!dossierPatents.some(function (x) { return patentKey(x) === number; })) dossierPatents.push(pt);
        writeArr(PSTORE, dossierPatents);
        b.textContent = L('added', 'In dossier'); b.disabled = true;
        paintDossier(); paintEvidence();
      });
      li.appendChild(b);
    });
  }
  /* A patent row arrives from the registers with publicationNumber and dates.publication,
     not with number and date. Reading the second pair only is why an exported patent used
     to carry "ID - undefined" and "DA - undefined": the fields the export printed were
     never the fields the register sent. Both shapes are read here. */
  /* Publication kind depends on issuing authority. The category is metadata,
     not confirmation of claim text, status, or availability. */
  function patentPublicationMeta(pt) {
    var number = pt.publicationNumber || pt.number || '';
    var date = (pt.dates && pt.dates.publication) || pt.date || '';
    var kind = pt.kind || '';
    var match = typeof number === 'string' && number.match(/^(EP|WO|US)(\d+)([AB][1-9])$/);
    if (match && ((match[1] === 'EP' && match[2].length !== 7) || (match[1] === 'WO' && match[2].length !== 10))) match = null;
    var authority = match ? match[1] : '';
    var category = 'unresolved';
    if (match && kind === match[3]) {
      if (authority === 'EP' && kind === 'A4') category = 'supplementary_european_search_report';
      if (authority === 'EP' && kind === 'A3') category = 'later_search_report';
      if (authority === 'WO' && kind === 'A3') category = 'later_international_search_report';
      if (authority === 'WO' && kind === 'A4') category = 'article_19_amendments_or_statement';
    }
    return { number: number, date: date, kind: kind, authority: authority, category: category };
  }
  function patentCategoryWords(meta) {
    var labels = {
      supplementary_european_search_report: 'Supplementary European search report',
      later_search_report: 'Later European search report',
      later_international_search_report: 'Later international search report',
      article_19_amendments_or_statement: 'Article 19 amended claims and/or statement',
      unresolved: 'Publication subtype not verified'
    };
    var ar = {
      supplementary_european_search_report: 'تقرير بحث أوروبي تكميلي',
      later_search_report: 'تقرير بحث أوروبي لاحق',
      later_international_search_report: 'تقرير بحث دولي لاحق',
      article_19_amendments_or_statement: 'مطالبات معدلة و/أو بيان وفق المادة 19',
      unresolved: 'نوع النشر التفصيلي غير متحقق'
    };
    return (document.documentElement.lang === 'ar' ? ar : labels)[meta.category];
  }
  function patentDossierRows() {
    return dossierPatents.map(function (pt) {
      var meta = patentPublicationMeta(pt);
      return { number: meta.number, kind: meta.kind, date: meta.date, authority: meta.authority, category: meta.category, source: pt.source || '', url: pt.url || '',
        state: 'metadata_only', text: 'not checked', retrieved: pt.retrieved || '' };
    });
  }

  function dossierText() {
    var head = 'Atlas Workbench · Innovator dossier · ' + stamp().slice(0, 10);
    var body = dossier.map(function (p, i) {
      var meta = [p.author, p.journal, p.year].filter(Boolean).join(' · ') +
        (p.cited ? (p.author || p.journal || p.year ? ' · ' : '') + fmt(L('cited', 'cited {n}'), { n: p.cited }) : '');
      var lines = [(i + 1) + '. ' + p.title];
      if (meta) lines.push('   ' + meta);
      if (p.doi) lines.push('   doi: ' + p.doi + '  https://doi.org/' + p.doi);
      if (p.id) lines.push('   record id: ' + p.id);
      if (p.sources && p.sources.length) lines.push('   source: ' + p.sources.join(' · '));
      /* Three different situations, three different sentences. A record whose
         registers disagree is not a record with no date: it has two, and the reader is
         told that rather than being shown "no date" and left to guess. */
      if (p.dateStatus === 'conflicting') {
        lines.push('   published: ' + L('date_conflict_line', 'the registers disagree on this date, so none is printed as agreed'));
      } else if (p.iso) {
        lines.push('   published: ' + p.iso + ' (' + L('prec_label', 'precision') + ': ' + datePrecision(p.iso) + ')');
      } else {
        lines.push('   published: ' + L('date_unknown', 'no publication date in the record'));
      }
      if (evidenceLine(p)) lines.push('   date evidence: ' + evidenceLine(p));
      if (cutoffExplanation(p.rangeStatus)) lines.push('   cutoff: ' + cutoffExplanation(p.rangeStatus));
      if (p.rangeStatus) lines.push('   date window: ' + (p.rangeFrom || '—') + ' … ' + (p.rangeTo || '—') + ' · ' + p.rangeStatus);
      if (stateWords(p)) lines.push('   state: ' + stateWords(p));
      if (p.url) lines.push('   ' + p.url);
      return lines.join('\n');
    });
    patentDossierRows().forEach(function (pt) {
      body.push([pt.number, pt.kind, pt.date, pt.source, pt.state, 'authority: ' + pt.authority, 'publication subtype: ' + pt.category, 'text: ' + pt.text].join(' · ') +
        '\n   ' + pt.url + '\n   retrieved: ' + pt.retrieved);
    });
    /* What each register did on this search travels with the file: an export that says
       "no records" without saying which registers answered is a file a reader cannot tell
       from one where a register was silent. */
    /* Two shapes reach this line: the publication search sends {name, status, count,
       returned}, the patent panel sends {source, ok, count, state}. Reading only the second
       printed "undefined: did not answer" once per register, which is a placeholder in an
       exported file and worse than no line at all. */
    var srcLine = ((typeof sources !== 'undefined' && sources) || []).map(function (s) {
      var name = s.name || s.source || '';
      if (!name) return '';
      var ok = s.status ? s.status === 'ok' : s.ok === true;
      var count = (s.count == null) ? null : s.count;
      return name + ': ' + (ok
        ? (count == null ? L('src_answered', 'answered') : count + ' ' + L('records', 'records'))
        : L('src_no_answer', 'did not answer'));
    }).filter(Boolean).join(' · ');
    var out = [head, '', srcLine ? L('src_line', 'Registers on this search') + ': ' + srcLine : '',
      body.join('\n\n') || L('dossier_empty', 'Nothing in the dossier yet.'), '',
      'Records can come from Crossref, OpenAlex, arXiv, DataCite, Semantic Scholar or Europe PMC. This dossier is not a comprehensive patent search.',
      /* Said in the file itself, where the person who opens the RIS will look: a blank
         field must read as "the register did not send it", not as something we lost. */
      L('ris_note', 'In the RIS file, M3 (document kind) is empty when the register did not send a kind; the kind is usually the last part of the publication number, such as B1 in EP0328049B1.')].filter(function (x, i) { return i !== 2 || x; });
    if (log.length) {
      out.push('', L('log_title', 'Search log'));
      out.push(logText());
    }
    return out.join('\n');
  }
  /* A year, a month and a day are three different claims. The export says which one it
     has instead of printing a year where the record gave a day. */
  function datePrecision(iso) {
    var v = String(iso || '');
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return L('prec_day', 'day');
    if (/^\d{4}-\d{2}$/.test(v)) return L('prec_month', 'month');
    if (/^\d{4}$/.test(v)) return L('prec_year', 'year');
    return '';
  }
  function evidenceLine(p) {
    var ev = (p.dateEvidence || []).map(function (e) { return e.source + ' ' + e.date; });
    if (!ev.length && p.dateSources && p.dateSources.length) ev = [p.dateSources.join(', ') + ' ' + p.iso];
    return ev.join(' \u00b7 ');
  }
  function stateWords(p) {
    if (p.retracted) return L('state_retracted', 'retracted: the register reports this finding was withdrawn');
    if (p.corrected) return L('state_corrected', 'corrected: the register reports a correction to this record');
    return '';
  }

  function pickedIds() { return Object.keys(picked).filter(function (id) { return picked[id]; }); }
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
    if (!dossier.length && !dossierPatents.length) { box.hidden = true; paintCount(); return; }
    box.hidden = false;
    dossier.forEach(function (p, i) {
      var li = document.createElement('li');
      li.innerHTML = '<span class="mono">' + (i + 1) + '.</span> <span>' + esc(p.title) + '</span>' +
        '<span class="dmeta">' + esc([p.author, p.journal, p.year].filter(Boolean).join(' · ')) + '</span>' +
        (provLine(p) ? '<span class="dmeta prov">' + esc(provLine(p)) + '</span>' : '');
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'btn ghost small'; b.textContent = L('remove', 'Remove');
      b.addEventListener('click', function () {
        dossier = readArr(DSTORE).filter(function (d) { return !sameDossierEntry(d, p); });
        writeArr(DSTORE, dossier); paintDossier(); renderResults();
        say(dstatus, L('removed', 'Removed from the dossier.'), 'ok');
      });
      li.appendChild(b); dlist.appendChild(li);
    });
    patentDossierRows().forEach(function (pt) {
      var li = document.createElement('li');
      var a = document.createElement('a');
      a.href = pt.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = pt.number;
      var meta = document.createElement('span'); meta.className = 'dmeta';
      meta.textContent = [pt.kind, pt.date, pt.source, patentCategoryWords(pt), stateText(pt.state)].join(' · ');
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'btn ghost small'; b.textContent = L('remove', 'Remove');
      b.setAttribute('aria-label', b.textContent + ' ' + pt.number);
      b.addEventListener('click', function () {
        dossierPatents = readArr(PSTORE).filter(function (p) { return patentKey(p) !== pt.number; });
        writeArr(PSTORE, dossierPatents);
        updatePatentDossier(); paintEvidence();
        var remaining = dlist.querySelector('button'); (remaining || q).focus();
      });
      li.append(a, meta, b); dlist.appendChild(li);
    });
    paintCount();
  }
  /* The count is its own line, not the status line: a status message is replaced by the
     next one, and the number a person checks before they download has to stay where it is.
     It counts exactly what the export will carry, because the dossier is now only what
     they put there. */
  var countEl = null;
  function paintCount() {
    if (!box || !dlist) return;
    if (!countEl) {
      countEl = document.createElement('p');
      countEl.className = 'pd-note';
      countEl.id = 'iv-dossier-count';
      box.insertBefore(countEl, dlist);
    }
    var n = dossier.length + dossierPatents.length;
    countEl.hidden = !n;
    countEl.textContent = n ? fmt(t.count || '{n} in dossier', { n: n }) : '';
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
      sort: sortEl ? sortEl.value : 'rel',
      rows: rowsEl ? rowsEl.value : '50'
    };
  }
  function setHash(p) {
    var parts = [['q', p.q], ['m', p.mode === 'title' ? 'title' : ''], ['f', p.from], ['c', p.cut], ['t', p.type],
      ['s', p.sort === 'rel' ? '' : p.sort], ['n', p.rows && p.rows !== '50' ? p.rows : '']]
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
    if (got.sort && sortEl) sortEl.value = ['rel', 'new', 'old', 'cited'].indexOf(got.sort) >= 0 ? got.sort : 'rel';
    if (got.rows && rowsEl) rowsEl.value = got.rows;
    return got;
  }

  function post(path, body, consentTicket) {
    if ((path === '/api/innovator/concepts' || path === '/api/innovator/image') &&
        !innovatorDisclosureConsent.valid(consentTicket))
      return Promise.resolve({ ok: false, status: 403, body: { error: 'consent_required' } });
    return fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, status: r.status, body: j || {} }; }); });
  }

  function requestBody(p, nextPage) {
    var body = { query: p.q, page: nextPage, perPage: Number(p.rows) || 50, sort: p.sort || 'rel' };
    if (p.from) body.from = p.from;
    if (p.cut) body.to = p.cut;
    if (p.type) body.type = p.type;
    /* Title mode is a search parameter, not a label: without this line the page asked
       the register for titles only in its own display and searched everything anyway. */
    if (p.mode === 'title') body.mode = 'title';
    return body;
  }

  /* The order a person actually reads. On relevance the registers' own order is
     kept, with one change: a record this page cannot use never sits above one it
     can. A stranger ticks the first three rows they see, and on 22 December 2026
     the first six rows of "solar soiling" were all Crossref metadata, so three
     ticks on eighty usable records ended in "Nothing was sent". Text the card
     holds comes before an open copy whose text is unknown until sent, and both
     before a record with no text. An explicit date sort is the chronology the
     person asked for, so that order is left exactly as it is. */
  function orderPapers(list, sort) {
    if (sort !== 'new' && sort !== 'old') {
      var tiers = [[], [], []];
      list.forEach(function (p) { tiers[usable(p) ? (textState(p) === 'text' ? 0 : 1) : 2].push(p); });
      return tiers[0].concat(tiers[1], tiers[2]);
    }
    var newest = sort === 'new';
    function sortKey(row) {
      var date = row.date;
      if (!date || row.dateStatus === 'conflicting') return '';
      if (/^\d{4}$/.test(date)) return date + (newest ? '-12-31' : '-01-01');
      if (/^\d{4}-\d{2}$/.test(date)) {
        var lastDay = new Date(Date.UTC(+date.slice(0,4), +date.slice(5,7), 0)).getUTCDate();
        return date + (newest ? '-' + String(lastDay).padStart(2,'0') : '-01');
      }
      return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : '';
    }
    return list.map(function (p) { return { paper: p, key: sortKey(p) }; }).sort(function (a,b) {
      if (!a.key || !b.key) return Number(Boolean(b.key)) - Number(Boolean(a.key));
      return (newest ? -1 : 1) * a.key.localeCompare(b.key);
    }).map(function (item) { return item.paper; });
  }

  function mergePage(rows) {
    var seen = {};
    papers.forEach(function (p) { seen[p.id] = true; });
    rows.forEach(function (p) { if (!seen[p.id]) { seen[p.id] = true; papers.push(p); } });
    papers = orderPapers(papers, lastParams && lastParams.sort);
  }

  /* Patents come from their own register and their own request, because that register is slow
     and variable: three seconds when its cache is warm, twenty-four when it is cold, measured
     back to back on one query. Asking for patents inside the paper search would make a person
     wait for the slowest of the two. So the papers land first, then this asks, and a register
     that was cold gets one more try a couple of seconds later, which is usually enough to land
     on the warm copy. */
  function patentWindow(records, from, until) {
    function validDay(value) {
      if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
      var d = new Date(value + 'T00:00:00Z');
      return Number.isFinite(d.getTime()) && d.toISOString().slice(0,10) === value;
    }
    var rows = Array.isArray(records) ? records : [];
    if (!from && !until) return { rows: rows };
    var summary = { date: until || '', from: from || '', before: 0, after: 0, unknown: 0 };
    var filtered = rows.filter(function (x) {
      var date = x && (x.dates ? x.dates.publication : x.date);
      if (!validDay(date) || ['conflicting','unverified','unknown'].includes(x.dateStatus)
          || (x.dates && x.date && x.date !== date)) {
        summary.unknown++; return false;
      }
      if (from && date < from) { summary.before++; return false; }
      if (until && date > until) { summary.after++; return false; }
      return true;
    });
    return { rows: filtered, summary: summary };
  }

  function loadPatents(topic, generation, cutoff, from) {
    var attempt = 0;
    if (generation !== patentGeneration) return Promise.resolve(false);
    var control = window.AbortController ? new AbortController() : null;
    patentCtrl = control;
    function go() {
      if (generation !== patentGeneration || (control && control.signal.aborted)) return Promise.resolve(false);
      attempt++;
      return fetch('/api/patent?q=' + encodeURIComponent(topic) + (cutoff ? '&until=' + encodeURIComponent(cutoff) : ''), { headers: { accept: 'application/json' }, signal: control ? control.signal : undefined })
        .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, body: j || {} }; }); })
        .then(function (res) {
          if (generation !== patentGeneration || (control && control.signal.aborted)) return false;
          var returnedRows = (res.body.patents || []).filter(function (x) { return x && x.publicationNumber && x.title; });
          var visible = patentWindow(returnedRows, from, cutoff);
          var cutoffSummary = visible.summary;
          var rows = visible.rows;
          patentSources = Array.isArray(res.body.sourceStatus) ? res.body.sourceStatus : [];
          patentSearchedOn = String(res.body.searchedOn || '');
          patentIndexAt = String(res.body.indexFetchedAt || '');
          patentPending = !!res.body.indexPending;
          if (rows.length) {
            patents = rows;
            if (paintPatentState) paintPatentState(patents, 'ok', cutoffSummary);
            paintPatentSources();
            renderSources();
            return true;
          }
          paintPatentSources();
          if (attempt < 2 && patentPending) {
            /* A scan the register is still running gets longer than a plain retry: the
               page already told the reader it is reading, and the answer usually lands
               within ten seconds of the scan starting. */
            return new Promise(function (done) { setTimeout(done, patentPending ? 9000 : 2500); }).then(go);
          }
          /* Nothing came back. Which of the two reasons it was decides the sentence: the
             register answered and found nothing, or it never answered. */
          if (paintPatentState) paintPatentState([], res.ok ? (cutoffSummary && returnedRows.length ? 'cutoff-empty' : 'empty') : 'failed', cutoffSummary);
          return false;
        })
        .catch(function () { return false; });
    }
    return go();
  }

  function run(nextPage) {
    var p = lastParams;
    if (lastPlan) explain(lastPlan);
    say(statusEl, L('searching', 'Searching publication sources…'), '');
    if (nextPage === 1) { resetPatentSearch(); papers = []; skeleton(); }
    var patentTicket = patentGeneration;
    runBtn.disabled = true;
    if (moreBtn) moreBtn.disabled = true;
    showRetry(false);
    if (ctrl) ctrl.abort();
    ctrl = window.AbortController ? new AbortController() : null;
    var mySeq = ++seq, started = performance.now();
    timedOut = false;
    if (timer) clearTimeout(timer);
    /* A register that never answers is neither a result nor a spinner. After
       SLOW_MS the page stops waiting, says which registers were asked and
       offers the search again; a late answer for an older run is ignored. */
    timer = setTimeout(function () { timedOut = true; if (ctrl) ctrl.abort(); }, SLOW_MS);
    return fetch('/api/innovator/papers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(requestBody(p, nextPage)),
      signal: ctrl ? ctrl.signal : undefined
    })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, body: j || {} }; }); })
      .then(function (res) {
        if (mySeq !== seq) return;
        if (timer) { clearTimeout(timer); timer = null; }
        var took = Math.round(performance.now() - started);
        var data = res.body || {};
        if (!res.ok || data.error) {
          settleInterpret('warn');
          listEl.innerHTML = '';
          say(statusEl, L('search_failed', 'The search did not come back. The publication sources did not answer. Try again.'), 'error');
          showRetry(true);
          return;
        }
        page = nextPage;
        sources = data.sources || [];
        futureDropped = Number(data.futureDropped || 0);
        conflictingDateDropped = Number(data.conflictingDateDropped || 0);
        dateDropped = Math.max(0, Number(data.dateDropped || 0) - conflictingDateDropped);
        noDateDropped = Number(data.noDateDropped || 0);
        relevanceDropped = Number(data.relevanceDropped || 0);
        hasMore = !!data.hasMore;
        /* Patents are a second register and arrive beside the papers. They are their own rows,
           with their own badge, and a search that brought none says why in the panel. */
        if (nextPage === 1) {
          var initial = patentWindow(data.patents && data.patents.rows, p.from, p.cut);
          patents = initial.rows;
          var filteredOut = initial.summary && !patents.length && data.patents && data.patents.rows && data.patents.rows.length;
          if (paintPatentState) paintPatentState(patents, data.doi ? 'skipped' : filteredOut ? 'cutoff-empty' : undefined, initial.summary);
        }
        mergePage(data.rows || []);
        renderResults();
        settleInterpret(sources.some(function(s) { return s.status === 'ok'; }) ? 'ok' : 'warn');
        renderSources();
        if (moreBtn) { moreBtn.hidden = !hasMore; moreBtn.disabled = false; }
        paintSelection();
        var failedNow = sources.filter(function (s) { return s.status !== 'ok'; });
        if (!papers.length) {
          /* A DOI is an identifier, not a topic. When the registers answered and none of
             them holds the number, the sentence is about the number: "try a broader
             topic" would be advice to search a DOI more loosely, which means nothing,
             and "the sources did not answer" would be false. */
          if (data.doi && data.notFound && data.registers) {
            say(statusEl, fmt(L('doi_missing',
              'No register holds the DOI {s}. Check the number, or paste the article’s link instead.'),
              { s: data.doi }), 'error');
            showRetry(false);
            return;
          }
          if (data.doi && data.registersIncomplete) {
            var incomplete = (data.registersIncompleteNames || []).join(', ');
            say(statusEl, fmt(L('doi_incomplete', document.documentElement.lang === 'ar' ? 'التحقق من DOI لم يكتمل في: {list}. لا يعني ذلك عدم وجود السجل.' : 'DOI verification was incomplete at: {list}. This does not establish that the record is absent.'), {list:incomplete}), 'warn');
            showRetry(true); return;
          }
          /* A register that never answered is not a register with nothing in it.
             Saying "no records matched" over a failed source tells a person the
             field is empty when the truth is that the field was not read. */
          if (failedNow.length) {
            say(statusEl, fmt(L('none_but_failed',
              'No records came back, and these sources did not answer: {list}. This is not a statement that nothing exists.'),
              { list: failedNow.map(function (s) { return s.name; }).join(', ') }), 'warn');
            showRetry(true);
            return;
          }
          say(statusEl, L('none', 'No records matched. Try a broader topic or widen the dates.'), 'error');
          return;
        }
        /* A number typed by hand is answered even when the record falls outside the range
           set above it, and the page says so instead of letting the reader wonder why a
           2024 record appeared under a 2020 cutoff. */
        if (data.doi && data.outsideRange && data.outsideRangeRows && data.outsideRangeRows.length) {
          var out = data.outsideRangeRows[0];
          say(statusEl, fmt(L('iv_doi_outside', 'This record is dated {d}, outside the range you set. It is shown because you asked for it by its number.'),
            { d: out.date }), 'warn');
        } else if (data.doi && Array.isArray(data.unverifiedRangeRows) && data.unverifiedRangeRows.length) {
          say(statusEl, cutoffExplanation('unverified'), 'warn');
        } else {
        var okCount = sources.filter(function (s) { return s.status === 'ok'; }).length;
        var answered = okCount === 1 ? L('results_source_one', '1 source answered')
          : fmt(L('results_sources', '{n} sources answered'), { n: okCount });
        /* A source that did not answer is named here, not only counted: "1 source
           answered" alone reads as if that were the whole picture. */
        var failed = sources.filter(function (s) { return s.status !== 'ok'; });
        var failures = failed.map(function (s) {
          return s.name + ' ' + sourceWords(s);
        }).join(' · ');
        var usableCount = papers.filter(usable).length;
        var statusMsg = fmt(L('results', '{n} records'), { n: papers.length }) + ' · ' +
          fmt(L('iv_usable', '{n} can be used (text we can read)'), { n: usableCount }) + ' · ' + answered + ' · ' +
          fmt(t.took || '{n} ms', { n: took }) + (failures ? ' · ' + failures : '');
        /* A search where nothing on the page can be used says so here, where the
           person is looking, not three ticks later at the combine. The count above
           already reads "0 can be used"; this sentence is the consequence. */
        if (!usableCount) {
          statusMsg += ' ' + fmt(LN('iv_none_usable', papers.length,
            '{n} records came back and none of them can be used: none has text this page can read. Try a broader topic or a different set of sources.'),
            { n: papers.length });
        }
        say(statusEl, statusMsg, (!usableCount || !okCount) ? 'warn' : (failed.length ? 'warn' : 'ok'));
        }
        /* Patents after the papers, never before them. */
        if (nextPage === 1 && p.q && !data.doi) loadPatents(p.q, patentTicket, p.cut, p.from);
        if (nextPage === 1) {
          log.unshift({ at: stamp(), q: p.q, mode: p.mode, from: p.from, cut: p.cut, type: p.type, n: papers.length });
          log = log.slice(0, 15); writeArr(LSTORE, log); paintLog();
        }
      })
      .catch(function (err) {
        if (mySeq !== seq) return;
        if (timer) { clearTimeout(timer); timer = null; }
        if (timedOut) {
          settleInterpret('warn');
          listEl.innerHTML = '';
          say(statusEl, fmt(L('search_slow', 'No answer in {n} seconds. The publication sources did not reply in time, so nothing is shown.'),
            { n: Math.round(SLOW_MS / 1000) }), 'error');
          showRetry(true);
          return;
        }
        if (err && err.name === 'AbortError') return;
        settleInterpret('warn');
        listEl.innerHTML = '';
        say(statusEl, navigator.onLine === false ? L('offline', 'No connection. The registers need the network.')
          : L('search_failed', 'The search did not come back. The publication sources did not answer. Try again.'), 'error');
        showRetry(true);
      })
      .then(function () { if (mySeq !== seq) return; runBtn.disabled = false; if (moreBtn && hasMore) moreBtn.disabled = false; });
  }

  /* One field: a person writes what they are interested in, and the page works
     out what that is. A DOI opens its record, a patent number is answered
     by its exact supported European publication number, a link by its own
     words, and a sentence is cut down to the few words that carry meaning before
     anything leaves the browser. The sentence itself never goes to a search
     endpoint. */
  var STOP = ('a an the and or of for with without to in on at by from as is are was were be been being that this these those it its into over under about after before during while how what which who whom why where when i you he she we they my your our their can could should would may might must do does did not no than then there here also such more most less very much many any all some each other same own so if but because between within across per via using use used make makes made get gets got').split(' ');
  var STOP_AR = ('في من على إلى عن مع بدون عند قبل بعد بين خلال حتى كيف ما ماذا متى أين لماذا هو هي هم أنا نحن أنت التي الذي الذين هذا هذه ذلك تلك كان كانت يكون تكون ليس ليست كل بعض أي أو ثم لكن لأن إذا قد لقد و إزاي إنه اللي ده دي عشان علشان بتاع بتاعة مش ليه فيها فيه').split(' ');
  function keywords(sentence) {
    var seen = {}, out = [];
    String(sentence).toLowerCase().split(/[^\p{L}\p{N}]+/u).forEach(function (w) {
      if (!w || w.length < 3) return;
      if (STOP.indexOf(w) >= 0 || STOP_AR.indexOf(w) >= 0) return;
      if (/^\d+$/.test(w)) return;
      if (seen[w]) return;
      seen[w] = 1; out.push(w);
    });
    return out.slice(0, 8);
  }
  function interpret(text) {
    var raw = String(text || '').trim();
    var doi = raw.replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '');
    if (/^10\.\d{4,9}\/\S+$/.test(doi)) return { kind: 'doi', value: doi };
    if (/^(?:US|EP)[ -]?\d{6,11}[ -]?[A-Z]\d?$/i.test(raw)) return { kind: 'patent', value: raw.toUpperCase().replace(/[ -]+/g, '') };
    if (/^https?:\/\//i.test(raw)) {
      var words = keywords(raw.replace(/^https?:\/\/[^/]+/i, '').replace(/[-_/]+/g, ' '));
      if (!words.length) {
        words = keywords(String(raw.split('/')[2] || '').replace(/^www\./i, '').replace(/\.[a-z.]+$/i, '').replace(/[-_.]+/g, ' '));
      }
      return { kind: 'url', value: words.join(' '), words: words };
    }
    var topic = keywords(raw);
    return { kind: 'topic', value: topic.join(' '), words: topic, sentence: raw.split(/\s+/).length > topic.length };
  }
  /* The interpret line said "Searching for: ..." and stayed in that tense after the
     records arrived, so a finished search looked like it was still running. The same
     sentence moves to the past tense once results are on screen, and back to the
     present tense on the next search. */
  var lastPlan = null;
  function settleInterpret(state) {
    if (!elInterpret || !lastPlan || !lastPlan.value) return;
    if (lastPlan.kind === 'doi' || lastPlan.kind === 'patent') return;
    var line = fmt(L('iv_interp_done', 'Searched for: {s}'), { s: lastPlan.value });
    if (lastPlan.sentence) line += ' · ' + L('iv_from_sentence', 'the words that carry meaning from what you wrote');
    /* The reason a link's words were searched instead of the link has to outlive the
       status line, which the results replace a second later. Register #97 asks for it
       in the sentence that names what was searched. */
    if (lastPlan.unread) line += ' · ' + L('iv_link_unread_short', 'the link could not be read, so its words were searched');
    elInterpret.textContent = line;
    elInterpret.setAttribute('data-state', state);
  }
  function explain(plan) {
    lastPlan = plan;
    if (!elInterpret) return;
    if (plan.kind === 'patent') {
      elInterpret.textContent = '';
      elInterpret.setAttribute('data-state', 'warn');
      return;
    }
    if (plan.kind === 'doi') {
      elInterpret.textContent = fmt(L('iv_doi', 'That is a DOI. Opening its record: {s}'), { s: plan.value });
      elInterpret.setAttribute('data-state', 'ok');
      return;
    }
    if (!plan.value) { elInterpret.textContent = ''; elInterpret.setAttribute('data-state', ''); return; }
    var line = fmt(L('iv_interp', 'Searching for: {s}'), { s: plan.value });
    if (plan.sentence) line += ' · ' + L('iv_from_sentence', 'the words that carry meaning from what you wrote');
    if (plan.unread) line += ' · ' + L('iv_link_unread_short', 'the link could not be read, so its words were searched');
    elInterpret.textContent = line;
    elInterpret.setAttribute('data-state', 'ok');
  }

  var EXACT_COPY = {
    en:['Checking the exact European publication…','Exact European publication. This is not a full patent search.','No verified result for this number in the selected dates.','Exact lookup did not complete. Use the official register.','Only complete European publication numbers such as EP4369598A1 are supported here. Use the official register for other numbers.','Open the EPO document','Open Espacenet'],
    ar:['بندور على رقم النشر الأوروبي بالضبط…','ده سجل نشر أوروبي واحد، مش بحث شامل في البراءات.','مفيش نتيجة مؤكدة للرقم ده في التواريخ المحددة.','البحث بالرقم ما كملش. استخدم السجل الرسمي.','هنا بندعم رقم نشر أوروبي كامل زي EP4369598A1. لباقي الأرقام استخدم السجل الرسمي.','افتح وثيقة المكتب الأوروبي','افتح Espacenet'],
    es:['Consultando la publicación europea exacta…','Publicación europea exacta. No es una búsqueda completa de patentes.','No hay resultado verificado para ese número y esas fechas.','La consulta no terminó. Use el registro oficial.','Solo se admiten números europeos completos como EP4369598A1.','Abrir el documento de la OEP','Abrir Espacenet'],
    fr:['Vérification de la publication européenne exacte…','Publication européenne exacte, pas une recherche complète de brevets.','Aucun résultat vérifié pour ce numéro et ces dates.','La consultation a échoué. Utilisez le registre officiel.','Seuls les numéros européens complets tels que EP4369598A1 sont pris en charge.','Ouvrir le document de l’OEB','Ouvrir Espacenet'],
    de:['Genaue europäische Veröffentlichung wird geprüft…','Genaue europäische Veröffentlichung, keine vollständige Patentrecherche.','Kein bestätigter Treffer für diese Nummer im gewählten Zeitraum.','Der Abruf ist fehlgeschlagen. Nutzen Sie das amtliche Register.','Nur vollständige EP-Nummern wie EP4369598A1 werden unterstützt.','EPA-Dokument öffnen','Espacenet öffnen'],
    ru:['Проверяем точный номер европейской публикации…','Точная европейская публикация, не полный патентный поиск.','Нет подтверждённой записи с этим номером в выбранные даты.','Проверка не завершилась. Откройте официальный реестр.','Здесь поддерживаются только полные европейские номера, например EP4369598A1.','Открыть документ ЕПВ','Открыть Espacenet']
  };
  var patentAddButton = null, patentAddNumber = '';
  function updatePatentDossier() {
    paintDossier(); renderSources(); paintEvidence();
    if (patentAddButton && patentAddButton.isConnected) {
      patentAddButton.disabled = dossierPatents.some(function (pt) { return patentKey(pt) === patentAddNumber; });
      patentAddButton.textContent = patentAddButton.disabled ? L('added', 'In dossier') : L('attach', 'Add to dossier');
    }
  }
  function exactPatent(id, p) {
    var t = EXACT_COPY[document.documentElement.lang] || EXACT_COPY.en;
    var ticket = ++seq;
    resetPatentSearch();
    if (ctrl) ctrl.abort();
    if (timer) { clearTimeout(timer); timer = null; }
    ctrl = null; lastParams = null; picked = {}; papers = []; sources = []; hasMore = false; page = 0;
    futureDropped = 0; dateDropped = 0; noDateDropped = 0; conflictingDateDropped = 0;
    listEl.replaceChildren(); if (srcEl) srcEl.replaceChildren();
    if (moreBtn) moreBtn.hidden = true;
    showRetry(false); runBtn.disabled = false;
    paintSelection(); setHash(p);
    function link(label, href) {
      var a = document.createElement('a'); a.textContent = label; a.href = href; a.rel = 'noopener'; return a;
    }
    function show(msg, state, record) {
      if (ticket !== seq) return;
      say(statusEl, msg, state); listEl.replaceChildren();
      var li = document.createElement('li');
      if (record) {
        var label = document.createElement('p'); label.className = 'rt'; label.dir = 'auto';
        label.textContent = id + ' · ' + record.date + ' · EPO Publication Server'; li.append(label);
        li.append(link(t[5], record.url));
        var add = document.createElement('button');
        add.type = 'button'; add.className = 'btn ghost small';
        patentAddButton = add; patentAddNumber = record.number;
        add.disabled = dossierPatents.some(function (pt) { return patentKey(pt) === record.number; });
        add.textContent = add.disabled ? L('added', 'In dossier') : L('attach', 'Add to dossier');
        add.addEventListener('click', function () {
          if (ticket !== seq || dossierPatents.some(function (pt) { return patentKey(pt) === record.number; })) return;
          dossierPatents.push(record); writeArr(PSTORE, dossierPatents); updatePatentDossier();
        });
        li.append(add);
      } else { li.append(link(t[6], 'https://worldwide.espacenet.com/')); }
      listEl.append(li);
    }
    if (!/^EP\d{7}[AB][1-9]$/.test(id)) { show(t[4], 'warn'); return; }
    say(statusEl, t[0], ''); runBtn.disabled = true;
    var local = new AbortController(); ctrl = local;
    var handle = setTimeout(function () { local.abort(); }, 10000);
    timer = handle;
    var params = new URLSearchParams({q: id}); if (p.cut) params.set('until', p.cut);
    fetch('/api/patent?' + params, {signal: local.signal, cache: 'no-store'}).then(async function (r) {
      if (!r.ok) throw Error('lookup');
      var data = await r.json();
      if (ticket !== seq) return;
      if (data?.coverage?.patents !== 'exact_ep_document_only' || !Array.isArray(data.patents)) throw Error('coverage');
      var match = data.patents.find(function (x) { return x.publicationNumber === id && x.source === 'EPO Publication Server' && /^\d{4}-\d{2}-\d{2}$/.test(x.dates?.publication || ''); });
      if (!match || (p.from && match.dates.publication < p.from) || (p.cut && match.dates.publication > p.cut)) { show(t[2], 'warn'); return; }
      var url = 'https://data.epo.org/publication-server/rest/v1.2/patents/' + id.slice(0,9) + 'NW' + id.slice(9) + '/document.html';
      /* The record goes into the dossier with its identity, not only into a line
         of results: the number, the kind, the publication date, the register it
         came from and what we know about it. What we know is metadata only - the
         register has the publication and offers its document, and nothing here has
         read that document's text - so that is the state it carries, rather than
         "present", which would claim the text was read. */
      var record = {
        id: 'patent:' + id,
        number: id,
        kind: (id.match(/([AB][1-9])$/) || ['', ''])[1],
        date: match.dates.publication,
        source: 'EPO Publication Server',
        url: url,
        retrieved: new Date().toISOString().slice(0, 10),
        availability: { state: 'metadata_only', exists: true, readable: null,
          retrieved: new Date().toISOString().slice(0, 10) },
      };
      renderSources();
      paintEvidence();
      show(t[1], 'ok', record);
    }).catch(function () { show(t[3], 'warn'); }).finally(function () {
      clearTimeout(handle);
      if (ticket === seq) { timer = null; runBtn.disabled = false; }
    });
  }

  function rejectSearch() {
    // Invalidate responses before aborting, including pending URL resolution.
    ++seq;
    if (ctrl) ctrl.abort();
    if (timer) clearTimeout(timer);
    timer = null; ctrl = null; lastParams = null; hasMore = false; page = 0;
    papers = papers.filter(function (p) { return p.local && p.source === 'file'; });
    var retained = {};
    papers.forEach(function (p) { if (picked[p.id]) retained[p.id] = true; });
    picked = retained; sources = [];
    futureDropped = dateDropped = noDateDropped = conflictingDateDropped = relevanceDropped = 0;
    resetPatentSearch();
    listEl.replaceChildren(); if (srcEl) srcEl.replaceChildren();
    if (moreBtn) moreBtn.hidden = true;
    showRetry(false); runBtn.disabled = false;
    explain({kind:'topic',value:''});
    setHash({q:'',mode:'',from:'',cut:'',type:'',sort:'rel'});
    if (papers.length) renderResults();
    paintSelection();
  }

  function search(keepSelection) {
    var p = readParams();
    if (!p.q) { rejectSearch(); say(statusEl, L('need', 'Type a topic, a sentence, a DOI or a link.'), 'error'); q.focus(); return; }
    if (p.from && p.cut && p.from > p.cut) { rejectSearch(); say(statusEl, L('dateorder', 'The start date is after the end date.'), 'error'); return; }
    if (exEl) exEl.hidden = true;
    var plan = interpret(p.q);
    explain(plan);
    if (plan.kind === 'patent') { exactPatent(plan.value, p); return; }
    if (plan.kind === 'url' && /^https?:\/\//i.test(String(p.q).trim())) { readLink(p, plan, keepSelection); return; }
    if (plan.kind === 'doi') { p.q = plan.value; }
    else if (plan.value) { p.q = plan.value; }
    beginSearch(p, keepSelection);
  }

  function beginSearch(p, keepSelection) {
    lastParams = p;
    if (keepSelection !== true) picked = {};
    setHash(p);
    run(1);
  }

  /* A link is a page, not a query. The deployment reads the page's own citation
     metadata and the search runs on the identifier the publisher printed, so a
     publisher URL stops being a string of letters that matches nothing. When the
     page cannot be read the words in the URL are searched, and the line says that
     is what happened instead of presenting a guess as a read. */
  function readLink(p, plan, keepSelection) {
    var linkSeq = ++seq;
    var raw = String(p.q).trim();
    say(statusEl, L('iv_link_reading', 'Reading the link…'), 'busy');
    var failed = function () {
      if (linkSeq !== seq) return;
      p.q = plan.value;
      say(statusEl, L('iv_link_unread', 'That link could not be read, so the words in it were searched instead.'), 'error');
      /* The status line is replaced by the results a second later, so the reason is
         written into the line that names what was searched, where it stays. */
      explain({ kind: 'topic', value: plan.value, words: [], sentence: false, unread: true });
      beginSearch(p, keepSelection);
    };
    fetch('/api/innovator/resolve', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ url: raw }), cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        if (linkSeq !== seq) return;
        if (data && data.ok && data.value) {
          p.q = data.value;
          /* The line under the box has to name what was searched. It was still
             holding the plan built from the URL's own text, so a resolved link
             printed the slug words ("plosone article journal pone") beside a search
             that ran on the DOI. The identifier replaces the plan before the search
             starts, and the fallback below keeps the words because that is what the
             fallback searched. */
          explain(/^10\.\d{4,9}\//.test(String(data.value))
            ? { kind: 'doi', value: String(data.value) }
            : { kind: 'topic', value: String(data.value), words: [], sentence: false });
          beginSearch(p, keepSelection);
          return;
        }
        failed();
      })
      .catch(failed);
  }

  /* Emptying the box is how a reader clears the search, so the examples come back
     with it, before the Clear button in Options is ever opened. */
  q.addEventListener('input', function () { if (exEl && !q.value.trim()) exEl.hidden = false; });
  if (readEl) readEl.addEventListener('change', function () { renderResults(); paintSelection(); });
  /* A paper someone already has. The file is read on this deployment and comes
     back as a record with its own text, ticked and shown with the results, so the
     studio sends it instead of searching for it again. */
  var fileEl = document.getElementById('iv-file');
  if (fileEl) fileEl.addEventListener('change', function () {
    var f = fileEl.files && fileEl.files[0];
    if (!f) return;
    say(statusEl, L('iv_file_reading', 'Reading the paper…'), 'busy');
    var failed = function (reason) {
      fileEl.value = '';
      var why = reason === 'no_text_layer' ? L('iv_file_scan', 'That PDF is a scan: its pages are pictures, so there is no text to read.')
        : reason === 'too_large' ? L('iv_file_large', 'That PDF is larger than 20 MB.')
        : L('iv_file_bad', 'That file could not be read as a PDF with text in it.');
      say(statusEl, why, 'error');
    };
    import('/lib/innovator/paper-upload.mjs')
      .then(function (mod) { return mod.readUpload(f); })
      .then(function (got) {
        if (!got.ok) { failed(got.reason); return; }
        fileEl.value = '';
        var rec = got.record;
        papers = papers.filter(function (p) { return p.id !== rec.id; });
        papers.unshift(rec);
        picked[rec.id] = true;
        renderResults();
        paintSelection();
        say(statusEl, fmt(L('iv_file_ok', 'Added {title} — {n} characters of text.'), { title: rec.title, n: rec.chars || rec.text.length }), 'ok');
      })
      .catch(function () { failed('unreadable'); });
  });
  runBtn.addEventListener('click', search);
  q.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); search(); } });
  [fromEl, cutEl, typeEl, sortEl, modeEl, rowsEl].forEach(function (el) { if (el) el.addEventListener('change', function () { if (q.value) search(); }); });
  if (moreBtn) moreBtn.addEventListener('click', function () { if (lastParams && hasMore) run(page + 1); });
  if (retryBtn) retryBtn.addEventListener('click', function () { if (lastParams) run(page > 0 ? page + 1 : 1); else search(); });
  /* Clear the options, not the search. The words someone typed are theirs; wiping
     the field when they asked to clear a date or a type is the page throwing away
     their work. With a term still in the box the search runs again without the
     options, so the button does exactly what it says. */
  clearBtn.addEventListener('click', function () {
    if (fromEl) fromEl.value = ''; if (cutEl) cutEl.value = '';
    if (typeEl) typeEl.value = ''; if (sortEl) sortEl.value = 'rel'; if (modeEl) modeEl.value = 'bibliographic';
    if (rowsEl) rowsEl.value = '50';
    /* Re-run with the options gone but the selection kept: clearing a date is not
       a reason to throw away the records someone ticked. */
    if (q.value.trim()) {
      search(true);
      return;
    }
    ++seq; resetPatentSearch(); if (ctrl) ctrl.abort(); if (timer) { clearTimeout(timer); timer = null; }
    runBtn.disabled = false; lastParams = null; explain({kind:'topic',value:''});
    papers = []; sources = []; picked = {}; hasMore = false; page = 0; futureDropped = 0; dateDropped = 0; noDateDropped = 0; conflictingDateDropped = 0; relevanceDropped = 0;
    listEl.innerHTML = ''; if (srcEl) srcEl.innerHTML = ''; if (moreBtn) moreBtn.hidden = true;
    say(statusEl, ''); paintSelection(); setHash({ q: '', mode: '', from: '', cut: '', type: '', sort: 'rel' });
    if (exEl) exEl.hidden = false;
    q.focus();
  });
  Array.prototype.forEach.call(document.querySelectorAll('#iv-examples button'), function (b) {
    b.addEventListener('click', function () { q.value = b.getAttribute('data-q'); search(); });
  });
  copyBtn.addEventListener('click', function () {
    window.atlasCopy(dossierText(), function () { say(dstatus, L('copy', 'Dossier copied.'), 'ok'); }, function () { say(dstatus, L('copyfail', 'Copy failed. Select the text and copy it by hand.'), 'error'); });
  });
  emptyBtn.addEventListener('click', function () {
    dossier = []; dossierPatents = []; writeArr(DSTORE, dossier); writeArr(PSTORE, dossierPatents);
    updatePatentDossier(); paintDossier(); paintEvidence();
    if (!(patentAddButton && patentAddButton.isConnected)) renderResults();
    say(dstatus, L('removed', 'Dossier emptied.'), 'ok');
  });
  /* A dossier that names prior art without saying what kind of document it is, when
     it was published and where it came from cannot be defended, so the shape carries
     all of it: kind, published date, source, availability state and snapshot date. */
  function dossierCsv() {
    var rows = [['title', 'authors', 'first_author', 'author_count', 'journal', 'year', 'type', 'doi', 'cited_by', 'added',
                 'kind', 'published', 'source', 'state', 'snapshot', 'number', 'readable', 'retrieved', 'source_url',
                 'record_id', 'all_sources', 'date_precision', 'date_status', 'date_evidence', 'retracted', 'corrected', 'open_access',
                 'range_status', 'range_from', 'range_to', 'publication_authority', 'publication_subtype']];
    dossier.forEach(function (p) {
      var names = (p.authorList && p.authorList.length) ? p.authorList : (p.author ? [p.author] : []);
      rows.push([p.title, names.join('; '), p.author || '', String(p.authors ?? (names.length || '')),
                 p.journal || '', p.year || '', p.type || '', p.doi || '', String(p.cited || 0), p.added || '',
                 p.kind || p.type || '', p.published || p.iso || '', p.source || p.register || '', stateWords(p), '', '', '', '', p.url || doiUrl(p.doi),
                 p.id || '', (p.sources || []).join('; '), p.iso ? datePrecision(p.iso) : '',
                 p.dateStatus || (p.iso ? 'known' : 'unknown'), evidenceLine(p),
                 p.retracted ? 'yes' : 'no', p.corrected ? 'yes' : 'no', (p.oa && p.oa.url) || '',
                 p.rangeStatus || '', p.rangeFrom || '', p.rangeTo || '', '', '']);
    });
    patentDossierRows().forEach(function (pt) {
      rows.push(['', '', '', '0', '', String(pt.date || '').slice(0, 4),
                 'patent', '', '0', '', pt.kind, pt.date, pt.source,
                 pt.state, '', pt.number, pt.text, pt.retrieved, pt.url,
                 pt.number, pt.source, pt.date ? datePrecision(pt.date) : '', pt.date ? 'known' : 'unknown',
                 pt.date && pt.source ? pt.source + ' ' + pt.date : '', '', '', '', '', '', '', pt.authority, pt.category]);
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
    patentDossierRows().forEach(function (pt) {
      out.push('TY  - PAT', 'ID  - ' + pt.number, 'PB  - ' + pt.source, 'DA  - ' + pt.date,
        'M3  - kind ' + pt.kind, 'UR  - ' + pt.url, 'N1  - availability: ' + pt.state,
        'N1  - text: ' + pt.text, 'N1  - publication authority: ' + pt.authority, 'N1  - publication subtype: ' + pt.category, 'Y2  - ' + pt.retrieved,
        /* A blank field reads as a loss unless the file says otherwise, and this is the
           file the reader keeps: the note sits beside the blank it explains. */
        ...(pt.kind ? [] : ['N1  - ' + L('ris_note', 'M3 is empty because the register sent no document kind; the kind is usually the last part of the publication number, such as B1 in EP0328049B1.')]),
        'ER  - ');
    });
    dossier.forEach(function (p) {
      out.push('TY  - ' + (kinds[p.type] || 'GEN'));
      if (p.title) out.push('TI  - ' + p.title);
      var names = (p.authorList && p.authorList.length) ? p.authorList : (p.author ? [p.author] : []);
      names.forEach(function (n) { if (n) out.push('AU  - ' + n); });
      if (p.year) out.push('PY  - ' + p.year);
      if (p.journal) out.push('JO  - ' + p.journal);
      if (p.doi) out.push('DO  - ' + p.doi);
      if (p.id) out.push('ID  - ' + p.id);
      if (p.sources && p.sources.length) out.push('DB  - ' + p.sources.join('; '));
      if (p.dateStatus === 'conflicting') out.push('N1  - date conflict: ' + L('date_conflict', 'the registers disagree on this date'));
      else if (p.iso) out.push('DA  - ' + p.iso, 'N1  - date precision: ' + datePrecision(p.iso));
      if (evidenceLine(p)) out.push('N1  - date evidence: ' + evidenceLine(p));
      if (cutoffExplanation(p.rangeStatus)) out.push('N1  - cutoff: ' + cutoffExplanation(p.rangeStatus));
      if (p.rangeStatus) out.push('N1  - date window: ' + (p.rangeFrom || '—') + ' … ' + (p.rangeTo || '—') + ' · ' + p.rangeStatus);
      if (stateWords(p)) out.push('N1  - state: ' + stateWords(p));
      if (p.url) out.push('UR  - ' + p.url);
      out.push('ER  - ');
    });
    return out.map(function (line) { return line.replace(/[\r\n\u2028\u2029]+/g, ' '); }).join('\r\n') + '\r\n';
  }
  var risBtn = document.getElementById('iv-ris');
  if (risBtn) risBtn.addEventListener('click', function () {
    if (!dossier.length && !dossierPatents.length) { say(dstatus, L('dossier_empty', 'Nothing in the dossier yet.'), 'error'); return; }
    var blob = new Blob([risText()], { type: 'application/x-research-info-systems;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = L('risname', 'atlas-innovator-dossier.ris');
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    say(dstatus, L('risdone', 'Dossier downloaded as RIS.'), 'ok');
  });
  var consentEl = document.getElementById('cc-consent'), tkConsent = document.getElementById('tk-consent');
  var earlier = document.getElementById('tk-consent-note');
  // A fresh affirmative choice is required on this view of the expanded disclosure.
  if (consentEl) consentEl.checked = false;
  if (tkConsent) tkConsent.checked = false;
  if (earlier) earlier.hidden = true;
  function syncConsent(event, source) {
    var allowed = innovatorDisclosureConsent.choose(event, source.checked, source.getAttribute('data-disclosure-version'));
    if (consentEl) consentEl.checked = allowed;
    if (tkConsent) tkConsent.checked = allowed;
    if (earlier) earlier.hidden = true;
  }
  if (consentEl) consentEl.addEventListener('change', function (event) { syncConsent(event, consentEl); });
  if (tkConsent) tkConsent.addEventListener('change', function (event) { syncConsent(event, tkConsent); });

  var csvBtn = document.getElementById('iv-csv');
  if (csvBtn) csvBtn.addEventListener('click', function () {
    if (!dossier.length && !dossierPatents.length) { say(dstatus, L('dossier_empty', 'Nothing in the dossier yet.'), 'error'); return; }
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

  paintDossier(); paintLog(); paintSelection();
  var restored = applyHash();
  if (restored.q) search();
  /* A link with a search in it is a same-document navigation, so the script
     does not run again: read the hash whenever it changes. */
  window.addEventListener('hashchange', function () {
    var got = applyHash();
    if (got.q) search();
  });

  /* The concept step reads the ticked records. Kept in this scope so it shares
     the selection with the result list. */
  var ccRun = document.getElementById('cc-run');

  /* The page keeps no clock of its own: a standing guard forbids one, because a
     rate-limited source must never be given a time the page cannot honour
     (tests/innovator-pool-note.test.mjs). The instant is printed only when the
     server sends it as resetAt, which the talk route computes. */

  /* Whether the COMPOSE path has told us the allowance is gone. It is deliberately not
     read from the assistant's route: the two call different models, and a line saying
     "used up" while this button works is worse than no line at all (register #88). So
     this is null until the compose path itself says so, and it is cleared the moment a
     compose answer comes back. */
  var ccCapacityAt = null;
  var ccCapacityNote = document.createElement('p');
  ccCapacityNote.className = 'sub';
  ccCapacityNote.id = 'cc-capacity';
  ccCapacityNote.hidden = true;
  if (ccRun && ccRun.parentNode) ccRun.parentNode.insertBefore(ccCapacityNote, ccRun);
  /* Register #88, and the QA lane's walk that reopened it: the Combine press spends model
     capacity and, before this line, nothing on the page said so. The line says three
     things - what is sent, what it costs, and what happens when the free allowance is
     spent - and it says plainly that the page cannot read how much of the allowance is
     left, because it cannot: the counters live in the provider's analytics, not here. A
     line that invented a number would be worse than the silence it replaces. */
  var ccCostNote = document.createElement('p');
  ccCostNote.className = 'sub';
  ccCostNote.id = 'cc-cost';
  ccCostNote.hidden = true;
  if (ccRun && ccRun.parentNode) ccRun.parentNode.insertBefore(ccCostNote, ccRun);
  function paintCcCost() {
    if (!ccCostNote) return;
    var picked = studioSelection().items;
    if (!picked.length) { ccCostNote.hidden = true; ccCostNote.textContent = ''; return; }
    var chars = 0;
    picked.forEach(function (it) { chars += String(it.text || it.abstract || '').length; });
    ccCostNote.hidden = false;
    ccCostNote.textContent = fmt(L('cc_cost',
      'Pressing this sends {n} records and {chars} characters to one model, which writes three to five concepts in a single call. That call comes out of this site’s free model allowance, which is shared and resets once a day at 02:00 Cairo. This page cannot read how much of it is left. If it is spent, the answer says so and nothing is written.'),
      { n: picked.length, chars: chars });
  }

  function paintCcCapacity() {
    if (!ccCapacityNote) return;
    ccCapacityNote.hidden = !ccCapacityAt;
    ccCapacityNote.textContent = ccCapacityAt
      ? fmt(L('cc_capacity_out', 'The compose step is out of free capacity. It is back after {at}. The records you ticked are still here.'), { at: ccCapacityAt })
      : '';
  }
  if (!ccRun) return;
  var ccField = document.getElementById('cc-field');
  var ccStatus = document.getElementById('cc-status');
  var ccOut = document.getElementById('cc-out');
  var ccList = document.getElementById('cc-concepts');
  var ccSources = document.getElementById('cc-sources');
  var ccEvidence = document.getElementById('cc-evidence');
  var ccDropped = document.getElementById('cc-dropped');
  var ccUnused = document.getElementById('cc-unused');
  var busy = false;

  /* Wrap a part name onto at most three short lines inside its box. */
  function wrap(label, per) {
    var words = String(label || '').split(' ').filter(Boolean), lines = [], line = '';
    words.forEach(function (w) {
      if ((line + ' ' + w).trim().length > per && line) { lines.push(line); line = w; }
      else line = (line + ' ' + w).trim();
    });
    if (line) lines.push(line);
    return lines.slice(0, 3);
  }
  /* A schematic of the parts the concept names. Boxes and arrows only: this is a
     reading aid, not a drawing, and it says so under itself. */
  function schematic(parts) {
    var list = (parts || []).filter(Boolean).slice(0, 8);
    if (!list.length) return '';
    var cols = list.length > 4 ? 2 : 1, rows = Math.ceil(list.length / cols);
    var bw = 210, bh = 62, gapX = 46, gapY = 26, pad = 12;
    var w = cols * bw + (cols - 1) * gapX + pad * 2;
    var h = rows * bh + (rows - 1) * gapY + pad * 2;
    var out = ['<svg class="sch" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="' +
      esc(L('cc_sch_alt', 'Schematic of the parts named in this concept')) + '">'];
    list.forEach(function (p, i) {
      var c = i % cols, r = Math.floor(i / cols);
      var x = pad + c * (bw + gapX), y = pad + r * (bh + gapY);
      out.push('<rect x="' + x + '" y="' + y + '" width="' + bw + '" height="' + bh + '" rx="6"/>');
      wrap(p, 26).forEach(function (line, li, arr) {
        var ty = y + bh / 2 + (li - (arr.length - 1) / 2) * 14 + 4;
        out.push('<text x="' + (x + bw / 2) + '" y="' + ty + '">' + esc(line) + '</text>');
      });
      if (i < list.length - 1) {
        if ((i + 1) % cols === 0) {
          out.push('<path d="M' + (x + bw / 2) + ' ' + (y + bh) + ' v' + gapY + '" marker-end="url(#a)"/>');
        } else {
          out.push('<path d="M' + (x + bw) + ' ' + (y + bh / 2) + ' h' + gapX + '" marker-end="url(#a)"/>');
        }
      }
    });
    out.push('<defs><marker id="a" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">' +
      '<path d="M0 0 L8 4 L0 8 z"/></marker></defs>');
    out.push('</svg>');
    return out.join('');
  }

  function figureList(figures) {
    if (!figures || !figures.length) return '';
    return '<div class="cc-figs"><h5>' + esc(L('cc_figs', 'Figures in the source article')) + '</h5><ul>' +
      figures.map(function (f) {
        var href = f.figureUrl || f.articleUrl || '';
        return '<li>' + esc(f.label) + (f.caption ? ' — ' + esc(f.caption) : '') +
          (href ? ' <a href="' + esc(href) + '" rel="noopener">' + esc(L('cc_fig_open', 'open figure')) + '</a>' : '') + '</li>';
      }).join('') + '</ul></div>';
  }

  function render(data, consentTicket) {
    /* Concepts came back, so the compose path is working: whatever it last said about
       capacity is over. */
    if (ccCapacityAt) { ccCapacityAt = null; paintCcCapacity(); }
    var concepts = data.concepts || [];
    ccList.innerHTML = concepts.map(function (c) {
      var warn = (c.warnings || []).indexOf('novelty_language') >= 0
        ? '<p class="cc-warn">' + esc(L('cc_warn', 'This concept uses novelty wording. It is not a novelty finding.')) + '</p>' : '';
      return '<article class="cc-card">' +
        '<h4>' + esc(c.title) + '</h4>' +
        '<p class="cc-badge">' + esc(L('cc_based', 'Built from the prior art above')) + '</p>' +
        warn +
        '<p lang="en" dir="ltr">' + esc(c.abstract) + '</p>' +
        '<h5>' + esc(L('cc_steps', 'Build steps')) + '</h5>' +
        '<ol lang="en" dir="ltr">' + c.description.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' +
        '<h5>' + esc(L('cc_use', 'Where it is used')) + '</h5><p lang="en" dir="ltr">' + esc(c.use) + '</p>' +
        (c.parts.length ? '<h5>' + esc(L('cc_parts', 'Parts')) + '</h5><p class="cc-parts">' +
          c.parts.map(function (p) { return '<span>' + esc(p) + '</span>'; }).join('') + '</p>' : '') +
        schematic(c.parts) +
        (c.parts.length ? '<p class="cc-note">' + esc(L('cc_schematic',
          'Illustrative schematic. Not to scale. Not a manufacturing drawing.')) + '</p>' : '') +
        '<figure class="cc-figure">' +
        '<img class="cc-img" alt="' + esc(fmt(L('cc_img_alt', 'Generated illustration of {s}'), { s: c.title })) + '" hidden>' +
        '<p class="cc-imgstate" data-state="busy">' + esc(L('cc_img_loading', 'Drawing an illustration of this concept...')) + '</p>' +
        '<button class="btn ghost small cc-imgretry" type="button" hidden>' + esc(L('cc_img_retry', 'Draw this picture')) + '</button>' +
        '<figcaption>' + esc(L('cc_img_note', 'A generated illustration. Not to scale. Not a drawing of the actual device.')) + '</figcaption>' +
        '</figure>' +
        '<p class="cc-note">' + esc(L('cc_novelty', 'Novelty not assessed. Freedom to operate not assessed.')) + '</p>' +
        '<h5>' + esc(L('cc_sources', 'What the model read')) + '</h5>' +
        '<ul class="cc-src">' + c.basedOn.map(function (id) {
          var s = (data.sources || []).filter(function (x) { return (x.id || 'doi:' + x.doi) === id; })[0] || {};
          var item = papers.filter(function (p) { return p.id === id; })[0] || {};
          var kind = s.kind === 'pmc_fulltext' ? L('cc_full', 'full text')
            : s.kind === 'abstract' ? L('cc_abs', 'abstract only') : L('cc_none', 'no text found');
          return '<li><a href="' + citeUrl(item.doi || item.arxiv ? item : s) + '" rel="noopener">' + esc(item.title || citeLabel(s)) + '</a> · ' +
            esc(kind) + (s.chars ? ' · ' + esc(fmt(L('cc_chars', '{n} characters'), { n: num(s.chars) })) : '') +
            (s.via && s.via.name ? ' · ' + esc(s.via.name) : '') + figureList(s.figures) + '</li>';
        }).join('') + '</ul>' +
        '</article>';
    }).join('');
    if (ccSources) {
      ccSources.innerHTML = (data.sources || []).map(function (s) {
        var kind = s.kind === 'pmc_fulltext' ? L('cc_full', 'full text')
          : s.kind === 'abstract' ? L('cc_abs', 'abstract only') : L('cc_none', 'no text found');
        var why = s.reason ? ' (' + esc(s.reason) + ')' : '';
        return '<li>' + esc(citeLabel(s)) + ' · ' + esc(kind) + why + '</li>';
      }).join('');
    }
    if (ccUnused) {
      /* A person who ticks three records and gets concepts built from one has
         been misled about what they selected unless the page says so. */
      var skipped = data.unused || [];
      ccUnused.textContent = skipped.length ? fmt(L('cc_unused',
        '{n} of the {total} ticked records had no readable text and were not used: {list}. The concepts below are built only from the records that were read.'),
        { n: skipped.length, total: data.ticked || (skipped.length + (data.used || 0)),
          list: skipped.map(citeLabel).join(', ') }) : '';
    }
    if (ccUnused) {
      /* A person who ticks three records and gets concepts built from one has
         been misled about what they selected unless the page says so. */
      var unused = data.unused || [];
      ccUnused.textContent = unused.length ? fmt(L('cc_unused',
        '{n} of the {total} ticked records had no readable text and were not used: {list}. The concepts below are built only from the records that were read.'),
        { n: unused.length, total: data.ticked || (unused.length + (data.used || 0)),
          list: unused.map(citeLabel).join(', ') }) : '';
    }
    if (ccDropped) {
      var dropped = (data.dropped || []).length;
      ccDropped.textContent = dropped ? fmt(L('cc_dropped',
        '{n} concept(s) were dropped because they cited none of the ticked records or were incomplete.'), { n: dropped }) : '';
    }
    ccOut.hidden = false;
    drawImages(concepts, consentTicket);
  }

  /* The image path's own answer is the only thing that may set this line, exactly as
     with the compose note: a line saying the allowance is gone while pictures are
     being drawn would be a false no. It clears when a picture comes back. */
  var ccImageAt = null;
  var ccImageNote = document.createElement('p');
  ccImageNote.className = 'sub';
  ccImageNote.id = 'cc-image-capacity';
  ccImageNote.hidden = true;
  if (ccList && ccList.parentNode) ccList.parentNode.insertBefore(ccImageNote, ccList);
  function paintImageCapacity() {
    if (!ccImageNote) return;
    ccImageNote.hidden = !ccImageAt;
    ccImageNote.textContent = ccImageAt
      ? fmt(L('cc_img_capacity_out', 'The free image allowance for today is used up. It is back at {at} (Cairo time). The labelled schematics are still on the page.'), { at: ccImageAt })
      : '';
  }

  /* One image per concept, asked for after the text is on screen so a slow image
     never holds up the answer. Workers AI returns a data URI; without a binding
     the browser tries the no-key service from the visitor's own address. If both
     fail, the labelled schematic above stays as the picture. */
  function drawImages(concepts, consentTicket) {
    var figs = [].slice.call(ccList.querySelectorAll('figure.cc-figure'));
    var items = [];
    concepts.forEach(function (c, i) { if (figs[i]) items.push({ c: c, fig: figs[i], done: false, consentTicket: consentTicket }); });
    if (!items.length) return;

    var reason = {
      allowance: L('cc_img_allowance', 'The free image allowance for today is used. The labelled schematic is shown instead.'),
      unavailable: L('cc_img_unavailable', 'The image service is not available today. The labelled schematic is shown instead.'),
      queue: L('cc_img_queue', 'The free image service draws one picture at a time, so this one keeps the labelled schematic. Draw it on its own when the service frees up.'),
      /* The free service answers a limit notice instead of a picture when its
         allowance is gone. That is not an illustration of anything, and it must
         never be shown as one. */
      placeholder: L('cc_img_placeholder', 'The free image service answered with a limit notice instead of a picture, so this keeps the labelled schematic. Try again in a minute.')
    };

    function parts(item) {
      var img = item.fig.querySelector('img'), state = item.fig.querySelector('.cc-imgstate');
      var again = item.fig.querySelector('.cc-imgretry');
      return { img: img, state: state, again: again };
    }
    /* Which route drew the figure, said on the figure itself. Three free routes sit
       behind this: Workers AI, the public Space on Hugging Face, and Pollinations.
       A reader who is told "an illustration" and nothing else cannot tell a real
       drawing from a placeholder that got through. The names are product names, so
       the line needs no translation and cannot fall back to English mid-sentence. */
    function routeLabel(kind) {
      if (kind === 'workers_ai') return 'Flux \u00b7 Cloudflare Workers AI';
      if (kind === 'hf_space') return 'Flux \u00b7 Hugging Face public Space';
      if (kind === 'pollinations') return 'Flux \u00b7 Pollinations';
      return '';
    }
    function show(item, src, label) {
      var el = parts(item);
      item.done = true;
      if (el.img) { el.img.src = src; el.img.hidden = false; }
      if (el.state) {
        el.state.textContent = label || '';
        el.state.hidden = !label;
        el.state.setAttribute('data-state', 'ok');
      }
      if (el.again) el.again.hidden = true;
      /* The SVG remains visible above this illustration. Keep its own caption. */
      item.fig.setAttribute('data-ready', '1');
    }
    function fail(item, note) {
      var el = parts(item);
      if (el.img) el.img.hidden = true;
      if (el.state) { el.state.textContent = note; el.state.hidden = false; el.state.setAttribute('data-state', 'warn'); }
      if (el.again) el.again.hidden = false;
    }

    /* One at a time, in the order the concepts are shown. A picture that comes
       back as a data URI (the bound model) is fast, so the rest go together; a
       picture that has to be fetched from the no-key service costs that service
       a slot per network, so the rest keep the schematic and offer themselves
       one by one rather than five broken figures. */
    /* A picture that was already drawn is kept for this tab, so a reload or a
       re-render does not spend another call on a service that allows few. */
    function cacheKey(c) {
      // Hash the full image input tuple, not a truncated title/parts or raw text storage key.
      var key = JSON.stringify([c.title || '', c.parts || [], c.use || '']);
      var a = 2166136261, b = 5381;
      for (var i = 0; i < key.length; i += 1) {
        var ch = key.charCodeAt(i); a = Math.imul(a ^ ch, 16777619); b = (Math.imul(b, 33) + ch) >>> 0;
      }
      return 'cc-img:v2:' + (a >>> 0).toString(36) + ':' + b.toString(36) + ':' + key.length;
    }
    function usableImage(src, kind) { return typeof src === 'string' && /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/i.test(src) && Boolean(routeLabel(kind)); }
    function cacheGet(c) {
      try { var kept = JSON.parse(sessionStorage.getItem(cacheKey(c)) || 'null'); return kept && usableImage(kept.src, kept.kind) ? kept : null; } catch (e) { return null; }
    }
    function cachePut(c, src, kind) {
      if (!usableImage(src, kind)) return;
      try { sessionStorage.setItem(cacheKey(c), JSON.stringify({ src: src, kind: kind })); } catch (e) { /* full or blocked: the picture still shows */ }
    }

    var stopped = false;
    function draw(item, then) {
      var ticket = item.consentTicket;
      if (!innovatorDisclosureConsent.valid(ticket)) {
        fail(item, innovatorDisclosureConsent.notice(true));
        then({ ok: false, busy: false }); return;
      }
      var el = parts(item);
      if (el.state) { el.state.textContent = L('cc_img_loading', 'Drawing an illustration of this concept...'); el.state.hidden = false; el.state.setAttribute('data-state', 'busy'); }
      if (el.again) el.again.hidden = true;
      post('/api/innovator/image', { concept: { title: item.c.title, parts: item.c.parts, use: item.c.use } }, ticket)
        .then(function (res) {
          var data = res.body || {};
          if (!innovatorDisclosureConsent.valid(ticket)) { fail(item, innovatorDisclosureConsent.notice(true)); then({ ok: false, busy: false }); return; }
          if (data.dataUrl) {
            if (!res.ok || !usableImage(data.dataUrl, data.kind)) { fail(item, reason.placeholder); then({ ok: false, busy: false }); return; }
            if (ccImageAt) { ccImageAt = null; paintImageCapacity(); }
            show(item, data.dataUrl, routeLabel(data.kind)); cachePut(item.c, data.dataUrl, data.kind); then({ ok: true }); return;
          }
          if (data.url) {
            if (!res.ok || !routeLabel(data.kind)) { fail(item, reason.placeholder); then({ ok: false, busy: false }); return; }
            /* The service can answer 200 with a picture, 402 with a limit notice,
               or a card drawn as an image. All three are checked: the answer must
               be an image, at the size the page asked for, or it is not a picture
               of this concept and is not shown as one. */
            if (!innovatorDisclosureConsent.valid(ticket)) { fail(item, innovatorDisclosureConsent.notice(true)); then({ ok: false, busy: false }); return; }
            fetch(data.url, { mode: 'cors', cache: 'no-store' })
              .then(function (r) {
                var ct = (r.headers.get('content-type') || '').toLowerCase();
                if (!r.ok || ct.indexOf('image/') !== 0) throw new Error('placeholder');
                return r.blob();
              })
              .then(function (blob) {
                var obj = URL.createObjectURL(blob);
                var probe = new Image();
                probe.onload = function () {
                  if (probe.naturalWidth !== 768 || probe.naturalHeight !== 512) {
                    URL.revokeObjectURL(obj); fail(item, reason.placeholder); then({ ok: false, busy: false }); return;
                  }
                  if (!innovatorDisclosureConsent.valid(ticket)) { URL.revokeObjectURL(obj); fail(item, innovatorDisclosureConsent.notice(true)); then({ ok: false, busy: false }); return; }
                  show(item, obj, routeLabel(data.kind)); then({ ok: true });
                };
                probe.onerror = function () { URL.revokeObjectURL(obj); fail(item, reason.unavailable); then({ ok: false, busy: false }); };
                probe.src = obj;
              })
              .catch(function () { fail(item, reason.placeholder); then({ ok: false, busy: false }); });
            return;
          }
          if (data.reason === 'allowance_used') { ccImageAt = data.resetAt || 'the daily reset'; paintImageCapacity(); }
          /* Which sentence the reader gets depends on why every route refused, and
             they do not all refuse for the same reason. On 24 December the first
             route's allowance was spent while the other two were only busy, and the
             page told the reader the whole allowance was gone: true of one route,
             false about the picture. A busy route is the queue sentence. */
          var busy = data.second === 'queue' || data.third === 'queue';
          fail(item, busy ? reason.queue : (data.reason === 'allowance_used' ? reason.allowance : reason.unavailable));
          then({ ok: false, busy: busy, waitSeconds: data.waitSeconds || 0 });
        })
        .catch(function () { fail(item, reason.unavailable); then({ ok: false, busy: false }); });
    }

    /* Every concept gets a picture. The free routes refuse in bursts - the Space
       after a couple of calls in a row, Pollinations inside its 45-second window -
       so a refusal is not an answer: the concept goes back in the queue and is
       asked again a little later, one at a time, until it draws or the page has
       waited long enough to say so honestly. Measured on 24 December: asked in a
       burst, one of three concepts drew; asked with a gap, each one drew. */
    /* Pollinations answers one image every 45 seconds per network and says so in
       its refusal, so the wait it names is the wait to take; the fixed ladder is
       only for a refusal that names nothing. Three pictures through one door at
       45 seconds each is a couple of minutes, and the page says so while it waits
       rather than handing back a concept with no figure. */
    var WAIT_MS = [8000, 30000, 50000];
    var deadline = Date.now() + 300000;
    var queue = items.slice();

    function drop(item) {
      var at = queue.indexOf(item);
      if (at >= 0) queue.splice(at, 1);
    }

    function pump() {
      if (stopped) return;
      var pending = null;
      for (var k = 0; k < queue.length; k += 1) {
        if (!queue[k].done && !queue[k].waiting) { pending = queue[k]; break; }
      }
      if (!pending) return;
      var item = pending;
      item.waiting = true;
      draw(item, function (out) {
        item.waiting = false;
        if (out && out.ok) { drop(item); pump(); return; }
        item.tries = (item.tries || 0) + 1;
        var named = out && out.waitSeconds ? Math.min((out.waitSeconds + 3) * 1000, 60000) : 0;
        var wait = named || WAIT_MS[item.tries - 1];
        if (out && out.busy && wait && item.tries <= WAIT_MS.length + 1 && Date.now() + wait < deadline) {
          if (parts(item).state) {
            parts(item).state.textContent = fmt(L('cc_img_waiting', 'The free image service is busy. Asking again in {s} seconds.'), { s: String(Math.round(wait / 1000)) });
          }
          setTimeout(function () { item.waiting = false; pump(); }, wait);
          return;
        }
        drop(item);
        pump();
      });
    }

    items.forEach(function (item) {
      var el = parts(item);
      var kept = cacheGet(item.c);
      if (kept) { show(item, kept.src, routeLabel(kept.kind)); drop(item); }
      if (el.again) el.again.addEventListener('click', function () {
        if (item.done || item.waiting) return;
        var retryTicket = innovatorDisclosureConsent.capture();
        if (retryTicket === null) { fail(item, innovatorDisclosureConsent.notice(true)); return; }
        item.consentTicket = retryTicket;
        item.tries = 0;
        if (queue.indexOf(item) < 0) queue.push(item);
        pump();
      });
    });
    pump();
  }


  function go() {
    if (busy) return;
    showTab('studio');
    var consentTicket = innovatorDisclosureConsent.capture();
    if (consentTicket === null) {
      var box = document.getElementById('cc-consent');
      if (box) box.focus();
      say(ccStatus, innovatorDisclosureConsent.notice(false), 'warn');
      return;
    }
    var items = studioSelection().items;
    if (!items.length) {
      /* One sentence for three different problems sent a reader to fix a DOI that
         already existed. Each record now says which thing it lacks. */
      var blocked = papers.filter(function (p) { return picked[p.id]; });
      if (blocked.length) {
        say(ccStatus, fmt(L('cc_no_usable', 'Nothing was sent: none of the records you ticked can be used, and each one says why: {list}. Use “{only}” to see the records that can.'),
          { list: blocked.slice(0, 4).map(function (p) {
              var why = blockedReason(p) === 'noid' ? L('iv_read_nocite', 'text this page can read, no DOI to cite') : L('iv_read_no', 'metadata only, no text to read');
              return (p.title || p.id) + ' (' + why + ')';
            }).join('; '),
            only: L('only_readable', 'Only records Studio can use') }), 'warn');
        return;
      }
      say(ccStatus, doiHelpText, 'warn');
      return;
    }
    busy = true; ccRun.disabled = true; ccOut.hidden = true;
    /* What leaves the page, said before it leaves: how many records, how much text, and
       how many records hit the per-record limit. The route sends at most 8,000 characters
       of each record, so a record that was longer is named here rather than implied. */
    var sendChars = 0, cut = 0;
    items.forEach(function (it) {
      var body = String(it.text || it.abstract || '');
      sendChars += body.length;
      if (body.length >= 8000) cut += 1;
    });
    var preview = fmt(L('cc_send_preview', 'Sending {n} records and {chars} characters of text; {k} of them are cut at the {limit}-character limit.'),
      { n: items.length, chars: sendChars, k: cut, limit: 8000 });
    say(ccStatus, fmt(L('cc_running', 'Reading {n} records, then writing the concepts…'), { n: items.length }) + ' ' + preview, 'busy');
    var started = Date.now();
    post('/api/innovator/concepts', { items: items, field: (ccField && ccField.value || '').trim(), query: lastParams ? lastParams.q : '' }, consentTicket)
      .then(function (res) {
        var data = res.body || {};
        var secs = Math.round((Date.now() - started) / 1000);
        if (data.error === 'ai_not_configured') { say(ccStatus, L('cc_no_model', 'The model is not bound to this deployment, so no concepts were written.'), 'error'); return; }
        /* Three different failures, three different sentences: no model bound, the model
           did not answer in time, the model answered with something unusable. Telling them
           apart is the difference between "ask again" and "this will never work here". */
        if (data.error === 'model_failed') {
          /* The compose path is the only thing that may set this line. */
          if (data.reason === 'quota' || data.reason === 'busy_then_quota') { ccCapacityAt = data.resetAt || 'the daily reset'; paintCcCapacity(); }
          /* The reason the server sent decides the sentence. A busy model clears in
             a minute and a spent allowance clears at midnight UTC, so telling
             someone to wait until tomorrow when the answer is forty seconds away
             is how a person stops trying. */
          say(ccStatus, data.reason === 'busy'
            ? L('cc_model_busy', 'The model is busy for a moment, so nothing was written. Your records are still ticked; run it again in a minute.')
            : data.reason === 'busy_then_quota'
              ? (data.resetAt
        ? fmt(L('cc_model_busy_quota_at', 'The model was busy for the moment and today\'s free allowance is used up, so nothing was written. Run it again in a minute, or after {at} (Cairo time).'), { at: data.resetAt })
        : L('cc_model_busy_quota', 'The model was busy for the moment and today\'s free allowance is used up, so nothing was written. Run it again in a minute, or after the daily reset.'))
              : data.reason === 'quota'
                ? (data.resetAt
                  ? fmt(L('cc_model_quota_at', 'The free model allowance for today is used up, so nothing was written. It is back at {at} (Cairo time).'), { at: data.resetAt })
                  : L('cc_model_quota', 'The free model allowance for today is used up, so nothing was written. It is back after the daily reset.'))
                : data.state === 'timeout'
                  ? L('cc_model_timeout', 'The model did not answer in time, so nothing was written. Your records are still ticked; run it again.')
                  /* Name the provider that failed. "The model failed" tells a reader nothing
                     about what happened, and the page names the model it uses elsewhere. */
                  : fmt(L('cc_model_failed_named', '{p} did not write the concepts, so nothing was shown. Run it again, or read what it answered in the notice above.'),
                    { p: [data.provider, data.model].filter(Boolean).join(' ') || L('cc_model_unknown', 'the model') }), 'error');
          return;
        }
        if (data.reason === 'no_open_text') {
          /* Name what could not be read, and put the filter one click away. The old
             sentence told a person to tick records that have full text without
             saying which those are, which is a guess with a wrong default. */
          var blank = papers.filter(function (p) { return picked[p.id] && !usable(p); });
          var ccFilter = document.getElementById('cc-filter');
          if (blank.length) {
            say(ccStatus, fmt(L('cc_no_text_named',
              'None of the records you ticked has text this page can read, so no concept was written. These are metadata only: {list}. Use “{only}” to see the records that will work.'),
              { list: blank.slice(0, 4).map(function (p) { return p.title; }).join('; '),
                only: L('only_readable', 'Only records this page can read') }), 'warn');
            if (ccFilter) {
              ccFilter.hidden = false;
              ccFilter.onclick = function () {
                if (readEl) { readEl.checked = true; renderResults(); paintSelection(); }
                ccFilter.hidden = true;
                showTab('sources');
                say(ccStatus, L('cc_filter_on', 'The list now shows only records this page can read. Tick three and run it again.'), 'ok');
              };
            }
            return;
          }
          say(ccStatus, L('cc_no_text', 'These records do not have open full text or an abstract this page can read, so no concept was written. Tick records that have full text, or search again.'), 'warn');
          return;
        }
        /* Fewer than three came back but some did: show them and say how many, so the
           work that passed every check is not thrown away behind a refusal. */
        if (data.status === 'partial') {
          render(data, consentTicket);
          say(ccStatus, fmt(L('cc_partial', '{n} of {need} concepts came back and are shown below. Run it again for more.'),
            { n: (data.concepts || []).length, need: data.needed || 3 }) +
            ' · ' + fmt(L('cc_secs', '{n}s'), { n: secs }), 'warn');
          return;
        }
        /* A refusal that says how many survived and what to do, not only that it refused. */
        if (data.reason === 'too_few_sourced_concepts') {
          say(ccStatus, data.message || fmt(L('cc_too_few', 'Only {n} concepts cited the records you ticked and three are needed. Tick records with full text and try again.'), { n: data.kept || 0 }), 'warn');
          return;
        }
        /* Each failure gets its own sentence: a retry cannot fix an unbound model,
           and telling someone to try again when the cause is the deployment is a lie. */
        if (data.error === 'ai_not_configured') {
          say(ccStatus, L('cc_no_model', 'The model is not bound to this deployment, so no concepts were written.'), 'error');
          return;
        }
        if (data.error === 'model_failed' || data.reason === 'model_failed') {
          say(ccStatus, L('cc_model_failed', 'The model call failed, so no concepts were written. Try again in a moment.'), 'error');
          return;
        }
        if (!res.ok || data.error || data.status === 'refused') {
          say(ccStatus, L('cc_failed', 'The concepts did not come back. Try again.'), 'error');
          return;
        }
        render(data, consentTicket);
        /* A record the page could not send was dropped before the request, so the
           server's unused line cannot mention it. Without this the run reads as if
           everything ticked was used, which is the confusion the badge was meant to
           end. */
        var notSent = studioSelection().excluded;
        /* "Built from the ticked prior art" is not true when some ticks were never
           sent; the sentence says what was actually read instead. */
        var readyKey = notSent.length ? 'cc_ready_read' : 'cc_ready';
        var readyDefault = notSent.length ? '{n} concepts, built from the records that were read.'
          : '{n} concepts, built from the ticked prior art.';
        say(ccStatus, fmt(L(readyKey, readyDefault), { n: (data.concepts || []).length }) +
          ' · ' + fmt(L('cc_secs', '{n}s'), { n: secs }) +
          (notSent.length ? ' ' + fmt(LN('cc_not_sent', notSent.length, '{n} of the ticked records were not sent: {list}. Each one lacks a DOI or arXiv number, or the text this page can read.'),
            { n: notSent.length, list: notSent.slice(0, 4).join('; ') }) : ''), 'ok');
      })
      .catch(function () { say(ccStatus, L('cc_failed', 'The concepts did not come back. Try again.'), 'error'); })
      .then(function () { busy = false; paintSelection(); });
  }

  ccRun.addEventListener('click', go);
  var ccClear = document.getElementById('cc-clear');
  if (ccClear) ccClear.addEventListener('click', function () {
    picked = {}; paintSelection(); renderResults();
    ccList.innerHTML = ''; if (ccSources) ccSources.innerHTML = '';
    if (ccDropped) ccDropped.textContent = '';
    if (ccUnused) ccUnused.textContent = '';
    ccOut.hidden = true; say(ccStatus, '', '');
  });
})();
/* ---- The conversation: a rough idea in, a structured invention draft out.
   Rendering a new or restored draft performs no automatic picture request.
   The draft gives a parts index, not spatial relationships or fabrication geometry. */
(function () {
  var panel = document.getElementById('tk-panel');
  if (!panel) return;
  var thread = document.getElementById('tk-thread');
  var input = document.getElementById('tk-input');
  var sendBtn = document.getElementById('tk-send');
  var composeBtn = document.getElementById('tk-compose');
  var retryBtn = document.getElementById('tk-retry');
  var clearBtn = document.getElementById('tk-clear');
  var tkMode = document.getElementById('tk-mode');
  var micBtn = document.getElementById('tk-mic');
  var statusEl = document.getElementById('tk-status');
  var out = document.getElementById('tk-out');
  var i18n = {};
  /* The page's i18n block is flat; some builds nest it under the project name. */
  try {
    var parsed = JSON.parse((document.getElementById('i18n') || {}).textContent || '{}');
    i18n = parsed.innovator || parsed || {};
  } catch (e) { i18n = {}; }
  var L = function (k, d) { return i18n[k] || d; };
  var lang = (document.documentElement.lang || 'en').slice(0, 2);
  var messages = [];
  var current = null;      /* the written invention, once there is one */
  var busy = false;
  var generation = 0; // clearing the conversation invalidates all pending UI replies
  var STORE = 'atlas.innovator.talk.v1';

  function save() {
    try {
      localStorage.setItem(STORE, JSON.stringify({ messages: messages, invention: current }));
    } catch (e) { /* a full or blocked store must not break the page */ }
  }
  function load() {
    try {
      var raw = localStorage.getItem(STORE);
      if (!raw) return;
      var data = JSON.parse(raw);
      (data.messages || []).forEach(function (m) { bubble(m.role === 'user' ? 'user' : 'assistant', m.content); });
      messages = data.messages || [];
      if (data.invention && data.invention.title) { current = data.invention; renderInvention(current); composeBtn.hidden = true; }
      if (clearBtn && (messages.length || current)) clearBtn.hidden = false;
    } catch (e) { /* a bad store is treated as empty */ }
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function say(el, text, state) {
    if (!el) return;
    el.textContent = text || '';
    if (state) el.setAttribute('data-state', state); else el.removeAttribute('data-state');
  }
  function bubble(role, text, cited, snapshot) {
    var d = document.createElement('div');
    d.className = 'tk-msg tk-' + role;
    var extra = '';
    try { extra = citedLine(cited, snapshot); } catch (e) { extra = ''; }
    d.innerHTML = '<span class="tk-who">' + esc(role === 'user' ? L('tk_you', 'You') : L('tk_it', 'It')) + '</span>' +
      '<p>' + esc(text) + '</p>' + extra;
    thread.appendChild(d);
    thread.scrollTop = thread.scrollHeight;
  }
  /* A reply that used a record says which one, as a link a person can open. */
  /* This closure's own copies: a function defined in the search closure is not
     visible here, and calling one threw inside the render and turned a good reply
     into a failure message. */
  function talkTypeLabel(type) {
    var map = {
      'journal-article': L('type_journal', 'Journal article'),
      'proceedings-article': L('type_proc', 'Conference paper'),
      'book-chapter': L('type_chapter', 'Book chapter'),
      'posted-content': L('type_preprint', 'Preprint'),
      'preprint': L('type_preprint', 'Preprint')
    };
    return map[type] || type || '';
  }
  function talkProv(rec) {
    var bits = [];
    if (rec && rec.register) bits.push(rec.register);
    if (rec && rec.type) bits.push(talkTypeLabel(rec.type));
    return bits.join(' · ');
  }
  function citedLine(cited, snapshot) {
    if (!cited || !cited.length) return '';
    /* Only records from this turn's own selection are shown, and each one carries
       its register and type. A DOI is isolated so it does not reverse in Arabic. */
    var known = function (id) { return (snapshot || []).some(function (it) { return 'doi:' + it.doi === id; }); };
    var find = function (id) { return (snapshot || []).filter(function (it) { return 'doi:' + it.doi === id; })[0] || null; };
    var links = cited.filter(known).map(function (id) {
      var doi = String(id).replace(/^doi:/, '');
      var it = find(id) || {};
      var prov = talkProv(it);
      /* doiUrl lives in the search closure; this builds the link here. */
      var href = doi ? 'https://doi.org/' + doi.split('/').map(encodeURIComponent).join('/') : '';
      return '<a href="' + href + '" rel="noopener"><bdi dir="ltr">' + esc(doi) + '</bdi></a>' +
        (prov ? ' <span class="prov">' + esc(prov) + '</span>' : '');
    }).join(' · ');
    if (!links) return '';
    return '<p class="tk-cited">' + esc(L('tk_cited', 'From the records you ticked: ')) + links + '</p>';
  }
  function tickedItems() {
    return window.atlasInnovatorTicked ? window.atlasInnovatorTicked() : [];
  }
  function post(url, body, consentTicket) {
    if (!innovatorDisclosureConsent.valid(consentTicket))
      return Promise.resolve({ ok: false, data: { error: 'consent_required' } });
    return fetch(url, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    }).then(function (r) { return r.json().then(function (d) { return { ok: r.ok, data: d }; }); });
  }

  /* What this conversation is grounded in, said before anyone types. A general
     conversation is allowed, but it is labelled as one. */
  function paintMode() {
    if (!tkMode) return;
    var items = tickedItems();
    var regs = [];
    items.forEach(function (it) { if (it.register && regs.indexOf(it.register) < 0) regs.push(it.register); });
    if (items.length) {
      /* fmt lives in the other closure; this line builds its own string. */
      var tpl = items.length === 1
        ? L('tk_grounded_one', 'Grounded in the 1 record you ticked ({s}).')
        : L('tk_grounded', 'Grounded in the {n} records you ticked ({s}).');
      tkMode.textContent = tpl
        .replace('{n}', String(items.length))
        .replace('{s}', regs.join(', ') || L('tk_no_register', 'register not given'));
      tkMode.setAttribute('data-state', 'ok');
    } else {
      tkMode.textContent = L('tk_general',
        'General conversation: no records ticked, so nothing here is grounded in a source. Tick records in Sources to ground it.');
      tkMode.setAttribute('data-state', 'warn');
    }
  }
  window.atlasInnovatorMode = paintMode;

  function send() {
    var text = (input.value || '').trim();
    /* An empty box used to do nothing at all: no message, no focus, no reason.
       Say what is missing and put the cursor where the person has to type. */
    if (!text) {
      say(statusEl, L('tk_need_text', 'Type a question first, then send.'), 'warn');
      input.focus();
      return;
    }
    if (busy) return;
    /* The chat sends the ticked records and the question to the model, so it asks the
       same question the studio does, and it keeps its own copy of the check: the panes
       are separate closures and a helper defined in one does not exist in the other. */
    var consentTicket = innovatorDisclosureConsent.capture();
    if (consentTicket === null) {
      /* The consent lives in this panel too now. Pointing at the Studio checkbox sent a
         reader to a control that was not on their screen and could not be reached from
         this tab. */
      var box = document.getElementById('tk-consent');
      if (box) box.focus();
      say(statusEl, innovatorDisclosureConsent.notice(false), 'warn');
      return;
    }
    var turn = ++generation;
    if (clearBtn) clearBtn.hidden = false;
    bubble('user', text);
    messages.push({ role: 'user', content: text });
    input.value = '';
    busy = true; sendBtn.disabled = true;
    say(statusEl, L('tk_thinking', 'Thinking...'), '');
    if (current) { revise(consentTicket, turn); return; }
    var snapshot = tickedItems();
    post('/api/innovator/talk', { mode: 'talk', messages: messages, language: lang, items: snapshot }, consentTicket)
      .then(function (res) {
        if (turn !== generation) return;
        if (!res.ok) {
          /* Its own line: "so no concepts were written" describes the concept panel,
             not this one. */
          say(statusEl, res.data && res.data.error === 'ai_not_configured'
            ? L('ai_fail', 'The model did not answer. Nothing was written.')
            : L('tk_err', 'It did not answer. Try again.'), 'error');
          return;
        }
        if (clearBtn) clearBtn.hidden = false;
        try { bubble('assistant', res.data.reply, res.data.cited, snapshot); }
        catch (e) { say(statusEl, L('tk_render_failed', 'The reply arrived but could not be shown. Copy it from the log above.'), 'error'); }
        /* A capacity sentence is not a turn of the conversation: it must not go
           back to the model as something it said. */
        if (res.data.capacity) { say(statusEl, '', ''); return; }
        messages.push({ role: 'assistant', content: res.data.reply });
        if (res.data.ready) {
          composeBtn.hidden = false;
          say(statusEl, L('tk_ready', 'The idea has what it needs. Write it up when you are ready.'), 'ok');
        } else if (res.data.missing && res.data.missing.length) {
          say(statusEl, L('tk_still', 'Still open: ') + res.data.missing.join(' · '), '');
        } else {
          say(statusEl, '', '');
        }
      })
      .catch(function () { if (turn === generation) say(statusEl, L('tk_err', 'It did not answer. Try again.'), 'error'); })
      .then(function () { if (turn !== generation) return; busy = false; sendBtn.disabled = false; input.focus(); save(); });
  }

  /* One revision turn: the instruction is the last thing the person said, the
     invention is what is on screen, and what comes back replaces it. */
  function revise(consentTicket, turn) {
    post('/api/innovator/talk', { mode: 'revise', messages: messages, invention: current, language: lang }, consentTicket)
      .then(function (res) {
        if (turn !== generation) return;
        if (!res.ok) {
          say(statusEl, res.data && res.data.error === 'incomplete_invention'
            ? L('tk_incomplete', 'It could not write the whole invention yet. Answer one more question.')
            : res.data && res.data.message ? res.data.message
              : L('tk_err', 'It did not answer. Try again.'), 'error');
          return;
        }
        current = res.data;
        renderInvention(current);
        var changed = (res.data.changed || []).filter(Boolean);
        say(statusEl, changed.length
          ? L('tk_changed', 'Changed: ') + changed.join(' · ')
          : L('tk_revised', 'Revised.'), 'ok');
        if (changed.length) bubble('assistant', (L('tk_changed', 'Changed: ')) + changed.join(' · '));
        save();
      })
      .catch(function () { if (turn === generation) say(statusEl, L('tk_err', 'It did not answer. Try again.'), 'error'); })
      .then(function () { if (turn !== generation) return; busy = false; sendBtn.disabled = false; input.focus(); });
  }

  // Estimates stay in the page and in the user's download, never the chat.
  function projectBudget(inv, host) {
    var ar = lang === 'ar';
    var box = document.createElement('details');
    box.className = 'tk-part';
    function add(parent, tag, text) {
      var node = document.createElement(tag);
      node.textContent = text;
      parent.appendChild(node);
      return node;
    }
    add(box,'summary', ar ? 'تكلفة النموذج ونقطة التعادل' : 'Prototype cost and break-even');
    add(box,'p',ar ? 'أدخل عروض الأسعار بنفس العملة. التقدير محلي، ويُضاف للملف عند اكتماله. نزّل الملف قبل تعديل الفكرة.' :
      'Use supplier quotes in one currency. Download before revising the idea. Only complete estimates enter the draft.');
    function field(parent,label,value,mode) {
      var wrap = add(parent,'label',label + ' ');
      wrap.setAttribute('style','display:block');
      var input = add(wrap,'input','');
      input.value = value;
      input.inputMode = mode || 'decimal';
      input.dir = 'ltr';
      input.setAttribute('style','max-width:100%');
      return input;
    }
    var currency = field(box, ar?'رمز العملة':'Currency code', ar?'EGP':'USD','text');
    var batch = field(box, ar?'عدد المنتجات':'Batch size','1','numeric');
    var fixed = field(box, ar?'تكلفة التجهيز مرة واحدة':'One-time setup','0');
    var variable = field(box, ar?'العمالة والمصاريف الأخرى لكل منتج':'Labour and other costs per product','0');
    var sale = field(box, ar?'سعر البيع للوحدة، اختياري':'Selling price per product (optional)','');
    var rows = (Array.isArray(inv.parts)?inv.parts:[]).filter(Boolean).map(function(p,i) {
      var line = add(box,'div','');
      add(line,'strong',(i+1)+'. '+p.name);
      return {line:line,name:p.name,qty:field(line,ar?'الكمية لكل منتج':'Quantity per product','1'),
        price:field(line,ar?'سعر وحدة الخامة أو القطعة':'Price per material unit or part','')};
    });
    var output = add(box,'p','');
    output.setAttribute('role','status');
    function read(input) {
      var v = input.value.trim().replace(/[٠-٩]/g,function(d){return d.charCodeAt(0)-1632;}).replace(/٫/g,'.');
      return /^\d+(?:\.\d{1,4})?$/.test(v) ? Number(v) : NaN;
    }
    function calculate() {
      var n=read(batch), setup=read(fixed), extra=read(variable), selling=sale.value.trim()?read(sale):null;
      var code=currency.value.trim().toUpperCase();
      var parts=rows.map(function(r){return {name:r.name,quantity:read(r.qty),price:read(r.price),offer:r.offer||undefined};});
      var unit=parts.reduce(function(s,p){return s+p.quantity*p.price;},extra);
      var total=setup+n*unit;
      if (!/^[A-Z]{3}$/.test(code) || !Number.isSafeInteger(n) || n<1 || !parts.length ||
          parts.some(function(p){return !(p.quantity>0);}) || !(total<1e12) ||
          (selling!==null && !(selling*n<1e12))) {
        output.textContent=ar?'راجع الكميات والأسعار ورمز العملة. استخدم حتى ٤ منازل عشرية.':'Check all quantities, prices and currency. Use up to four decimals.';
        return null;
      }
      var fmt=function(x){return x.toFixed(2)+' '+code;};
      var msg=(ar?'تكلفة الدفعة ':'Batch cost ')+fmt(total)+(ar?' · متوسط المنتج ':' · Average product cost ')+fmt(total/n);
      var estimate={source:'user_estimate',currency:code,batch:n,setup:setup,other_per_product:extra,parts:parts,
        batch_cost:Number(total.toFixed(2)),average_cost:Number((total/n).toFixed(2)),selling_price:selling};
      if (selling!==null) {
        var contribution=Math.round((selling-unit)*1e8);
        var count=contribution>0?Math.ceil(Math.round(setup*1e4)*1e4/contribution):null;
        estimate.break_even_units=Number.isSafeInteger(count)?count:null;
        estimate.batch_balance=Number((selling*n-total).toFixed(2));
        msg+=(ar?' · صافي الدفعة حسب المدخلات ':' · Batch balance ')+fmt(estimate.batch_balance)+
          (ar?' · عدد وحدات التعادل ':' · Break-even units ')+(estimate.break_even_units===null?(ar?'غير متاح':'unavailable'):count);
      }
      output.textContent=msg;
      return estimate;
    }
    if (rows.length && box.ownerDocument) {
      import('/lib/customs/offer-comparison.mjs').then(function (mod) {
        rows.forEach(function (r) {
          var reset = mod.offerPanel(r.line,ar,function(){return currency.value.trim().toUpperCase();},function(offer){
            r.price.value=String(offer.value);
            r.offer=offer;
            calculate();
          });
          r.price.addEventListener('input',function(){r.offer=null;});
          currency.addEventListener('input',function(){
            reset();
            if (r.offer) {r.price.value='';r.offer=null;}
          });
        });
      }).catch(function(){add(box,'p',ar?'تعذّر تحميل المقارنة، أدخل أسعار الموردين يدويًا.':'Comparison unavailable. Enter supplier quotes manually.');});
    }
    box.addEventListener('input',calculate);
    host.appendChild(box);
    calculate();
    return calculate;
  }

  function renderInvention(inv) {
    /* Each part is a block, not a table row: four columns do not fit a 390px
       screen, and a table that scrolls sideways hides the thing being described. */
    var parts = (Array.isArray(inv.parts) ? inv.parts : []).filter(Boolean).map(function (p, i) {
      return '<li class="tk-part"><p class="tk-part-name"><span class="tk-part-number" aria-hidden="true">' + (i + 1) + '</span>' + esc(p.name) + '</p>' +
        '<p class="tk-part-meta">' + [esc(p.material), esc(p.size)].filter(Boolean).join(' · ') + '</p>' +
        (p.role ? '<p class="tk-part-role">' + esc(p.role) + '</p>' : '') + '</li>';
    }).join('');
    out.innerHTML = '<article class="tk-inv">' +
      '<h3>' + esc(inv.title) + '</h3>' +
      '<p class="cc-badge">' + esc(L('tk_label', 'Written from your description. Not a novelty search.')) + '</p>' +
      '<p lang="en" dir="ltr">' + esc(inv.summary) + '</p>' +
      '<h4>' + esc(L('cc_parts', 'Parts')) + '</h4>' +
      '<ol class="tk-parts">' + parts + '</ol>' +
      '<h4>' + esc(L('cc_steps', 'Build steps')) + '</h4><ol lang="en" dir="ltr">' +
      (inv.assembly || []).map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' +
      '<h4>' + esc(L('cc_use', 'Where it is used')) + '</h4><p lang="en" dir="ltr">' + esc(inv.use) + '</p>' +
      (inv.toMeasure && inv.toMeasure.length ? '<h4>' + esc(L('tk_measure', 'Measure or choose before building')) + '</h4><ul>' +
        inv.toMeasure.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') +
      (inv.limits && inv.limits.length ? '<h4>' + esc(L('tk_limits', 'What this does not settle')) + '</h4><ul>' +
        inv.limits.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') +
      '<div class="tk-output-actions"><button type="button" class="btn ghost small" data-tk-export>' +
      esc(L('tk_export', 'Download technical draft (JSON)')) + '</button></div>' +
      '<p class="cc-note">' + esc(L('cc_novelty', 'Novelty not assessed. Freedom to operate not assessed.')) + '</p>' +
      '</article>';
    var readBudget = projectBudget(inv,out.querySelector('.tk-inv'));
    out.querySelector('[data-tk-export]').addEventListener('click', function () {
      var asText = function (x) { return typeof x === 'string' ? x : ''; };
      var textList = function (x) { return Array.isArray(x) ? x.filter(function (v) { return typeof v === 'string'; }) : []; };
      var draft = {
        format: 'atlas-innovator-technical-draft/v1',
        status: 'unverified_draft',
        novelty_assessed: false,
        fabrication_ready: false,
        title: asText(inv.title),
        summary: asText(inv.summary),
        parts: (Array.isArray(inv.parts) ? inv.parts : []).filter(Boolean).map(function (p, i) {
          return { index: i + 1, name: asText(p.name), material: asText(p.material), size: asText(p.size), role: asText(p.role) };
        }),
        assembly: textList(inv.assembly),
        use: asText(inv.use),
        to_measure: textList(inv.toMeasure),
        limits: textList(inv.limits)
      };
      var budget = readBudget();
      if (budget) draft.budget = budget;
      var url = URL.createObjectURL(new Blob([JSON.stringify(draft, null, 2) + '\n'], {type:'application/json'}));
      var link = document.createElement('a'); link.href = url; link.download = 'atlas-technical-draft.json';
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    });
  }

  /* Every failure says which failure it is and leaves a button that runs it
     again, because a dead end here is the end of the whole flow. */
  function talkFailed(res) {
    var body = (res && res.data) || {};
    var code = body.error || '';
    var msg = code === 'ai_not_configured' ? L('tk_no_model', 'The model is not bound to this deployment, so nothing was written.')
      : code === 'model_failed' ? L('tk_model_failed', 'The model call failed, so nothing was written.')
        : code === 'incomplete_invention' ? L('tk_incomplete_detail',
          'The answer came back short: {parts} parts and {steps} build steps, and at least 3 parts and 6 steps are needed.')
          .replace('{parts}', String((body.detail && body.detail.parts) || 0))
          .replace('{steps}', String((body.detail && body.detail.assembly) || 0))
          : code === 'unreadable_model_output' ? L('tk_unreadable', 'The model answered in a shape this page cannot read.')
            : (body.message || L('tk_err', 'It did not answer. Try again.'));
    say(statusEl, msg, 'error');
    if (retryBtn) retryBtn.hidden = false;
  }

  function compose() {
    if (busy) return;
    var consentTicket = innovatorDisclosureConsent.capture();
    if (consentTicket === null) {
      var box = document.getElementById('tk-consent');
      if (box) box.focus();
      say(statusEl, innovatorDisclosureConsent.notice(false), 'warn');
      return;
    }
    var turn = ++generation;
    busy = true; composeBtn.disabled = true;
    if (retryBtn) retryBtn.hidden = true;
    say(statusEl, L('tk_thinking', 'Thinking...'), '');
    post('/api/innovator/talk', { mode: 'compose', messages: messages, language: lang }, consentTicket)
      .then(function (res) {
        if (turn !== generation) return;
        if (!res.ok) { talkFailed(res); return; }
        current = res.data;
        renderInvention(current);
        composeBtn.hidden = true;
        say(statusEl, L('tk_written', 'Written. Say what to change and it changes.'), 'ok');
        save();
      })
      .catch(function () { if (turn === generation) talkFailed(null); })
      .then(function () { if (turn !== generation) return; busy = false; composeBtn.disabled = false; });
  }

  if (input) input.placeholder = L('tk_ph', input.placeholder);
  load();
  if (retryBtn) retryBtn.addEventListener('click', function () { if (composeBtn && !composeBtn.hidden) compose(); else send(); });
  /* Starting again is a control, not a reload: the conversation, the written
     invention and the stored copy all go, and the panel goes back to its start. */
  if (clearBtn) clearBtn.addEventListener('click', function () {
    generation++;
    busy = false; sendBtn.disabled = false; composeBtn.disabled = false;
    input.value = '';
    messages.length = 0;
    current = null;
    if (thread) thread.innerHTML = '';
    if (out) out.innerHTML = '';
    composeBtn.hidden = true;
    if (retryBtn) retryBtn.hidden = true;
    clearBtn.hidden = true;
    say(statusEl, L('tk_cleared', 'Cleared. Start again in your own words.'), 'ok');
    try { localStorage.removeItem(STORE); } catch (e) {}
    input.focus();
  });
  sendBtn.addEventListener('click', send);
  input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); send(); } });
  composeBtn.addEventListener('click', compose);

  /* Voice in: the browser's own recogniser, no service and no key. Where the
     browser has none the button stays hidden rather than failing when pressed. */
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (SR) {
    micBtn.hidden = false;
    micBtn.addEventListener('click', function () {
      var rec = new SR();
      rec.lang = document.documentElement.lang || 'en';
      rec.interimResults = false;
      micBtn.disabled = true;
      say(statusEl, L('tk_listening', 'Listening...'), '');
      rec.onresult = function (ev) {
        var text = '';
        for (var i = 0; i < ev.results.length; i += 1) text += ev.results[i][0].transcript;
        input.value = (input.value ? input.value + ' ' : '') + text.trim();
      };
      rec.onerror = function () { say(statusEl, L('tk_mic_err', 'The microphone did not answer. Type instead.'), 'warn'); };
      rec.onend = function () { micBtn.disabled = false; say(statusEl, '', ''); input.focus(); };
      try { rec.start(); } catch (e) { micBtn.disabled = false; }
    });
  }
})();
