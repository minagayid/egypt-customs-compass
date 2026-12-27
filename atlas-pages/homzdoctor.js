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

  /* Every refusal a person can read, in the eight languages this site is read in.
     The server answers with a code and an English sentence. The sentence is for the logs and the
     operator; the page shows the row for the reader's language. A visitor who writes in German and
     gets "Set how bad it is on the 0 to 10 scale." in English is the defect this table closes: the
     code is the contract, the English sentence is never the answer.
     A code with no row falls back to a generic sentence in the reader's language, not to English. */
  const REFUSALS = {
    severity_required: {
      en: 'Set how bad it is on the 0 to 10 scale, or choose a whole number from 0 to 10.',
      ar: 'حدد الشدة على مقياس من 0 لـ10، أو اختار رقم صحيح من 0 لـ10.',
      de: 'Stellen Sie den Schweregrad auf der Skala von 0 bis 10 ein, als ganze Zahl.',
      es: 'Indique la gravedad en la escala de 0 a 10, con un número entero.',
      fr: 'Indiquez la gravité sur l’échelle de 0 à 10, en nombre entier.',
      ru: 'Укажите тяжесть по шкале от 0 до 10 целым числом.',
      hi: 'गंभीरता 0 से 10 के पैमाने पर पूर्ण संख्या में बताएँ।',
      'zh-hans': '请在 0 到 10 的范围内填写整数严重程度。',
    },
    main_required: {
      en: 'Write what the problem is first.',
      ar: 'اكتب المشكلة الأول.',
      de: 'Schreiben Sie zuerst, worum es geht.',
      es: 'Escriba primero cuál es el problema.',
      fr: 'Écrivez d’abord de quoi il s’agit.',
      ru: 'Сначала напишите, в чём проблема.',
      hi: 'पहले लिखें कि समस्या क्या है।',
      'zh-hans': '请先写下是什么问题。',
    },
    age_required: {
      en: 'Choose an age band.',
      ar: 'اختار الفئة العمرية.',
      de: 'Wählen Sie eine Altersgruppe.',
      es: 'Elija un grupo de edad.',
      fr: 'Choisissez une tranche d’âge.',
      ru: 'Выберите возрастную группу.',
      hi: 'आयु वर्ग चुनें।',
      'zh-hans': '请选择年龄段。',
    },
    duration_required: {
      en: 'Choose how long this has been going on.',
      ar: 'اختار المدة اللي المشكلة مستمرة فيها.',
      de: 'Wählen Sie, wie lange das schon besteht.',
      es: 'Elija cuánto tiempo lleva así.',
      fr: 'Choisissez depuis combien de temps cela dure.',
      ru: 'Выберите, как долго это продолжается.',
      hi: 'चुनें कि यह कितने समय से है।',
      'zh-hans': '请选择持续了多久。',
    },
    body_not_json: {
      en: 'The request could not be read. Try again.',
      ar: 'الطلب مش مقروء. جرّب تاني.',
      de: 'Die Anfrage war nicht lesbar. Versuchen Sie es erneut.',
      es: 'No se pudo leer la solicitud. Inténtelo de nuevo.',
      fr: 'La demande n’a pas pu être lue. Réessayez.',
      ru: 'Запрос не удалось прочитать. Попробуйте снова.',
      hi: 'अनुरोध पढ़ा नहीं जा सका। फिर से कोशिश करें।',
      'zh-hans': '无法读取请求，请重试。',
    },
    lab_row: {
      en: 'One lab value could not be read. Check the number and the unit.',
      ar: 'قيمة معملية مش مقروءة. راجع الرقم والوحدة.',
      de: 'Ein Laborwert war nicht lesbar. Prüfen Sie Zahl und Einheit.',
      es: 'No se pudo leer un valor de laboratorio. Revise el número y la unidad.',
      fr: 'Une valeur de laboratoire n’a pas pu être lue. Vérifiez le nombre et l’unité.',
      ru: 'Одно лабораторное значение не удалось прочитать. Проверьте число и единицу.',
      hi: 'एक प्रयोगशाला मान पढ़ा नहीं जा सका। संख्या और इकाई जाँचें।',
      'zh-hans': '有一项化验值无法读取，请检查数值和单位。',
    },
    photos_limit: {
      en: 'Two photographs is the limit for one case.',
      ar: 'الحد صورتين للحالة الواحدة.',
      de: 'Zwei Fotos sind das Limit für einen Fall.',
      es: 'Dos fotografías es el límite por caso.',
      fr: 'Deux photos au maximum par dossier.',
      ru: 'Не больше двух фотографий на один случай.',
      hi: 'एक केस के लिए अधिकतम दो तस्वीरें।',
      'zh-hans': '每个病例最多两张照片。',
    },
    photo_unreadable: {
      en: 'One photograph could not be read. Try another one.',
      ar: 'صورة من الصور مش مقروءة. جرّب صورة تانية.',
      de: 'Ein Foto war nicht lesbar. Versuchen Sie ein anderes.',
      es: 'No se pudo leer una fotografía. Pruebe con otra.',
      fr: 'Une photo n’a pas pu être lue. Essayez-en une autre.',
      ru: 'Одну фотографию не удалось прочитать. Попробуйте другую.',
      hi: 'एक तस्वीर पढ़ी नहीं जा सकी। दूसरी आज़माएँ।',
      'zh-hans': '有一张照片无法读取，请换一张。',
    },
  };
  const GENERIC_REFUSAL = {
    en: 'That did not go through. Check the form and try again.',
    ar: 'الحالة ما اشتغلتش. راجع البيانات وجرّب تاني.',
    de: 'Das hat nicht geklappt. Prüfen Sie das Formular und versuchen Sie es erneut.',
    es: 'No se pudo enviar. Revise el formulario e inténtelo de nuevo.',
    fr: 'Cela n’a pas abouti. Vérifiez le formulaire et réessayez.',
    ru: 'Не получилось. Проверьте форму и попробуйте снова.',
    hi: 'यह पूरा नहीं हुआ। फ़ॉर्म जाँचें और फिर कोशिश करें।',
    'zh-hans': '未能提交。请检查表单后重试。',
  };
  /* The sentence for a refusal code, in the reader's language. Never the server's English. */
  function refusalText(code) {
    const row = REFUSALS[code];
    const table = row || GENERIC_REFUSAL;
    return table[lang] || table.en;
  }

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
     "no pattern matched", which reads as reassurance the page cannot give.

     The page's own language decides, and nothing else does. On a page in a language the screen
     cannot read the answer is no, whatever the words look like: "pain" is bread in French, so a
     list of English words is not a language detector and cannot be trusted to tell a French
     sentence from an English one. The word list stands in only on an English page, where English
     is the language being read and the question is whether these words are words at all. */
  const ENGLISH_WORDS = /(^|\s)(the|my|and|for|with|pain|hurts|hurting|days|day|is|it|has|have|after|when|since|left|right|chest|fever|swollen|swelling|bleeding|vomit|dizzy|cough|rash|tired|breath)(\s|$)/i;
  const screened = function (langCode, text) {
    if (langCode !== 'en' && langCode !== 'ar') return false;
    if (langCode === 'ar') return true;
    return /[\u0600-\u06FF]/.test(text) || ENGLISH_WORDS.test(text);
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

  /* The notice that says nothing was kept is this page's own sentence, in this page's own
     language. It used to be whatever the server sent, and on the Arabic page it arrived in
     English: the one paragraph a visitor has to be able to read, in the wrong language, on the
     page whose whole point is that nothing was stored. The Arabic says every clause the English
     does - nothing stored, no case id, cannot be opened again, cannot be reviewed, cannot be
     deleted, because there is nothing to delete - rather than a shorter version of it. */
  const DEMO_NOTICE = {
    en: 'Demonstration: this case was prepared and shown, and nothing was stored. No case id exists, so it cannot be opened again, reviewed by a clinician, or deleted, because there is nothing to delete.',
    ar: 'ده عرض تجريبي: الحالة اتجهزت واتعرضت، ومفيش حاجة اتخزنت. مفيش رقم حالة، يعني مش ممكن تتفتح تاني، ولا دكتور يراجعها، ولا تتشال، لأن مفيش حاجة أصلًا تتشال.',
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
  /* The section the owner asked for on 26 December: symptoms in, the tests and imaging this case
     needs out - and never a condition name, at any point, in either language. The card that used to
     sit here named conditions from one sentence; it is gone, and the module that replaces it has no
     word for a diagnosis, so a public page cannot print what it cannot produce. The warning table
     still runs first: if it fires, this card says so and nothing else. */
  /* Gated on 26 December on Dot's direction: this page carries educational information only, and
     ordering a test from symptom text is patient-level logic until a qualified clinician has reviewed the rule table.
     Nothing is deleted - the module, the rules and their citations stay
     exactly where they are - so this comes back by flipping one flag when the clinical review
     opens, rather than by rewriting it.

     The gate covers the plan and only the plan. An emergency warning is not patient-level advice
     and it is the one thing this page must never withhold, so the warning table still runs first
     and its card still renders while the gate is shut. Putting the check at the top of this
     function took the warning with it, which is worse than the advice it removed. */
  var PLAN_GATED = true;

  function drawCards() {
    var text = (box.value || '').trim();
    /* The generation is taken before anything can return. A read that started here and lands after
       the field was cleared must not paint: incrementing after the empty-input return left an
       in-flight plan free to draw its card over a field the person had already emptied. */
    var seq = ++cardsSeq;
    if (text.length < 3) { clearCards(); return; }
    var ready = cardsModule ? Promise.resolve(cardsModule)
      : import('/homzdoctor/topic-cards.mjs').then(function (mod) { cardsModule = mod; return mod; });
    ready.then(function (mod) {
      var emergency = false;
      try {
        if (mod.screenForEmergency) emergency = mod.screenForEmergency(text);
      } catch (error) { emergency = false; }
      if (seq !== cardsSeq || (box.value || '').trim() !== text) return;
      /* Gated and not an emergency: nothing is drawn, and nothing is created to hold it, so the
         page has no heading and no empty box either. */
      if (PLAN_GATED && !emergency) { clearCards(); return; }
      return import('/homzdoctor/test-plan.mjs').then(function (plan) {
        if (seq !== cardsSeq || (box.value || '').trim() !== text) return;
        var html = plan.planHtml(plan.planFor({ story: text, emergency: emergency }), ar ? 'ar' : 'en');
        if (!html) { clearCards(); return; }
        var target = ensureTopicsBox();
        target.innerHTML = html;
        target.hidden = false;
      });
    }).catch(function () { /* a card is an addition: it never breaks the field */ });
  }
  /* Nothing to hide: the box is taken out of the page, so a gated page leaves no empty element
     where the section used to be, and a later render puts a fresh one back. */
  function clearCards() {
    if (!topicsBox) return;
    if (topicsBox.parentNode) topicsBox.parentNode.removeChild(topicsBox);
    topicsBox = null;
  }
  box.addEventListener('input', function () {
    /* The generation moves with the edit, not with the debounce. Between a keystroke and the
       timer there is a window in which an import started for the previous text can still
       resolve, and a card drawn from it would describe a sentence the person has already
       changed: the text comparison alone cannot tell one input generation from another when
       the text comes back to what it was. So the counter is bumped here, synchronously, and
       the previous result comes off the screen at the same moment - a warning for a case that
       is no longer there must not sit there for 450 ms. drawCards bumps it again, so the read
       it starts is newer than anything already in flight. */
    cardsSeq += 1;
    clearCards();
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
      if (!response.ok) throw new Error(refusalText(data.error) || (ar ? 'الحالة ما اشتغلتش.' : 'The case did not go through.'));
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
      /* A case the server did not store is the demonstration this page is: say so in the page's
         language rather than printing the server's sentence as it arrived. A case that was
         stored keeps whatever the server says about it. */
      const stored = Boolean(data.id && data.token);
      say(stored
        ? (data.notice || (ar ? 'الحالة جاهزة تحت.' : 'The case is below.'))
        : DEMO_NOTICE[ar ? 'ar' : 'en']);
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
