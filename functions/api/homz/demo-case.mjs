// The case a demonstration deployment builds and keeps nowhere.
//
// Two routes need it: the one that answers the form, and the one that lets the model read the case
// without storing it. Building it in one place is what stops the two from drifting — a demo case
// that gains a field in one route and not the other is a page that behaves differently depending
// on which button was pressed.
//
// Nothing in here writes. There is no id and no token, because a token would imply a case that can
// be fetched later, and on this deployment there is nothing to fetch.

export function demoCase({ intake, triage, decided, storyRead, labs, labsInput, completeness, now }) {
  return {
    id: null,
    created_at: now,
    updated_at: now,
    revision: 0,
    status: 'demo',
    intake,
    triage,
    disposition: decided,
    story_read: storyRead,
    labs,
    medicines: { rows: [], interactions: [], steps: [], timed_out: false, pending: false },
    images: [],
    completeness: completeness(intake, labsInput, []),
    provenance: [
      { step: 'intake', source: 'the sentence you wrote', at: now, ok: true, detail: 'validated on the server' },
      /* A case that was not screened says so here too: this list is the activity table a clinician
         reads, and a row claiming "routine · 0 patterns" for an unscreened sentence is the same
         false claim the handover sheet used to make. */
      triage && triage.screened === false
        ? { step: 'red-flags', source: 'fixed warning-pattern list, Arabic and English', at: now, ok: false, detail: 'not screened: the sentence is not in a language the list reads (' + (triage.languages || []).join(', ') + ')' }
        : { step: 'red-flags', source: 'fixed warning-pattern list, Arabic and English', at: now, ok: true, detail: triage.level + ' · ' + triage.matches.length + ' pattern' + (triage.matches.length === 1 ? '' : 's') },
      { step: 'labs', source: 'typical adult reference intervals', at: now, ok: Boolean(labs), detail: labs ? labs.rows.length + ' values interpreted' : 'no values supplied' },
      { step: 'medicines', source: 'not run on a demonstration', at: now, ok: false, detail: 'the medicine lookup is skipped because nothing is stored' },
      { step: 'storage', source: 'this deployment', at: now, ok: false, detail: 'demonstration: nothing was written' },
    ],
    review: null,
    review_history: [],
  };
}
