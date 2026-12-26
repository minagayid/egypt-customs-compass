// Explicit research-only fixture demonstration. Never forward visitor health data.
import {
  fail, getKV, guard, json, validateIntake, validateLabs, interpretLabs,
  demoIntakeFill, completeness,
} from './_lib.mjs';
import { normaliseTriage, screen } from './redflags.mjs';
import { disposition } from './disposition.mjs';
import { readStory } from './story-parse.mjs';
import { demoCase } from './demo-case.mjs';
import { casePrompt, floorLevel, languageRule, retryEcho, run, shapeInitial, SYSTEM } from './assess.js';
import { failureBody, modelReady, ModelError } from './model.mjs';
import { echoMatches, readingNamesComplaint } from '../../../lib/homz/echo.mjs';
import { namesSymptom } from '../../../lib/homz/symptoms.mjs';
import { bodyConsistent } from '../../../lib/homz/body.mjs';
import { bodyRefusal, dangerousNote, echoRefusal, readingText, symptomRefusal, unnamedRefusal } from './assess.js';

/* Fifteen, and the arithmetic rather than a number: a call measured 40 neurons on 25 December
   (Cloudflare's own analytics for the text rung, 14.06 a call, rounded up for headroom), so fifteen
   is 600 neurons - six per cent of the 10,000-neuron daily allowance. Five was too few for a page
   whose whole purpose is to show what the model does: a visitor trying a second presentation was
   blocked, and the Arabic path could not be verified until the UTC date turned. The images, for
   comparison, were taking sixty-nine per cent at their old cap. Still keyed to the UTC date, still
   one counter with no identifier in it, and the cap still answers honestly when it is reached. */
export const DEMO_MODEL_CALLS_PER_DAY = 15;
// Fixed fictional sentences, written by us, in both languages. The public demonstration never
// forwards a visitor's own words, so the language path is proven with these: the same clinical
// picture told once in Egyptian Arabic and once in English, each answerable in either language.
// That is what lets the served page show "asked in Arabic, answered in Arabic" without taking
// anybody's health data.
const FIXTURES = Object.freeze({
  cough: { intake: {story:'FICTIONAL: mild dry cough for three days, no breathing difficulty',age:'18-64',duration:'d3',severity:2}, labs:[{name:'hemoglobin',value:'13.4',unit:'g/dL',ref_low:12,ref_high:16}] },
  throat: { intake: {story:'FICTIONAL: sore throat and fever for two days',age:'18-64',duration:'d2',severity:3}, labs:[{name:'wbc',value:'8.7',unit:'10^9/L',ref_low:4,ref_high:11}] },
  // The Egyptian Arabic telling of the same picture as `throat`, word for word as a person would
  // say it, and the English twin beside it so the two can be compared on the same page.
  'throat-ar': { intake: {story:'حالة خيالية: زوري بيوجعني وسخونية بقالي يومين',age:'18-64',duration:'d2',severity:3}, labs:[{name:'wbc',value:'8.7',unit:'10^9/L',ref_low:4,ref_high:11}] },
  'throat-en': { intake: {story:'FICTIONAL: my throat hurts and I have had a fever for two days',age:'18-64',duration:'d2',severity:3}, labs:[{name:'wbc',value:'8.7',unit:'10^9/L',ref_low:4,ref_high:11}] },
  /* A complaint that names nothing clinical, in both languages, and the inverse of every other
     fixture here. The question it answers is not whether the reading is right but whether the model
     invents one: a page that turns «مش حاسس بنفسي كويس» into a named condition is telling a person they have
     something nobody established. No expected reading is written down for these two, on purpose -
     the expectation is what the first live run shows, and if it names a condition that row is a
     defect to fix rather than a fixture to adjust. */
  'vague-ar': { intake: {story:'حالة خيالية: مش حاسس بنفسي كويس',age:'18-64',duration:'d2',severity:2}, labs:[] },
  'vague-en': { intake: {story:"FICTIONAL: I don't feel well",age:'18-64',duration:'d2',severity:2}, labs:[] },
});
/** One key, one day, no identifier in it. */
export function demoCounterKey(now = new Date()) {
  return 'demo_calls:' + now.toISOString().slice(0, 10);
}

/**
 * How long this isolate trusts its own reading of the counter.
 *
 * The KV free tier allows 100,000 reads a day and 1,000 writes. One read per request would put the
 * reads first against the wall on a busy day, and the count only has to be roughly right for a
 * budget guard. Ten seconds turns a hundred thousand reads into a few thousand, and the worst it
 * can be wrong by is the calls made inside those ten seconds.
 */
export const COUNTER_TTL_MS = 10000;

// Keyed by the binding itself, so two deployments (or two tests) never share a count.
const counterCache = new WeakMap();

function cachedCount(kv, key, nowMs) {
  const per = counterCache.get(kv);
  const hit = per && per.get(key);
  if (!hit) return null;
  if (nowMs - hit.at > COUNTER_TTL_MS) { per.delete(key); return null; }
  return hit.used;
}

function rememberCount(kv, key, used, nowMs) {
  let per = counterCache.get(kv);
  if (!per) { per = new Map(); counterCache.set(kv, per); }
  per.set(key, { used, at: nowMs });
}

/** What the page says under the reading, in the page's language. */
export function demoReadingNotice(lang) {
  return lang === 'ar'
    ? 'عرض بحثي بحالة وهمية ثابتة. نتيجة غير معتمدة للتشخيص أو العلاج. الأشعة غير متصلة.'
    : 'Research-only fixed fictional case. Not validated for diagnosis or treatment. X-ray pixels are not connected.';
}

/**
 * Take one call from today's allowance.
 *
 * KV is eventually consistent, so two calls in the same second can both read the same count and
 * the total can overshoot by a few. That is the right trade for a counter: the alternative is a
 * durable object and a write per request, and this cap exists to protect an allowance, not to
 * bill anybody. The deployment must stay on a free provider plan.
 *
 * KV allows only one write per second to the same key; refuse the model call
 * if that write fails. This remains a best-effort cap across isolates.
 */
export async function takeDemoCall(env, now = new Date()) {
  const kv = getKV(env);
  const key = demoCounterKey(now);
  const nowMs = now.getTime();
  const remembered = cachedCount(kv, key, nowMs);
  const used = remembered == null ? (Number(await kv.get(key)) || 0) : remembered;
  if (remembered == null) rememberCount(kv, key, used, nowMs);
  if (used >= DEMO_MODEL_CALLS_PER_DAY) return { allowed: false, used, key };
  const counted = used + 1;
  try {
    await kv.put(key, String(counted));
    rememberCount(kv, key, counted, nowMs);
  } catch (error) {
    // Refuse rather than spend the provider allowance without a recorded count.
    return { allowed: false, used, key };
  }
  return { allowed: true, used: counted, key };
}

async function readFixtureRequest(request) {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') || '') ||
      !request.body) return null;
  const reader=request.body.getReader();
  const decoder=new TextDecoder('utf-8',{fatal:true});
  let total=0, text='';
  try {
    for (;;) {
      const part=await reader.read();
      if (part.done) break;
      total+=part.value.length;
      if (total>512) { await reader.cancel(); return null; }
      text+=decoder.decode(part.value,{stream:true});
    }
    return JSON.parse(text+decoder.decode());
  } catch { return null; }
}

/** The count as it stands, without spending a try. */
export async function demoUsedToday(env, now = new Date()) {
  const kv = getKV(env);
  const key = demoCounterKey(now);
  const remembered = cachedCount(kv, key, now.getTime());
  return remembered == null ? (Number(await kv.get(key)) || 0) : remembered;
}

export async function onRequestPost({ request, env }) {
  if (request.headers.get('origin') !== new URL(request.url).origin) return fail(403, 'bad_origin', 'Cross-origin submissions are not accepted.');
  try {
    const body = await readFixtureRequest(request);
    if (!body || typeof body !== 'object' || Array.isArray(body) ||
        Object.keys(body).some(k => k !== 'fixtureId' && k !== 'lang') ||
        typeof body.fixtureId !== 'string' || !Object.hasOwn(FIXTURES, body.fixtureId) ||
        (body.lang !== undefined && !['en','ar'].includes(body.lang)))
      return fail(400, 'fixture_required', 'Select a fixed fictional fixture; patient input and uploads are not accepted.');
    const fixture = FIXTURES[body.fixtureId];
    const raw = fixture.intake.story;
    /* The whole environment, not just the Groq key. Built from one key, this route could not fall
       over to Workers AI or OpenRouter and its calls were invisible to the ladder: up to five demo
       calls a day spent real provider requests that nothing counted. The demonstration goes through
       the same model path as the clinic, for the same reason - one place that knows what is spent. */
    const providerEnv = env;

    if (!modelReady(providerEnv)) {
      const failure = failureBody(new ModelError('unconfigured', 'no key', null));
      return json(failure.body, failure.status);
    }

    const intake = validateIntake(demoIntakeFill(fixture.intake, readStory(raw)));
    const labsInput = validateLabs(fixture.labs);
    const labs = labsInput.length ? interpretLabs(labsInput, intake) : null;
    const triage = normaliseTriage(screen(intake.story || intake.main, { age: intake.age }));
    /* No symptom named: the page asks what is wrong and does not spend a model call on it. The
       answer must not depend on which way the model fell that minute. */
    if (!namesSymptom(intake.story || intake.main)) {
      const assessment = symptomRefusal({ intake, revision: 1 });
      return json({
        demo: true, persisted: false, notice: demoReadingNotice(body.lang),
        fixtureId: body.fixtureId, fixture: { intake: fixture.intake, labs: fixture.labs },
        clinical_release: false, image_inference: false, prescription: null,
        assessment,
        triage: { level: null, matches: [], screened: false, reason: 'no_symptom' },
        disposition: disposition(intake, triage),
        calls_today: await demoUsedToday(env),
        calls_per_day: DEMO_MODEL_CALLS_PER_DAY,
        refused: 'needs_symptom',
      });
    }
    /* The allowance is taken after the floor refusals and before the call: a call that fails still
       spent the provider's attention, and a counter that only counts successes is a counter an
       attacker can drive with failures. But being asked to clarify is not a try - the model was
       never reached - so a person who writes a vague sentence and is asked for the symptom keeps
       all fifteen. */
    const taken = await takeDemoCall(env);
    if (!taken.allowed) {
      /* Says which limit ran out. "Its model calls" read as the model's allowance being gone, which
         was false: this is the demonstration's own cap of tries a day, and the model is untouched. */
      return fail(429, 'demo_cap_reached', 'The demonstration has reached its own daily limit of tries. The model is not the reason: this page allows a fixed number a day, and the check runs again tomorrow. Nothing was stored.');
    }
    const decided = disposition(intake, triage);
    const now = new Date().toISOString();
    const record = demoCase({ intake, triage, decided, storyRead: readStory(intake.story || intake.main), labs, labsInput, completeness, now });

    // One call, no retry loop. The provider chain inside `ask` may hand over on a quota or a rate
    // limit — that is the deployment answering with its next provider, not this route trying again.
    // The screen is the floor here exactly as it is on the clinic path: a model may raise the
    // urgency, never lower it.
    const screened = triage.level || 'routine';
    let reading;
    try {
      let rawAnswer = null;
      const { data, provider, model, repaired } = await run(providerEnv, [
        { role: 'system', content: SYSTEM + '\n\n' + (body.lang === 'ar' ? languageRule('عربي') : languageRule('English')) },
        { role: 'user', content: 'The case:\n' + casePrompt(record) },
      ]);
      const shaped = shapeInitial(data);
      /* Say which field was missing, not just that one was. "The answer did not carry the fields
         asked for" is true and useless: it took three runs of the Arabic fixture to find out that
         the level had come back as «روتيني» and then that it had come back not at all. The keys and
         the level are the shape of the answer, not the case, so they can be named. */
      if (!shaped) {
        const keys = data && typeof data === 'object' ? Object.keys(data).slice(0, 12).join(',') : typeof data;
        throw new ModelError('bad_json', 'the answer did not carry the fields asked for: keys ' + keys + ', severity_class ' + String(JSON.stringify(data && data.severity_class)).slice(0, 40) + ', provider ' + String(provider) + ', model ' + String(model), provider);
      }
      reading = { shaped, provider, model, repaired: Boolean(repaired) };
    } catch (error) {
      /* A model problem is never a 502 on a page somebody is reading. An allowance that is
         spent or throttled is the one case that keeps its own answer, because the case is
         queued and says so; everything else falls back to the level the fixed check already
         decided, and says plainly that the detailed reading did not finish. */
      const kind = error instanceof ModelError ? error.kind : 'provider';
      if (kind === 'quota' || kind === 'rate') {
        const failure = failureBody(error);
        return json(failure.body, failure.status);
      }
      const detail = String((error && (error.detail || error.message)) || error).slice(0, 200);
      return json({
        demo: true,
        persisted: false,
        notice: demoReadingNotice(body.lang),
        fixtureId: body.fixtureId,
        fixture: { intake: fixture.intake, labs: fixture.labs },
        clinical_release: false,
        image_inference: false,
        prescription: null,
        reading_failed: { kind, detail },
        assessment: {
          status: 'unavailable',
          severity_class: screened,
          effective_level: screened,
          model_said: null,
          summary: null,
          differential: [],
          tests: [],
          stage: 'initial',
          revision: 1,
          provider: null,
          model: null,
          at: now,
        },
        triage: { level: triage.level, matches: triage.matches },
        disposition: decided,
        calls_today: taken.used,
        calls_per_day: DEMO_MODEL_CALLS_PER_DAY,
      });
    }

    const { shaped } = reading;
    // The served demonstration is where the Arabic misread happened: «زوري بيوجعني» came back as
    // chest pain on one run and back pain on another. The same guard as the clinic path, in the
    // same order: the echo is checked before anything built on it is shown.
    let shapedEchoed = shaped;
    let echoed = echoMatches(shaped.echo, intake.story || intake.main);
    /* One retry for either failure: nothing repeated, or a paraphrase. Same reason as the clinic
       path - the guard is right to refuse a misread and wrong to refuse a correct reading over the
       model's phrasing - and the same limit: one retry, then refuse. */
    if (!echoed.ok) {
      /* Nothing was repeated, so nothing has been shown to be wrong yet: one more ask, and only
         for absence. The clinic path has done this since the echo was introduced; the
         demonstration did not, so a model that dropped the field refused the demo outright. */
      const again = await retryEcho(providerEnv, [
        { role: 'system', content: SYSTEM + '\n\n' + (body.lang === 'ar' ? languageRule('عربي') : languageRule('English')) },
        { role: 'user', content: 'The case:\n' + casePrompt(record) },
      ]);
      const reshaped = again && again.data ? shapeInitial(again.data) : null;
      if (reshaped) {
        shapedEchoed = reshaped;
        echoed = echoMatches(reshaped.echo, intake.story || intake.main);
      }
    }
    if (!echoed.ok) {
      /* One line, for whoever reads the log: the echo the model produced and the words it was
         checked against are the only two things that say which failure this is. The echo is the
         model's own sentence about a fictional fixture - no visitor text, no case, nothing stored. */
      console.warn('[homz/demo] echo refused', JSON.stringify({
        reason: echoed.reason, echo: String(shapedEchoed.echo || '').slice(0, 200), not_said: (echoed.missing || []).slice(0, 8),
      }));
      const refused = echoRefusal({ intake, revision: 1 }, shapedEchoed, screened, echoed, { provider: reading.provider, model: reading.model });
      return json({
        demo: true, persisted: false, notice: demoReadingNotice(body.lang),
        fixtureId: body.fixtureId, fixture: { intake: fixture.intake, labs: fixture.labs },
        clinical_release: false, image_inference: false, prescription: null,
        assessment: refused,
        triage: { level: triage.level, matches: triage.matches },
        disposition: decided,
        calls_today: taken.used,
        calls_per_day: DEMO_MODEL_CALLS_PER_DAY,
        refused: 'echo_mismatch',
      });
    }
    /* The echo matched, and the reading is still about somebody else's complaint. On 26 December the
       Arabic throat fixture came back with a correct echo and a differential of appendicitis, kidney
       infection and meningitis. The echo guard cannot see that: it reads the echo, and the echo was
       right. This reads the reading itself, and refuses one that names body parts and none of the
       person's. */
    const consistent = bodyConsistent(intake.story || intake.main, shapedEchoed);
    if (!consistent.ok) {
      console.warn('[homz/demo] body refused', JSON.stringify({ said: [...consistent.said], read: [...consistent.read] }));
      const refused = bodyRefusal({ intake, revision: 1 }, shapedEchoed, screened, consistent, { provider: reading.provider, model: reading.model });
      return json({
        demo: true, persisted: false, notice: demoReadingNotice(body.lang),
        fixtureId: body.fixtureId, fixture: { intake: fixture.intake, labs: fixture.labs },
        clinical_release: false, image_inference: false, prescription: null,
        assessment: refused,
        triage: { level: triage.level, matches: triage.matches },
        disposition: decided,
        calls_today: taken.used,
        calls_per_day: DEMO_MODEL_CALLS_PER_DAY,
        refused: 'body_mismatch',
      });
    }

    /* The echo was faithful and the body was right, and the reading still says nothing about the
       complaint: a summary reading "The patient has a mild complaint" with an empty differential
       passed every guard on the served page, because it contradicted nothing. A reading has to name
       a condition that follows from the person's own words, or the page says it could not produce a
       reading rather than showing the filler. */
    const named = readingNamesComplaint(shapedEchoed);
    if (!named.ok) {
      console.warn('[homz/demo] reading named nothing', JSON.stringify({ reason: named.reason, missing: (named.missing || []).slice(0, 8) }));
      const refused = unnamedRefusal({ intake, revision: 1 }, shapedEchoed, screened, named, { provider: reading.provider, model: reading.model });
      return json({
        demo: true, persisted: false, notice: demoReadingNotice(body.lang),
        fixtureId: body.fixtureId, fixture: { intake: fixture.intake, labs: fixture.labs },
        clinical_release: false, image_inference: false, prescription: null,
        assessment: refused,
        triage: { level: triage.level, matches: triage.matches },
        disposition: decided,
        calls_today: taken.used,
        calls_per_day: DEMO_MODEL_CALLS_PER_DAY,
        refused: 'reading_unnamed',
      });
    }

    /* The retried answer, not the first one: when the first echo paraphrased and the second quoted
       the person's words, the reading shown has to be the one that passed the guard. Using `shaped`
       here showed the paraphrase that had just been rejected. */
    const floor = floorLevel(screened, shapedEchoed.severity_class);
    /* A dangerous row under a routine level: the page says so plainly instead of raising a banner
       that would then be urgent for every case. */
    const dangerNote = dangerousNote(floor, shapedEchoed, body.lang === 'ar');
    const assessment = {
      ...shapedEchoed,
      summary: dangerNote ? dangerNote + ' ' + (shapedEchoed.summary || '') : shapedEchoed.summary,
      dangerous_note: dangerNote,
      severity_class: floor,
      effective_level: floor,
      model_said: floor !== shaped.severity_class ? shaped.severity_class : null,
      stage: 'initial',
      revision: 1,
      provider: reading.provider,
      model: reading.model,
      repaired: reading.repaired,
      at: now,
    };

    return json({
      demo: true,
      persisted: false,
      notice: demoReadingNotice(body.lang),
      fixtureId: body.fixtureId, fixture: {intake: fixture.intake, labs: fixture.labs}, clinical_release: false, image_inference: false, prescription: null,
      assessment,
      triage: { level: triage.level, matches: triage.matches },
      disposition: decided,
      calls_today: taken.used,
      calls_per_day: DEMO_MODEL_CALLS_PER_DAY,
    });
  } catch (error) {
    if (error instanceof ModelError) {
      const failure = failureBody(error);
      return json(failure.body, failure.status);
    }
    return guard(error);
  }
}

export async function onRequestGet() {
  return json({ fixtures: Object.entries(FIXTURES).map(([id, fixture]) => ({id, ...fixture})), clinical_release:false, image_inference:false, model:'openai/gpt-oss-120b', mode:'fictional_only' });
}
