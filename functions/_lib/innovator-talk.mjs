/**
 * The conversation that carries an idea from a sentence to a described invention.
 *
 * Two modes on one endpoint:
 *   talk    - one turn of the conversation. The model answers in the person's own
 *             terms, says what is still missing, and asks at most one question.
 *             It never invents a number and never claims novelty.
 *   compose - once the person says the idea is settled, the model writes the whole
 *             invention: parts with materials and sizes, an ordered assembly, how it
 *             is used, and what must be measured before anyone builds it.
 *
 * The model is injected as `run` in the endpoint, so every rule here is testable.
 */

import { normalizeDoi } from './innovator-papers.mjs';

export const TALK_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
export const MAX_TURNS = 24;
const MAX_TURN_CHARS = 2000;

const clean = (x, max) => (typeof x === 'string'
  ? x.replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '');

const NOVELTY = /\b(?:novel(?:ty)?|patentab\w*|patent(?:ed|ing)?|non-?obvious|inventive step|freedom to operate)\b/i;

/** The conversation the page may send. */
export function validateTalk(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const allowed = ['mode', 'messages', 'field', 'language', 'invention', 'items'];
  if (Object.keys(body).some((k) => !allowed.includes(k))) return null;
  const mode = body.mode === 'compose' || body.mode === 'revise' ? body.mode
    : body.mode == null || body.mode === 'talk' ? 'talk' : null;
  if (!mode) return null;
  if (!Array.isArray(body.messages) || body.messages.length < 1 || body.messages.length > MAX_TURNS) return null;
  const messages = [];
  for (const m of body.messages) {
    const role = m?.role === 'assistant' ? 'assistant' : m?.role === 'user' ? 'user' : null;
    const content = clean(m?.content, MAX_TURN_CHARS);
    if (!role || !content) return null;
    messages.push({ role, content });
  }
  if (messages[messages.length - 1].role !== 'user') return null;
  let invention = null;
  if (mode === 'revise') {
    const i = body.invention;
    if (!i || typeof i !== 'object' || Array.isArray(i)) return null;
    invention = {
      title: clean(i.title, 140),
      summary: clean(i.summary, 1500),
      parts: (Array.isArray(i.parts) ? i.parts : []).slice(0, 24).map((p) => ({
        name: clean(p?.name, 80),
        material: clean(p?.material, 80),
        size: clean(p?.size, 80),
        role: clean(p?.role, 240),
      })),
      assembly: (Array.isArray(i.assembly) ? i.assembly : []).slice(0, 20).map((x) => clean(String(x), 400)),
      use: clean(i.use, 600),
      toMeasure: (Array.isArray(i.toMeasure) ? i.toMeasure : []).slice(0, 12).map((x) => clean(String(x), 200)),
      limits: (Array.isArray(i.limits) ? i.limits : []).slice(0, 8).map((x) => clean(String(x), 240)),
    };
    if (!invention.title || !invention.summary || invention.parts.length < 3 || invention.assembly.length < 6) return null;
  }
  /* The records the person ticked travel with every turn, so the conversation is
     about the sources in front of them and not about the subject in general. */
  let items = [];
  if (Array.isArray(body.items)) {
    for (const item of body.items.slice(0, 8)) {
      const doi = normalizeDoi(typeof item === 'string' ? item : item?.doi);
      if (!doi) continue;
      if (items.some((x) => x.doi === doi)) continue;
      items.push({ doi, id: `doi:${doi}`, title: clean(item?.title, 300) });
    }
  }
  return { mode, messages, field: clean(body.field, 200), language: clean(body.language, 12) || 'en', invention, items };
}

const TALK_RULES = [
  'You are an engineering collaborator helping one person turn a rough idea into an invention someone could actually build.',
  'You are not filing a patent and not doing a novelty search. Never claim novelty, patentability, or freedom to operate.',
  'Never invent a number, dimension, material or ratio. If a value is needed and the person has not given it, say it must be measured or chosen, and ask for it only if it changes the design.',
  'Answer in the person\'s own terms and language. Be concrete. No praise, no filler, no summary of what they just said.',
  'Ask at most ONE question per turn, and only if the answer changes the design. If nothing is missing, say the idea is ready and stop asking.',
  'When you restate the idea, restate only what the person actually said.',
];

export function buildTalkMessages({ messages, field, language, records }) {
  const block = recordsBlock(records);
  const system = [
    ...TALK_RULES,
    block ? 'The person ticked these records. When a reply uses one, put its id in "cited"; when it uses none, leave cited empty. Never describe a record you were not given.' : '',
    language && language !== 'en' ? `Write in the language of this code: ${language}.` : 'Write in English.',
    field ? `The person put this in the field box: ${field}` : '',
    'Answer with JSON only, in exactly this shape:',
    '{"reply":"what you say to the person","cited":["doi:10.xxxx/yyyy"],"missing":["one short phrase per thing still unknown"],"ready":false,"brief":{"problem":"","field":"","parts":[],"constraints":[],"users":""}}',
    'Set ready to true only when the parts, the constraints that matter and the use are all known. Keep reply under 120 words.',
  ].filter(Boolean).join('\n');
  return [
    { role: 'system', content: system },
    ...(block ? [{ role: 'system', content: block }] : []),
    ...messages.map((m) => ({ role: m.role, content: m.content })),
  ];
}

/* The records themselves, cut to what a conversation needs: the id to cite, the
   title, and the text the page could actually read. */
export function recordsBlock(records) {
  if (!Array.isArray(records) || !records.length) return '';
  return records.map((r, i) => `--- RECORD ${i + 1} id=${r.id}
TITLE: ${r.title || '(title not supplied)'}
TEXT SOURCE: ${r.kind || 'none'}
TEXT:
${(r.text || '(no open text was retrieved for this record)').slice(0, 1400)}`).join('\n\n');
}

export function buildComposeMessages({ messages, field, language }) {
  const transcript = messages.map((m) => `${m.role === 'user' ? 'PERSON' : 'YOU'}: ${m.content}`).join('\n');
  const system = [
    ...TALK_RULES,
    'Now write the whole invention from this conversation. Everything must trace to what the person said or to a value you explicitly mark as to be measured.',
    language && language !== 'en' ? `Write in the language of this code: ${language}.` : 'Write in English.',
    'Answer with JSON only, in exactly this shape:',
    '{"title":"short name","summary":"what it is, 3-5 sentences","parts":[{"name":"","material":"","size":"","role":""}],"assembly":["step 1","step 2"],"use":"where and by whom it is used","toMeasure":["what must be measured or chosen before building"],"limits":["what this description does not settle"]}',
    'Give at least six assembly steps, each one action, in order. Name every part the assembly needs. If a material or size is unknown, write "to be chosen" or "to be measured" rather than a number.',
    'Never write the words patent, claim, novelty or embodiment.',
  ].filter(Boolean).join('\n');
  return [
    { role: 'system', content: system },
    { role: 'user', content: `${field ? `FIELD: ${field}\n\n` : ''}CONVERSATION:\n${transcript}` },
  ];
}

export function buildReviseMessages({ messages, invention, language }) {
  const instruction = messages[messages.length - 1].content;
  const system = [
    ...TALK_RULES,
    'The person is revising an invention that is already written. Change only what their instruction asks for. Keep every other part, step and value exactly as it was.',
    'If the instruction would need a number the person did not give, make the change structurally and write the number as to be measured rather than inventing one.',
    language && language !== 'en' ? `Write in the language of this code: ${language}.` : 'Write in English.',
    'Answer with JSON only, the whole revised invention in exactly this shape:',
    '{"title":"","summary":"","parts":[{"name":"","material":"","size":"","role":""}],"assembly":["step 1","step 2"],"use":"","toMeasure":[],"limits":[],"changed":["one short line per thing you changed"]}',
    'Never write the words patent, claim, novelty or embodiment.',
  ].filter(Boolean).join('\n');
  return [
    { role: 'system', content: system },
    { role: 'user', content: `CURRENT INVENTION:\n${JSON.stringify(invention)}\n\nINSTRUCTION: ${instruction}` },
  ];
}

function jsonOf(raw) {
  if (typeof raw === 'string') {
    const t = raw.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '');
    const a = t.indexOf('{'); const b = t.lastIndexOf('}');
    if (a < 0 || b <= a) return null;
    try { return JSON.parse(t.slice(a, b + 1)); } catch { return null; }
  }
  return raw && typeof raw === 'object' ? raw : null;
}

const strList = (x, max, n) => [...new Set((Array.isArray(x) ? x : []).map((v) => clean(String(v), max)).filter(Boolean))].slice(0, n);

/** One turn of the conversation, checked. */
export function parseTalk(raw, offered) {
  const data = jsonOf(raw);
  if (!data) return { ok: false, reason: 'unreadable_model_output' };
  const reply = clean(data.reply, 1200);
  if (!reply) return { ok: false, reason: 'empty_reply' };
  const brief = data.brief && typeof data.brief === 'object' ? {
    problem: clean(data.brief.problem, 400),
    field: clean(data.brief.field, 200),
    parts: strList(data.brief.parts, 80, 20),
    constraints: strList(data.brief.constraints, 200, 12),
    users: clean(data.brief.users, 300),
  } : null;
  const warnings = NOVELTY.test(reply) ? ['novelty_language'] : [];
  /* Only the records that were actually offered can be cited: a model that names
     a record it never saw is not a citation. */
  const allowed = new Set(Array.isArray(offered) ? offered : []);
  const cited = strList(data.cited, 200, 8).filter((id) => !allowed.size || allowed.has(id));
  return {
    ok: true,
    turn: {
      reply,
      cited,
      missing: strList(data.missing, 120, 8),
      ready: data.ready === true,
      brief,
      warnings,
      label: 'conversation_not_a_search',
    },
  };
}

/** The composed invention, checked hard enough that an empty shell is a refusal. */
export function parseCompose(raw) {
  const data = jsonOf(raw);
  if (!data) return { ok: false, reason: 'unreadable_model_output' };
  const title = clean(data.title, 140);
  const summary = clean(data.summary, 1500);
  const parts = (Array.isArray(data.parts) ? data.parts : [])
    .map((p) => ({
      name: clean(p?.name, 80),
      material: clean(p?.material, 80),
      size: clean(p?.size, 80),
      role: clean(p?.role, 240),
    }))
    .filter((p) => p.name)
    .slice(0, 24);
  const assembly = strList(data.assembly, 400, 20);
  const use = clean(data.use, 600);
  const toMeasure = strList(data.toMeasure, 200, 12);
  const limits = strList(data.limits, 240, 8);
  if (!title || !summary || parts.length < 3 || assembly.length < 6 || !use) {
    /* The counts go back with the refusal: "it did not answer" tells a person
       nothing, and it told the page nothing it could act on either. */
    return {
      ok: false,
      reason: 'incomplete_invention',
      detail: { title: !!title, summary: !!summary, parts: parts.length, assembly: assembly.length, use: !!use },
    };
  }
  const changed = strList(data.changed, 160, 8);
  const warnings = NOVELTY.test(`${title} ${summary} ${use}`) ? ['novelty_language'] : [];
  return {
    ok: true,
    invention: {
      title, summary, parts, assembly, use, toMeasure, limits, changed, warnings,
      labels: {
        framing: 'built_from_your_description',
        novelty: 'not_assessed',
        schematic: 'illustrative_not_to_scale',
        drawing: 'not_a_manufacturing_drawing',
      },
    },
  };
}
