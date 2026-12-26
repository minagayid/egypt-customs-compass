// The demonstration notice has to be in the language of the page.
//
// On the Arabic app the sentence that tells a visitor their words were not kept came back in
// English: "Demonstration: this case was prepared and shown, and nothing was stored. No case id
// exists, so it cannot be opened again, reviewed by a clinician, or deleted, because there is
// nothing to delete." A visitor who reads Arabic has then not been told the one thing that matters
// most about a demonstration - that nothing was kept.
//
// The server does translate it (cases.js DEMO_NOTICE.ar), and this page has its own Arabic line for
// the same fact, so the fix is at the point of display: on an Arabic page, a notice with no Arabic
// letters in it is replaced by the page's own Arabic sentence rather than printed as it arrived.
// That covers this string and any future one that arrives untranslated, which a per-string
// translation would not.

const HAS_ARABIC = /[\u0600-\u06FF]/;

/** The notice to show, in the language of the page. */
export function noticeFor(text, lang, translate) {
  const t = typeof translate === 'function' ? translate : (key) => key;
  if (lang !== 'ar') return text || t('demoNotice');
  if (text && HAS_ARABIC.test(text)) return text;
  return t('statusNote.demo');
}
