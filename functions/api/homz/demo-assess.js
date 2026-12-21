// The model, on a demonstration deployment, with nothing kept.
//
// The public route refused before the model: HOMZ_MODE defaults to demo, and the clinical check
// answers with a typed refusal on a demo, because a check that writes its reading back onto a
// case has nowhere to write it. That is the right storage boundary and the wrong product: the
// page a person lands on never shows the pipeline working.
//
// So this route runs the same pipeline over a case built in memory — validate, screen, disposition,
// one model call, the same floor that stops a model lowering an emergency — and returns the reading
// with the demonstration notice and no id. Nothing about the person is written anywhere.
//
// One thing IS written, and it is a count, not a case: a single global key per day, no IP, no hash,
// no session, no per-person anything. Without it a public endpoint that spends Groq's free
// allowance can be drained by one visitor, and then the page tells real readers the check is
// unavailable. A counter is not patient data; a case is, and no case is stored here.

import {
  fail, getKV, guard, json, readJson, sameOrigin, validateIntake, validateLabs, interpretLabs,
  demoIntakeFill, completeness,
} from './_lib.mjs';
import { screen } from './redflags.mjs';
import { disposition } from './disposition.mjs';
import { readStory } from './story-parse.mjs';
import { demoCase } from './demo-case.mjs';
import { casePrompt, floorLevel, languageRule, run, shapeInitial, SYSTEM } from './assess.js';
import { failureBody, modelReady, ModelError } from './model.mjs';

/**
 * Demo model calls per day, across the whole deployment.
 *
 * 200 is a placeholder, not a measurement: it is low enough that a day of ordinary use on a
 * demonstration page will not reach it, and low enough that if it is wrong it annoys somebody for
 * a day rather than spending the free allowance the rest of the site depends on. Tighten it once
 * Groq's daily ceiling is known rather than guessing upward now — a cap that is too low costs a
 * visitor an explanation, a cap that is too high costs everybody the page.
 */
export const DEMO_MODEL_CALLS_PER_DAY = 200;

/** The longest sentence this route will read. The one-field page caps its textarea at 1,200. */
export const DEMO_STORY_LIMIT = 1200;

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
    ? 'دي قراءة على عرض تجريبي، ومفيش حاجة عنك اتخزنت. مفيش رقم حالة، فمش ممكن تفتح تاني ولا حد يراجعها.'
    : 'Demonstration: the check below was drafted from what you wrote and nothing about you was stored. There is no case id, so it cannot be opened again or reviewed.';
}

/**
 * Take one call from today's allowance.
 *
 * KV is eventually consistent, so two calls in the same second can both read the same count and
 * the total can overshoot by a few. That is the right trade for a counter: the alternative is a
 * durable object and a write per request, and this cap exists to protect an allowance, not to
 * bill anybody.
 *
 * KV also allows only one write per second to the same key. A collision there is not a reason to
 * refuse the reader: the cap is a budget guard, not a correctness boundary, so a failed write is
 * logged and the call goes ahead. The isolate's own count still climbs, so a run of failed writes
 * cannot turn into an uncapped day.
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
    // One write per second to the same key: a simultaneous reader, not a failure of the request.
    console.warn('demo counter write failed, serving the reading anyway:', error && error.message);
    rememberCount(kv, key, counted, nowMs);
  }
  return { allowed: true, used: counted, key };
}

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return fail(403, 'bad_origin', 'Cross-origin submissions are not accepted.');
  try {
    const body = await readJson(request, 40000);
    const raw = String((body.intake && body.intake.story) || '');
    if (raw.length > DEMO_STORY_LIMIT) {
      return fail(400, 'story_too_long', 'This demonstration reads one sentence, up to ' + DEMO_STORY_LIMIT + ' characters. Nothing was stored.');
    }
    if (!raw.trim()) return fail(400, 'story_required', 'This route reads one sentence and nothing else. Nothing was stored.');

    if (!modelReady(env)) {
      const failure = failureBody(new ModelError('unconfigured', 'no key', null));
      return json(failure.body, failure.status);
    }

    // The allowance is taken before the call, not after: a call that fails still spent the
    // provider's attention, and a counter that only counts successes is a counter an attacker
    // can drive with failures.
    const taken = await takeDemoCall(env);
    if (!taken.allowed) {
      return fail(429, 'demo_cap_reached', 'The demonstration has used its model calls for today. The check runs again tomorrow, and nothing was stored.');
    }

    const intake = validateIntake(demoIntakeFill(body.intake, readStory(raw)));
    const labsInput = validateLabs(body.labs);
    const labs = labsInput.length ? interpretLabs(labsInput, intake) : null;
    const triage = screen(intake.story || intake.main, { age: intake.age });
    const decided = disposition(intake, triage);
    const now = new Date().toISOString();
    const record = demoCase({ intake, triage, decided, storyRead: readStory(intake.story || intake.main), labs, labsInput, completeness, now });

    // One call, no retry loop. The provider chain inside `ask` may hand over on a quota or a rate
    // limit — that is the deployment answering with its next provider, not this route trying again.
    const { data, provider, model } = await run(env, [
      { role: 'system', content: SYSTEM + '\n\n' + languageRule(intake.story || intake.main) },
      { role: 'user', content: 'The case:\n' + casePrompt(record) },
    ]);
    const shaped = shapeInitial(data);
    if (!shaped) throw new ModelError('bad_json', 'the answer did not carry the fields asked for', provider);

    // The screen is the floor here exactly as it is on the clinic path: a model may raise the
    // urgency, never lower it.
    const screened = triage.level || 'routine';
    const floor = floorLevel(screened, shaped.severity_class);
    const assessment = {
      ...shaped,
      severity_class: floor,
      effective_level: floor,
      model_said: floor !== shaped.severity_class ? shaped.severity_class : null,
      stage: 'initial',
      revision: 1,
      provider,
      model,
      at: now,
    };

    return json({
      demo: true,
      persisted: false,
      notice: demoReadingNotice(body.lang),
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
  return json({ error: 'method_not_allowed', message: 'Send a sentence with POST.' }, 405);
}
