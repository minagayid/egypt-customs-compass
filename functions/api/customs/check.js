// POST /api/customs/check - the inspector's question, not the importer's.
//
//   { "input": "<code | description>", "kind": "code|text",
//     "jurisdiction": "EG",
//     "value": { "invoice": 0, "freight": 0, "insurance": 0, "currency": "EGP" },
//     "declared": { "duty": 0 } }
//
// The importer's route prices a shipment. This one takes a declaration that already exists - the
// line, the value and the duty that was charged - and answers whether the published schedule gives
// that number. The verdict carries the tolerance it used, the published duty it compared against,
// and the components it added up, so the answer can be argued with.
//
// Nothing is stored and nothing is sent anywhere except the tariff store the site already
// publishes. The body is checked before the engine is touched, so a malformed check is refused
// without reading a chapter.
import { engine, json } from './estimate.js';
import { handleEstimate, methodRefusal } from '../../../lib/customs/handler.mjs';
import { createFxResolver } from '../../../lib/customs/fx.mjs';
import { checkDeclaration } from '../../../lib/customs/check.mjs';

const resolveFx = createFxResolver();

// Match the worksheet's explicit decimal reading and half-up cents policy.
// The comparison requires a stated amount: blank is not an asserted zero.
// Apply the estimate handler's existing monetary ceiling, not a new tariff rule.
export function parseDeclaredDuty(raw) {
  if (typeof raw !== 'number' && typeof raw !== 'string') return null;
  if (typeof raw === 'number' && !Number.isFinite(raw)) return null;
  let text = String(raw).trim();
  if (!text) return null;
  text = text.replace(/[\u0660-\u0669]/g, d => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, d => String(d.charCodeAt(0) - 0x06F0))
    .replace(/\u066B/g, '.').replace(/\u066C/g, ',');
  if (text.includes(',')) {
    if (!/^[0-9]{1,3}(,[0-9]{3})+(\.[0-9]+)?$/.test(text)) return null;
    text = text.replace(/,/g, '');
  } else if (/[ \u00A0\u202F]/.test(text)) {
    if (!/^[0-9]{1,3}([ \u00A0\u202F][0-9]{3})+(\.[0-9]+)?$/.test(text)) return null;
    text = text.replace(/[ \u00A0\u202F]/g, '');
  }
  if (!/^[0-9]+(\.[0-9]+)?$/.test(text)) return null;
  const [wholeText, fraction = ''] = text.split('.');
  const whole = Number(wholeText), maximum = 1000000000;
  if (!Number.isFinite(whole) || whole > maximum ||
      (whole === maximum && /[1-9]/.test(fraction))) return null;
  let cents = whole * 100 + Number((fraction + '00').slice(0, 2));
  if (fraction.length > 2 && fraction.charAt(2) >= '5') cents += 1;
  return cents / 100;
}

export async function onRequestPost({ request, env }) {
  const type = request.headers.get('content-type') || '';
  if (!/application\/json/i.test(type)) {
    return json({ ok: false, error: { code: 'bad_content_type', message: 'send application/json' } }, 415);
  }
  const raw = await request.text();
  if (raw.length > 1024 * 1024) return json({ ok: false, error: { code: 'too_large', message: 'the request is too large' } }, 413);
  let body;
  try { body = JSON.parse(raw); } catch { return json({ ok: false, error: { code: 'bad_json', message: 'the body is not JSON' } }, 400); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return json({ ok: false, error: { code: 'bad_json', message: 'the body is not a JSON object' } }, 400);
  }
  /* The declared duty is the whole point of the route: without it there is nothing to check, and
   * answering with a price instead would be the importer's route wearing an inspector's label. */
  const declaredDuty = parseDeclaredDuty(body.declared?.duty);
  if (declaredDuty == null || declaredDuty < 0) {
    return json({
      ok: false,
      error: {
        code: 'declared_duty_required',
        message: 'Give the duty that was declared, as a plain amount in digits, not negative.',
        field: 'declared.duty',
      },
    }, 400);
  }
  if (!body.input || typeof body.input !== 'string') {
    return json({ ok: false, error: { code: 'input_required', message: 'Give the declared line code or the product as declared.' } }, 400);
  }

  try {
    const origin = new URL(request.url).origin;
    const { classifiers, getChapterFor, trained } = await engine(origin);
    const jurisdiction = String(body.jurisdiction || 'EG').toUpperCase();
    const classifier = classifiers[jurisdiction] || classifiers.EG;
    const answer = await handleEstimate(
      { input: body.input, kind: body.kind || 'text', jurisdiction, value: body.value || {} },
      {
        classifier, getChapterFor, env, trained, baseUrl: origin,
        resolveFx: (base, quote) => resolveFx(base, quote, origin),
      },
    );
    if (!answer || answer.ok !== true) {
      return json({
        ok: false,
        verdict: 'cannot_check',
        error: answer?.error || { code: 'engine_refused', message: 'the engine did not answer' },
        message: 'The declared line could not be read from the published schedule, so nothing was compared.',
      }, 422);
    }
    if (answer.needs_choice) {
      return json({
        ok: false,
        verdict: 'cannot_check',
        error: { code: 'needs_choice', message: answer.message },
        candidates: answer.candidates || [],
        message: 'The declaration names a line that several published lines fit. Pick the one that is the goods, then check again.',
      }, 422);
    }
    const check = checkDeclaration(answer, declaredDuty);
    return json({
      ok: check.verdict !== 'cannot_check',
      verdict: check.verdict,
      line: answer.line ? { code: answer.line.code, description_ar: answer.line.description_ar, citation: answer.line.citation, effective_from: answer.line.effective_from } : null,
      check,
      as_of: answer.as_of || null,
      note: 'A check of the published rate against a declared amount. It is not an assessment and it does not decide the declaration.',
    }, check.verdict === 'cannot_check' ? 422 : 200);
  } catch (e) {
    return json({ ok: false, verdict: 'cannot_check', error: { code: 'engine_failed', message: 'the engine could not answer' } }, 500);
  }
}

/* The example in the refusal is this route's own body, so a person who got the method wrong is told
 * what this route takes rather than what its neighbour takes. */
const EXAMPLE = '{ "input": "8504.40", "value": {...}, "declared": { "duty": 0 } }';

export const onRequestGet = () => methodRefusal(EXAMPLE);
