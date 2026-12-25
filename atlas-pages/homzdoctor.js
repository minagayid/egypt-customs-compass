// The landing page takes the sentence and returns the case, here, on this page.
// It is the same pipeline the case page uses: the same request, the same renderer,
// the same handover sheet at the end. Handing the sentence to another page and
// calling that a demo is what made this page a picture of a pipeline.
//
// Nothing here writes a medicine or a dose: the case ends in a sheet a clinician
// fills in and signs, and this page only renders what the case service returned.
(function () {
  const box = document.getElementById('hd-one');
  const go = document.getElementById('hd-one-go');
  const out = document.getElementById('hd-one-out');
  const status = document.getElementById('hd-one-status');
  const note = document.getElementById('hd-one-note');
  const age = document.getElementById('hd-one-age');
  const dur = document.getElementById('hd-one-dur');
  const sev = document.getElementById('hd-one-sev');
  const sevValue = document.getElementById('hd-one-sev-val');
  if (!box || !go || !out || !status) return;

  const lang = (document.documentElement.lang || 'en').toLowerCase();
  const ar = lang.startsWith('ar');
  if (status.parentNode && typeof document.createElement === 'function') {
    const labLink = document.createElement('a');
    const loc = ['ar','es','de','fr','ru','hi','zh-hans'].includes(lang) ? '/' + lang : '';
    labLink.href = loc + '/homzdoctor/model-lab/';
    labLink.textContent = ({en:'AI lab: fixed fictional cases only',ar:'مختبر AI: حالات وهمية ثابتة فقط',es:'Laboratorio IA: casos ficticios',de:'KI-Labor: fiktive Fälle',fr:'Laboratoire IA : cas fictifs',ru:'Лаборатория ИИ: вымышленные случаи',hi:'AI प्रयोगशाला: काल्पनिक मामले','zh-hans':'AI 实验室：仅虚构病例'})[lang] || 'AI lab: fictional cases';
    labLink.className = 'textlink';
    const line = document.createElement('p'); line.className = 'sub'; line.append(labLink);
    status.parentNode.insertBefore(line,status);
  }

  // The case service writes in English and Arabic. A reader of the other six
  // languages gets the case, and one line saying which language it is in: a page
  // that silently answers in a language you did not ask for reads as a bug.
  const IN_ENGLISH = {
    es: 'El caso se escribe en inglés; el servicio de casos habla inglés y árabe.',
    de: 'Der Fall wird auf Englisch ausgegeben; der Fallservice spricht Englisch und Arabisch.',
    fr: 'Le cas est rédigé en anglais ; le service de dossiers parle anglais et arabe.',
    ru: 'Случай выводится на английском; сервис случаев работает на английском и арабском.',
    hi: 'केस अंग्रेज़ी में लिखा जाता है; केस सेवा अंग्रेज़ी और अरबी में है।',
    'zh-hans': '病例以英文呈现；病例服务使用英文和阿拉伯文。',
  };
  const inEnglish = IN_ENGLISH[lang] || '';
  /* ------------------------------------------------------- the emergency help line */
  // A case the fixed screen flags as an emergency has to tell the person to get help, in
  // the language this page is in. It prints no phone number: the page does not know the
  // country, and a wrong number is worse than none. So it says "your local number" and
  // covers the reader who does not know it by telling them to ask someone nearby.
  const EMERGENCY_HELP = {
    en: { head: 'Get emergency help now',
          body: 'Call your local emergency number, or go to the nearest emergency department. If you do not know the number, ask someone nearby to call it for you. Do not wait for a reply on this page.' },
    ar: { head: 'اطلب مساعدة طوارئ دلوقتي',
          body: 'اتصل برقم الطوارئ في بلدك، أو روح أقرب قسم طوارئ. لو مش عارف الرقم، اطلب من حد جنبك يتصل بيه. ما تستناش رد على الصفحة دي.' },
    fr: { head: "Demandez de l'aide d'urgence maintenant",
          body: "Appelez le numéro d'urgence de votre pays, ou rendez-vous aux urgences les plus proches. Si vous ne connaissez pas le numéro, demandez à quelqu'un près de vous de l'appeler. N'attendez pas de réponse sur cette page." },
    es: { head: 'Busque ayuda de urgencia ahora',
          body: 'Llame al número de emergencias de su país o vaya a la sala de urgencias más cercana. Si no conoce el número, pida a alguien cerca de usted que llame. No espere una respuesta en esta página.' },
    de: { head: 'Holen Sie jetzt Notfallhilfe',
          body: 'Rufen Sie die Notrufnummer Ihres Landes an oder gehen Sie in die nächste Notaufnahme. Wenn Sie die Nummer nicht kennen, bitten Sie jemanden in Ihrer Nähe, sie anzurufen. Warten Sie nicht auf eine Antwort auf dieser Seite.' },
    ru: { head: 'Вызовите скорую помощь сейчас',
          body: 'Позвоните по номеру экстренных служб вашей страны или обратитесь в ближайшее отделение неотложной помощи. Если вы не знаете номер, попросите кого-нибудь рядом позвонить. Не ждите ответа на этой странице.' },
    hi: { head: 'अभी आपातकालीन मदद लें',
          body: 'अपने देश का आपातकालीन नंबर मिलाएँ, या नज़दीकी आपातकालीन विभाग जाएँ। अगर नंबर नहीं पता, तो पास किसी से वह नंबर मिलाने को कहें। इस पेज पर जवाब का इंतज़ार न करें।' },
    'zh-hans': { head: '请立即寻求急救',
          body: '拨打您所在地区的急救电话，或前往最近的急诊科。如果您不知道号码，请身边的人帮忙拨打。不要等待本页面的回复。' },
  };
  /* The standing safety line. It shows for every reader in every language, whether or not a
     flag was raised, because a line that only appears when the page is confident disappears
     exactly when the page is wrong. It carries no phone number for the same reason as the
     emergency line: the page does not know the country. */
  const STANDING_HELP = {
    en: 'If anything here worries you, get help now: call your local emergency number, or go to the nearest emergency department.',
    ar: 'لو في حاجة هنا مقلقاك، اطلب مساعدة دلوقتي: اتصل برقم الطوارئ في بلدك، أو روح أقرب قسم طوارئ.',
    fr: "Si quelque chose ici vous inquiète, faites-vous aider maintenant : appelez le numéro d'urgence de votre pays, ou rendez-vous aux urgences les plus proches.",
    es: 'Si algo de esto le preocupa, busque ayuda ahora: llame al número de emergencias de su país o vaya a la sala de urgencias más cercana.',
    de: 'Wenn Ihnen hier etwas Sorgen macht, holen Sie sich jetzt Hilfe: Rufen Sie die Notrufnummer Ihres Landes an oder gehen Sie in die nächste Notaufnahme.',
    ru: 'Если что-то здесь вас беспокоит, получите помощь сейчас: позвоните по номеру экстренных служб вашей страны или обратитесь в ближайшее отделение неотложной помощи.',
    hi: 'अगर यहाँ कुछ भी आपको चिंता में डालता है, तो अभी मदद लें: अपने देश का आपातकालीन नंबर मिलाएँ, या नज़दीकी आपातकालीन विभाग जाएँ।',
    'zh-hans': '如果这里有任何让您担心的情况，请立即求助：拨打您所在地区的急救电话，或前往最近的急诊科。',
  };
  const standingHelp = function (langCode) {
    return '<p class="hd-standing-help" data-standing-help="1">'
      + (STANDING_HELP[langCode] || STANDING_HELP.en) + '</p>';
  };

  /* Whether the fixed warning screen could read these words. It reads English and Arabic only,
     so a sentence in another language was not checked - and the page must say that rather than
     "no pattern matched", which reads as reassurance the page cannot give. */
  const ENGLISH_WORDS = /(^|\s)(the|my|and|for|with|pain|hurts|hurting|days|day|is|it|has|have|after|when|since|left|right|chest|fever|swollen|swelling|bleeding|vomit|dizzy|cough|rash|tired|breath)(\s|$)/i;
  const screened = function (langCode, text) {
    if (/[\u0600-\u06FF]/.test(text)) return true;
    if (langCode === 'en' || langCode === 'ar') return true;
    return ENGLISH_WORDS.test(text);
  };
  const emergencyHelp = function (langCode, record) {
    const level = (record && ((record.triage && record.triage.level)
      || (record.disposition && record.disposition.level))) || '';
    if (level !== 'emergency') return '';
    const help = EMERGENCY_HELP[langCode] || EMERGENCY_HELP.en;
    return '<div class="hd-emergency" data-level="emergency" data-emergency-help="1">'
      + '<p class="hd-emergency-head">' + help.head + '</p><p>' + help.body + '</p></div>';
  };
  /* end emergency help */

  const say = function (text, bad) {
    status.textContent = text || '';
    status.dataset.bad = bad ? '1' : '';
  };

  /* ---------------------------------------------------------- the reference cards */
  // The same two cards the case page shows, on the page a person actually lands on. They live in
  // homzdoctor/topic-cards.mjs because this page and the case page both show them, and a feature
  // that exists on one page and cannot be reached from the other is the same failure as a rule
  // that matches a phrasing nobody types.
  //
  // The modules are loaded on demand rather than up front: this page is one field, and a person
  // who never types should not pay for 500 KB of dictionary. A dynamic import works from a
  // classic script, which is what this page loads.
  var cardsModule = null;
  var cardsTimer = 0;
  var cardsSeq = 0;
  var topicsBox = null;
  function ensureTopicsBox() {
    if (topicsBox) return topicsBox;
    topicsBox = document.createElement('div');
    topicsBox.id = 'hd-one-topics';
    topicsBox.className = 'hd-read hd-ref';
    topicsBox.hidden = true;
    var anchor = box.closest('.field') || box.parentNode;
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(topicsBox, anchor.nextSibling);
    return topicsBox;
  }
  function drawCards() {
    var text = (box.value || '').trim();
    var target = ensureTopicsBox();
    if (text.length < 3) { target.hidden = true; target.innerHTML = ''; return; }
    var seq = ++cardsSeq;
    var ready = cardsModule ? Promise.resolve(cardsModule)
      : import('/homzdoctor/topic-cards.mjs').then(function (mod) { cardsModule = mod; return mod; });
    ready.then(function (mod) {
      // The warning layer is the fixed table, and it runs here so an emergency strips the card
      // to a label and a link exactly as it does on the case page.
      var emergency = false;
      try {
        if (mod.screenForEmergency) emergency = mod.screenForEmergency(text);
      } catch (error) { emergency = false; }
      return mod.topicsHtml(text, { lang: ar ? 'ar' : 'en', emergency: emergency }).then(function (result) {
        if (seq !== cardsSeq) return;
        target.innerHTML = result.html || '';
        target.hidden = !result.html;
      });
    }).catch(function () { /* a card is an addition: it never breaks the field */ });
  }
  box.addEventListener('input', function () {
    clearTimeout(cardsTimer);
    cardsTimer = setTimeout(drawCards, 450);
  });

  // A slider that nobody touched must not answer "0": a severity the person did not
  // choose is a number the case would carry. It stays unstated until it is moved.
  if (sev && sevValue) {
    sevValue.textContent = '–';
    sev.addEventListener('input', function () {
      sev.dataset.touched = '1';
      sevValue.textContent = sev.value;
    });
  }

  // One press, one answer. The request has a floor under it: a button that waits
  // forever with no answer is worse than a button that says it failed.
  const prepare = async function () {
    const story = box.value.trim();
    if (!story) {
      say(ar ? 'اكتب جملة واحدة الأول.' : 'Write one sentence first.', true);
      box.focus();
      return;
    }
    go.disabled = true;
    const was = go.textContent;
    go.textContent = ar ? 'بيجهّز…' : 'Preparing…';
    say(ar ? 'بيبعت الجملة وبيقراها…' : 'Sending the sentence and reading it…');
    const controller = new AbortController();
    const timer = setTimeout(function () { controller.abort(); }, 20000);
    try {
      const response = await fetch('/api/homz/cases', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          intake: {
            story: story,
            age: age && age.value ? age.value : '',
            duration: dur && dur.value ? dur.value : '',
            severity: sev && sev.dataset.touched ? Number(sev.value) : null,
          },
          medicines: 'defer',
        }),
        signal: controller.signal,
      });
      const data = await response.json().catch(function () { return {}; });
      if (!response.ok) throw new Error(data.message || (ar ? 'الحالة ما اشتغلتش.' : 'The case did not go through.'));
      const { renderCase, screenedFromTriage } = await import('/homzdoctor/render.js');
      // A demonstration case has no id and no token, so the clinical check cannot run
      // on it; the card says that instead of offering a button that cannot.
      const line = inEnglish ? '<p class="sub" data-homz-language-note>' + inEnglish + '</p>' : '';
      /* The server's answer decides; the guess below only stands in when the response does not
         carry the flag at all (an older deployment, or a path that never screened). */
      const answered = Boolean(data.case && data.case.triage && typeof data.case.triage.screened === 'boolean');
      const couldScreen = answered ? screenedFromTriage(data.case.triage) : screened(lang, story);
      out.innerHTML = emergencyHelp(lang, data.case) + standingHelp(lang) + line
        + renderCase(data.case, {
          patient: true,
          canAssess: Boolean(data.id && data.token),
          aiConfigured: false,
          screened: couldScreen,
        });
      out.hidden = false;
      if (note) note.hidden = true;
      say(data.notice || (ar ? 'الحالة جاهزة تحت.' : 'The case is below.'));
      out.scrollIntoView({ block: 'start', behavior: 'smooth' });

    } catch (error) {
      const aborted = error && error.name === 'AbortError';
      say(aborted
        ? (ar ? 'السيرفر ما ردّش في الوقت. جرّب تاني.' : 'The server did not answer in time. Try again.')
        : (error && error.message) || (ar ? 'حصلت مشكلة.' : 'Something went wrong.'), true);
    } finally {
      clearTimeout(timer);
      go.disabled = false;
      go.textContent = was;
    }
  };

  go.addEventListener('click', prepare);
  box.addEventListener('keydown', function (event) {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) prepare();
  });
})();
