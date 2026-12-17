// The red-flag check, as its own endpoint.
//
// The page calls this while the person is still typing, so the warning line can
// appear above the sentence rather than after a submission. It stores nothing:
// the same function runs again when the case is saved, and that run is the one
// that is recorded. Screening free text is cheap and must never be the reason a
// page waits, so it is a fixed table and not a model.
import { caveat, emergencyLine, screen, triageLine, urgentLine } from './redflags.mjs';
import { readStory } from './story-parse.mjs';
import { fail, guard, json, readJson, sameOrigin } from './_lib.mjs';

const LIMIT = 2400;

export async function onRequestPost({ request }) {
  if (!sameOrigin(request)) return fail(403, 'bad_origin', 'Cross-origin requests are not accepted.');
  try {
    const body = await readJson(request, 20000);
    // The only safe answer to "I did not understand the request" on this route
    // is an error. A probe that posted the field as "story" came back routine
    // with zero matches, which is indistinguishable from a clean bill of health:
    // a wrong field name must never read as "nothing wrong here".
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return fail(400, 'text_required', 'This route reads one field, "text". Nothing was screened.');
    }
    if (!Object.prototype.hasOwnProperty.call(body, 'text')) {
      return fail(400, 'text_required', 'This route reads one field, "text", and the request did not carry it. Nothing was screened.');
    }
    if (typeof body.text !== 'string') {
      return fail(400, 'text_not_a_string', 'The "text" field has to be a string. Nothing was screened.');
    }
    if (!body.text.trim()) {
      return fail(400, 'text_empty', 'The "text" field is empty, so there was nothing to screen. Send the words the person wrote.');
    }
    const text = body.text.slice(0, LIMIT);
    const lang = body && body.lang === 'ar' ? 'ar' : 'en';
    const age = body && typeof body.age === 'string' ? body.age : '';
    const result = screen(text, { age });
    return json({
      level: result.level,
      matches: result.matches,
      read: readStory(text),
      line: triageLine(result.level, lang),
      caveat: caveat(lang),
      emergency_line: emergencyLine(lang),
      urgent_line: urgentLine(lang),
      checked_at: result.screened_at,
      // Said out loud rather than left for the reader to infer: this answers
      // about words, and an empty match list is not a clean bill of health.
      limits: {
        method: 'fixed-pattern-list',
        languages: ['ar', 'en'],
        catches: result.matches.length,
      },
    });
  } catch (error) {
    return guard(error);
  }
}
