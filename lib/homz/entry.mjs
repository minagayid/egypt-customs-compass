// One door, and the page behind it chosen by who is walking through.
//
// Mina's rule for this pilot: every kind of person has their own page. A patient opens the case
// page, a member of the public included; the clinic's account opens the clinic page; the reviewing
// doctor opens the queue. Before this, the landing offered two doors and no way to know which one
// was yours, so a reviewer read the patient's page and a member signed in at the doctor's page and
// was sent back to the sign-in form with nothing said.
//
// The choice made here is a recommendation, never a permission. The clinic page runs its own gate
// and refuses a member this route would never have sent there, so a mistake in this file cannot
// open a clinical surface. It can only send somebody to the wrong door, which is why every branch
// that is not a reviewer lands on the public case page.
const LANGS = new Set(['ar', 'es', 'de', 'fr', 'ru', 'hi', 'zh-hans']);

/** Where a person is sent, from what the session says about them. */
export function entryFor({ signedIn = false, role = null, lang = 'en' } = {}) {
  // The language prefix comes from a closed list. A page that took the prefix from the query
  // string could be pointed at another site by a link somebody else wrote.
  const prefix = LANGS.has(String(lang)) ? '/' + lang : '';
  const reviewer = Boolean(signedIn) && role === 'reviewer';
  return {
    href: prefix + (reviewer ? '/homzdoctor/clinic/' : '/homzdoctor/app/'),
    door: reviewer ? 'clinic' : 'case',
    signedIn: Boolean(signedIn),
    role: signedIn ? (role || 'member') : null,
  };
}
