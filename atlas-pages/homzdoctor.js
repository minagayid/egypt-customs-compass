// The landing page has one field. It does not build anything here: it hands the
// sentence to the case page, which is where the screening and the assessment
// happen. Keeping the work in one place is what stops the landing page and the
// case page from disagreeing about what this product does.
(function () {
  const box = document.getElementById('hd-one');
  const go = document.getElementById('hd-one-go');
  const hint = document.getElementById('hd-one-hint');
  if (!box || !go) return;
  const KEY = 'homzdoctor.story.v1';
  const ar = (document.documentElement.lang || '').startsWith('ar');
  const target = ar ? '/ar/homzdoctor/app/' : '/homzdoctor/app/';
  const submit = function () {
    const text = box.value.trim();
    if (!text) {
      hint.textContent = ar ? 'اكتب جملة واحدة الأول.' : 'Write one sentence first.';
      box.focus();
      return;
    }
    try { localStorage.setItem(KEY, text); } catch (error) {}
    window.location.href = target;
  };
  go.addEventListener('click', submit);
  box.addEventListener('keydown', function (event) {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) submit();
  });
})();
