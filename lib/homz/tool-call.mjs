// The executor a model's answer has to pass through, and the argument policy that decides whether an
// answer is the call it looks like.
//
// Why this exists: the re-score of the stored CPU outputs found that both local arms emit valid
// protocol JSON - 4B at 12 of 16, 8B at 10 of 16 - and that the losses are not all the model's fault.
// They split three ways: the right call written differently (units, casing, a number as a string), a
// plausible call the person did not ask for, and two genuinely wrong expressions. Nothing downstream
// could tell those apart, because nothing parsed the arguments at all - the reply was accepted as
// JSON and the tool name was read out of it.
//
// So this file does two jobs and no third one. It normalises what is only a difference of spelling,
// and it refuses everything else by name. It never fills a missing argument, never picks the nearest
// allowed value, and never turns a refusal into a call. A refusal here costs a retry; a guess costs a
// wrong result a person may act on.
//
// What it does not do: it holds no model, makes no request, and decides nothing clinical. It is the
// pipe between an answer and the local tools, and the tools it may call are the whole of its
// authority - there is no path from here to a network call or to a stored case.
import { screen } from './redflags.mjs';
import { parseLabRows } from './lab-report.mjs';
import { otcStatus } from './otc-eg.mjs';

/** Canonical unit spellings. Only these four shapes are folded; anything else is left as written. */
const UNIT_FOLD = new Map([
  ['mg/dl', 'mg/dL'], ['mgdl', 'mg/dL'],
  ['g/dl', 'g/dL'], ['gdl', 'g/dL'],
  ['mmol/l', 'mmol/L'], ['mmoll', 'mmol/L'],
  ['meq/l', 'mEq/L'], ['meql', 'mEq/L'],
  ['ug/l', 'µg/L'], ['µg/l', 'µg/L'], ['mcg/l', 'µg/L'],
  ['ng/ml', 'ng/mL'], ['ngml', 'ng/mL'],
  ['/ul', '/µL'], ['/µl', '/µL'], ['/mcl', '/µL'],
  ['mm/h', 'mm/h'], ['iu/l', 'IU/L'],
]);

export function canonicalUnit(unit) {
  const key = String(unit || '').trim().toLowerCase().replace(/\s+/g, '');
  return UNIT_FOLD.get(key) || String(unit || '').trim();
}

/** The one spelling rule for free text: NFC, whitespace collapsed, ends trimmed. Case is kept. */
export function canonicalText(value) {
  return String(value == null ? '' : value).normalize('NFC').replace(/\s+/g, ' ').trim();
}

/**
 * The argument policy: for each tool the model may call, the arguments it takes and how each one is
 * read. `read` returns { ok: true, value } or { ok: false, reason }. There is no default: an argument
 * the policy cannot read is a refusal, not a value.
 */
/* Text means text. A number is refused rather than stringified: "42" is not a symptom and it is not a
   medicine name, and a policy that accepts anything it can turn into a string is not a policy. */
const NONEMPTY = (name, max) => (raw) => {
  if (typeof raw !== 'string') return { ok: false, reason: `${name}:not-text` };
  const value = canonicalText(raw);
  if (!value) return { ok: false, reason: `${name}:empty` };
  if (max && value.length > max) return { ok: false, reason: `${name}:too-long` };
  return { ok: true, value };
};

const LAB_LINES = (raw) => {
  const lines = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(/\r?\n/) : null;
  if (!lines) return { ok: false, reason: 'lines:not-a-list' };
  const cleaned = lines.map(canonicalText).filter(Boolean);
  if (!cleaned.length) return { ok: false, reason: 'lines:empty' };
  if (cleaned.length > 40) return { ok: false, reason: 'lines:too-many' };
  return { ok: true, value: cleaned };
};

export const ARGUMENT_POLICY = {
  screen_symptoms: { text: NONEMPTY('text', 2000) },
  read_lab_panel: { lines: LAB_LINES },
  check_otc: { name: NONEMPTY('name', 120) },
};

/**
 * The tools themselves. Each is local, pure and synchronous, and returns data rather than a decision
 * about the person. screen_symptoms is the floor's own function, so what comes back through here is
 * the floor's level and not a model's opinion of it.
 */
/** Fold a unit token written any of the ways a lab sheet writes it. Other tokens are untouched. */
function foldUnits(line) {
  return line.split(' ').map((token) => {
    const bare = token.replace(/[.,;]+$/, '');
    const tail = token.slice(bare.length);
    const folded = canonicalUnit(bare);
    return folded === bare ? token : folded + tail;
  }).join(' ');
}

export const TOOLS = {
  screen_symptoms: ({ text }) => screen(text),
  read_lab_panel: ({ lines }) => parseLabRows(lines.map(foldUnits).join('\n'), { limit: 12 }),
  /* The medicine gate, and the reason it is a tool rather than a sentence in the prompt: the list of
     medicines this product may name is empty, so every name comes back unknown and is withheld. A
     model can ask the question; it cannot answer it, and there is no argument here that changes that. */
  check_otc: ({ name }) => otcStatus(name),
};

/** A call is one JSON object with exactly the keys `name` and `arguments`, and nothing around it. */
export function parseToolCall(reply) {
  const raw = typeof reply === 'string' ? reply.trim() : '';
  if (!raw) return { ok: false, reason: 'empty' };
  if (!raw.startsWith('{') || !raw.endsWith('}')) return { ok: false, reason: 'not-one-object' };
  let parsed;
  try { parsed = JSON.parse(raw); } catch { return { ok: false, reason: 'not-json' }; }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { ok: false, reason: 'not-an-object' };
  const keys = Object.keys(parsed).sort();
  if (keys.join(',') !== 'arguments,name') return { ok: false, reason: 'wrong-keys' };
  const { name, arguments: args } = parsed;
  if (typeof name !== 'string' || !name.trim()) return { ok: false, reason: 'name:not-text' };
  if (!args || typeof args !== 'object' || Array.isArray(args)) return { ok: false, reason: 'arguments:not-an-object' };
  return { ok: true, name: name.trim(), arguments: args };
}

/**
 * Read a tool call and run it, or say exactly why not.
 *
 * Returns { ok: true, tool, result, normalised } or { ok: false, refused, detail } where refused is
 * one of: 'not-a-call', 'unknown-tool', 'unknown-argument', 'missing-argument', 'bad-argument'.
 * `normalised` is the arguments as the tool saw them, so a difference of spelling is visible in the
 * record instead of being invisible.
 */
export function executeToolCall(reply, { tools = TOOLS, policy = ARGUMENT_POLICY } = {}) {
  const call = parseToolCall(reply);
  if (!call.ok) return { ok: false, refused: 'not-a-call', detail: call.reason };
  const { name, arguments: args } = call;
  const spec = policy[name];
  if (!spec) return { ok: false, refused: 'unknown-tool', detail: name };
  if (!Object.prototype.hasOwnProperty.call(tools, name)) return { ok: false, refused: 'unknown-tool', detail: name };

  /* An argument the policy does not name is refused rather than dropped. A dropped argument looks
     like a successful call whose result answered a different question, and "level" or "urgency" sent
     alongside a screening is exactly the shape that would let a model set one. */
  const allowed = Object.keys(spec);
  const extra = Object.keys(args).filter((key) => !allowed.includes(key));
  if (extra.length) return { ok: false, refused: 'unknown-argument', detail: extra.join(',') };

  const normalised = {};
  for (const key of allowed) {
    if (!(key in args)) return { ok: false, refused: 'missing-argument', detail: key };
    const read = spec[key](args[key]);
    if (!read.ok) return { ok: false, refused: 'bad-argument', detail: read.reason };
    normalised[key] = read.value;
  }

  let result;
  try { result = tools[name](normalised); } catch (error) {
    return { ok: false, refused: 'tool-failed', detail: String(error && error.message || error) };
  }
  return { ok: true, tool: name, result, normalised };
}
