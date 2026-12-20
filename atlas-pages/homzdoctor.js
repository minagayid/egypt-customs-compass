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
  const say = function (text, bad) {
    status.textContent = text || '';
    status.dataset.bad = bad ? '1' : '';
  };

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
      const { renderCase } = await import('/homzdoctor/render.js');
      // A demonstration case has no id and no token, so the clinical check cannot run
      // on it; the card says that instead of offering a button that cannot.
      const line = inEnglish ? '<p class="sub" data-homz-language-note>' + inEnglish + '</p>' : '';
      out.innerHTML = line + renderCase(data.case, {
        patient: true,
        canAssess: Boolean(data.id && data.token),
        aiConfigured: false,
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
