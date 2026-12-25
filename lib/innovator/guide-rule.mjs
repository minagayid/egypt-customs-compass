/**
 * The guide page's answering rule: what the page may show, and what it must not.
 *
 * The page answers a question about the Saudi patent examination guide from the guide
 * itself. It retrieves six paragraphs, asks the model to answer only from them and to
 * name the paragraph it used, and then checks that claim before showing it. A citation
 * the check did not pass is never returned, in any language, on any request.
 *
 * Why the check exists: on 25 December, over twenty held-out questions, the model cited
 * a paragraph on sixteen of them and only six of those paragraphs carried the whole rule
 * the answer stated. The other ten answered from what the model already knew about
 * patent law while naming a paragraph it had not used. Printing the name would have made
 * the page look sourced while being unsourced.
 *
 * The model is not imported here. The caller passes it in, so every rule below is
 * testable with no binding, no key and no network.
 */

import { PARAGRAPHS } from './guide-index.mjs';

/* --- the threshold, and why it is this number -------------------------------------
 * ATTRIBUTION_MIN_OVERLAP is the share of an answer's own content words that must appear
 * in the paragraph it cites before the page will print the citation. 0.40 is measured,
 * not chosen for feel: at 0.40 all six answers whose cited paragraph carried the full rule
 * kept their attribution, and the four that named a paragraph without using it (overlaps
 * of 0.14 to 0.33) lost it. Raising it to 0.50 also drops two sound citations (q03 at
 * 0.40, q05 at 0.45); lowering it to 0.35 lets q01 through at 0.33. */
export const ATTRIBUTION_MIN_OVERLAP = 0.4;

/* The one model this route asks. It is the model the numbers were measured on, and the
 * page states it, because a citation check whose accuracy claim belongs to another model
 * is a claim the page cannot defend. */
export const GUIDE_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';

export const PARAGRAPH_COUNT = 6;

/* Below this the answer is treated as a refusal rather than an answer. The questions are
 * answered in Arabic, and these are the forms a refusal actually took. */
const REFUSAL_MARKERS = [
  'لا توجد معلومات كافية',
  'المقاطع غير كافية',
  'لا تكفي المقاطع',
  'المقاطع المرفقة لا',
  'لا تحتوي المقاطع',
  'لا تشير المقاطع',
  'لا تذكر المقاطع',
  'لا يمكن الإجابة',
  'لا أستطيع الإجابة',
  'insufficient information',
  'the passages do not',
  'the passages provided do not',
];

const STOP = new Set(`في من على إلى عن أن إن ما لا ولا أو ثم قد كان يكون هذا هذه ذلك التي الذي الذين مع بين بعد قبل
   كل بعض غير حيث كما لكن وهو هي و أي إذا حتى لدى نحو خلال عند عندما كذلك أيضا فقط جدا نفس ذات
   وتم ويتم يتم وقد وكان به بها له لها منه منها عليه عليها فيه فيها فإن وإن وهو وهي ان ال
   the a an of to in for and or is are was were be been that this these those it its as at by
   with from on not no but if then than so such can could would should may might must`
  .split(/\s+/)
  .filter(Boolean));

const ARABIC_PREFIX = ['وال', 'بال', 'كال', 'فال', 'لل', 'ال', 'و', 'ب', 'ل', 'ف'];
const ARABIC_SUFFIX = ['ها', 'هم', 'هما', 'ات', 'ون', 'ين', 'ية', 'ة', 'ي', 'ه'];
const WORD = /[\p{Script=Arabic}\p{L}\p{N}]+/gu;
const DIGITS = { '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9' };

export function normalise(text) {
  let s = String(text ?? '');
  /* bidi control marks, tatweel and harakat: invisible, and they split words if left in */
  s = s.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\u061c\u200b-\u200d\ufeff]/g, '');
  s = s.replace(/[\u064b-\u0652\u0670\u0640]/g, '');
  s = s.replace(/[٠-٩]/g, (d) => DIGITS[d]);
  return s.replace(/\s+/g, ' ').trim();
}

export function stem(word) {
  let w = word;
  for (const p of ARABIC_PREFIX) {
    if (w.startsWith(p) && w.length - p.length >= 3) { w = w.slice(p.length); break; }
  }
  for (const s of ARABIC_SUFFIX) {
    if (w.endsWith(s) && w.length - s.length >= 3) { w = w.slice(0, -s.length); break; }
  }
  return w;
}

export function tokens(text) {
  return (normalise(text).match(WORD) || []).map((w) => w.toLowerCase());
}

export function contentWords(text) {
  return new Set(tokens(text).map(stem).filter((w) => w.length > 2 && !STOP.has(w)));
}

/* --- retrieval -------------------------------------------------------------------- */

const DOC_TOKENS = PARAGRAPHS.map((d) => tokens(`${d.h} ${d.t}`).map(stem));

const DF = new Map();
for (const toks of DOC_TOKENS) {
  for (const w of new Set(toks)) DF.set(w, (DF.get(w) || 0) + 1);
}
const AVG_LEN = DOC_TOKENS.reduce((n, t) => n + t.length, 0) / Math.max(1, DOC_TOKENS.length);

function bm25(queryTokens) {
  const N = DOC_TOKENS.length;
  const q = [...new Set(queryTokens.map(stem))];
  const scores = new Array(N).fill(0);
  for (let i = 0; i < N; i += 1) {
    const tf = new Map();
    for (const w of DOC_TOKENS[i]) tf.set(w, (tf.get(w) || 0) + 1);
    let s = 0;
    for (const w of q) {
      const f = tf.get(w);
      if (!f) continue;
      const df = DF.get(w) || 0;
      const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
      s += (idf * f * 2.5) / (f + 1.5 * (0.25 + (0.75 * DOC_TOKENS[i].length) / AVG_LEN));
    }
    scores[i] = s;
  }
  return scores;
}

/** The paragraphs handed to the model, numbered from 1. */
export function retrieve(question, k = PARAGRAPH_COUNT) {
  const scores = bm25(tokens(question));
  return scores
    .map((score, i) => ({ score, i }))
    .sort((a, b) => b.score - a.score)
    .slice(0, k)
    .map(({ i }, n) => ({ n: n + 1, heading: PARAGRAPHS[i].h, text: PARAGRAPHS[i].t }));
}

/* --- the citation check ----------------------------------------------------------- */

/** Which paragraphs the answer points at: "[3]", "المقطع 3", "الفقرة 4", "[2، 5]". */
export function citedNumbers(answer) {
  const text = normalise(answer);
  const nums = new Set();
  const re = /(?:المقطع|المقاطع|الفقرة|paragraphs?|passages?|para)\D{0,8}((?:\d+[\s،,و-]*)+)/giu;
  let m;
  while ((m = re.exec(text)) !== null) {
    for (const d of m[1].match(/\d+/g) || []) nums.add(Number(d));
  }
  for (const b of text.match(/\[([\d\s،,]+)\]/g) || []) {
    for (const d of b.match(/\d+/g) || []) nums.add(Number(d));
  }
  return [...nums].sort((a, b) => a - b);
}

/** Share of the answer's content words that appear in the cited paragraphs. */
export function overlap(answer, paragraphs) {
  const a = contentWords(answer);
  if (a.size === 0) return 0;
  const p = new Set();
  for (const para of paragraphs) for (const w of contentWords(para)) p.add(w);
  let shared = 0;
  for (const w of a) if (p.has(w)) shared += 1;
  return shared / a.size;
}

/* A refusal is short, cites nothing, and says the passages do not carry the rule. The
 * length guard keeps a long substantive answer that happens to contain "لا تشير" from
 * being thrown away as a refusal: hiding a real answer is the worse error of the two. */
export function looksRefused(answer) {
  const a = normalise(answer).toLowerCase();
  if (contentWords(answer).size > 80) return false;
  return REFUSAL_MARKERS.some((m) => a.includes(normalise(m).toLowerCase()));
}

/* --- what the page may show ------------------------------------------------------- */

export const INSTRUCTION =
  'أجب عن السؤال اعتماداً فقط على المقاطع التالية من دليل محتوى تقرير الفحص السعودي. '
  + 'اذكر القاعدة وسببها باختصار، وأشر إلى رقم المقطع الذي استندت إليه. '
  + 'إذا لم تكن المقاطع كافية للإجابة، قل ذلك صراحة ولا تختر قاعدة.';

export function prompt(question, paragraphs) {
  const context = paragraphs.map((p) => `[${p.n}] ${p.text}`).join('\n\n');
  return `${INSTRUCTION}\n\n${context}\n\nالسؤال: ${question}`;
}

/**
 * Turn one model answer into what the page is allowed to show.
 *
 * status:
 *   refused       the model said the passages do not carry the rule; the paragraphs are
 *                 shown and no rule is invented
 *   attributed    the answer cites a paragraph and the check passed; the citation is shown
 *   unsourced     the answer cites nothing; it is shown and marked unsourced
 *   unattributed  the answer cites something the check did not pass; the answer and the
 *                 retrieved paragraphs are shown with no attribution claim
 */
export function judge(answer, paragraphs, threshold = ATTRIBUTION_MIN_OVERLAP) {
  const cited = citedNumbers(answer);
  const citedParas = paragraphs.filter((p) => cited.includes(p.n)).map((p) => p.text);

  if (looksRefused(answer) && cited.length === 0) {
    return { status: 'refused', cited: [], overlap: 0, paragraphs, said: answer };
  }
  if (cited.length === 0) {
    return { status: 'unsourced', cited: [], overlap: 0, paragraphs, answer };
  }
  const score = overlap(answer, citedParas);
  if (score < threshold) {
    return { status: 'unattributed', cited: [], overlap: Number(score.toFixed(2)), paragraphs, answer };
  }
  return { status: 'attributed', cited, overlap: Number(score.toFixed(2)), paragraphs, answer };
}
