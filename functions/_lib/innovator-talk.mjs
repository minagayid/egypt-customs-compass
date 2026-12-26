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
import { modelAllowed } from './innovator-provider.mjs';

export const TALK_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
export const MAX_TURNS = 24;
/* A turn used to be cut at 2,000 characters, which is about a page. A caller that
   sends a whole subtitle file in one message had most of it dropped before the
   model ever saw it, and the model then answered about the part it had. The body
   cap on the endpoint (64 KB) still bounds the request; this bounds one message
   inside it, and the reply cap below is the other end of the same wire. */
const MAX_TURN_CHARS = 24000;
/* 1,200 characters cut a JSON answer mid-object: the tail was dropped after the
   model had already paid for it. A whole-file answer is what this cap is for. */
const MAX_REPLY_CHARS = 24000;

/* The base model leaked a control token from its own training into an answer on 26 December
   ("assistant_REFLECTION_REMOVED_"). Wherever it lands in a field it would be printed as a fragment
   of the model's plumbing in the middle of a reply, so it comes out here, at the point every
   displayed string passes through - not only in the JSON repair, which handles a different failure. */
const CONTROL_TOKENS = /_?assistant_REFLECTION_REMOVED_?|<\|?[a-z_]+\|?>|\[\[?INST\]?\]/gi;
const clean = (x, max) => (typeof x === 'string'
  ? x.replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(CONTROL_TOKENS, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '');

/* A spent free allowance is not something the person reading the page did wrong,
   and an error box for it is a lie about what happened: the page still works. Both
   providers reset at 00:00 UTC, which the caller turns into the reader's clock.
   One sentence per reason, in each of the page's eight languages. */
export const CAPACITY = {
  out: {
    en: 'The assistant has used its free capacity for today. It is back at {at} (Cairo time). Everything else on this page still works: the paper search, the sources, the image maker and the patent register links.',
    ar: 'استنفد المساعد سعته المجانية لهذا اليوم، ويعود الساعة {at} بتوقيت القاهرة. بقية الصفحة تعمل كما هي: البحث في الأوراق، والمصادر، ومولّد الصور، وروابط سجلات البراءات.',
    fr: "L'assistant a épuisé sa capacité gratuite pour aujourd'hui. Il revient à {at} (heure du Caire). Le reste de la page fonctionne : la recherche d'articles, les sources, le générateur d'images et les liens vers les registres de brevets.",
    es: 'El asistente ha agotado su capacidad gratuita de hoy. Vuelve a las {at} (hora de El Cairo). El resto de la página sigue funcionando: la búsqueda de artículos, las fuentes, el generador de imágenes y los enlaces a los registros de patentes.',
    de: 'Der Assistent hat seine kostenlose Kapazität für heute aufgebraucht. Ab {at} Uhr (Kairoer Zeit) ist er wieder da. Der Rest der Seite funktioniert weiter: Artikelsuche, Quellen, Bildgenerator und die Links zu den Patentregistern.',
    ru: 'У помощника закончилась бесплатная квота на сегодня. Он вернётся в {at} по каирскому времени. Остальное на странице работает: поиск статей, источники, генератор изображений и ссылки на патентные реестры.',
    hi: 'सहायक की आज की मुफ़्त क्षमता खत्म हो गई है। यह {at} (काहिरा समय) पर लौट आएगा। पेज की बाकी चीज़ें काम करती हैं: पेपर खोज, स्रोत, इमेज मेकर और पेटेंट रजिस्टर के लिंक।',
    'zh-hans': '助手的今日免费额度已用完，{at}（开罗时间）恢复。页面其他功能仍可使用：论文检索、来源、图像生成和专利登记处链接。',
  },
  refused: {
    en: 'The assistant would not answer that one, and the guide does not cover it in its own words. Say it again in different words, or narrow it to one part of the idea.',
    ar: 'المساعد لم يجب على هذا السؤال، والدليل لا يغطيه بكلماته. أعد صياغته بكلمات أخرى، أو ضيّقه على جزء واحد من الفكرة.',
    fr: "L'assistant n'a pas répondu à cette question, et le guide ne la couvre pas dans ses propres mots. Reposez-la autrement, ou réduisez-la à une partie de l'idée.",
    es: 'El asistente no respondió a esa pregunta, y la guía no la cubre con sus propias palabras. Formúlala de otra manera, o redúcela a una parte de la idea.',
    de: 'Der Assistent hat diese Frage nicht beantwortet, und der Leitfaden deckt sie nicht mit eigenen Worten ab. Formulieren Sie sie anders oder beschränken Sie sie auf einen Teil der Idee.',
    ru: 'Помощник не ответил на этот вопрос, и руководство не покрывает его своими словами. Переформулируйте вопрос или сузьте его до одной части идеи.',
    hi: 'सहायक ने उस प्रश्न का उत्तर नहीं दिया, और मार्गदर्शिका अपने शब्दों में उसे नहीं समझाती। प्रश्न को दूसरे शब्दों में कहें, या विचार के एक हिस्से तक सीमित करें।',
    'zh-hans': '助手没有回答这个问题，指南也没有用自己的话涵盖它。请换一种说法，或把它缩小到想法的一部分。',
  },
  busy: {
    en: 'The assistant is busy for the moment, so it could not answer this turn. Say it again in a minute; nothing you wrote was lost.',
    ar: 'المساعد مشغول في هذه اللحظة، فلم يستطع الرد على هذه الرسالة. أعد المحاولة بعد دقيقة؛ لم يُفقد شيء مما كتبت.',
    fr: "L'assistant est occupé pour le moment, il n'a pas pu répondre à ce tour. Réessayez dans une minute ; rien de ce que vous avez écrit n'est perdu.",
    es: 'El asistente está ocupado en este momento y no pudo responder a este turno. Vuelve a intentarlo en un minuto; no se ha perdido nada de lo que escribiste.',
    de: 'Der Assistent ist gerade ausgelastet und konnte diesen Zug nicht beantworten. Versuchen Sie es in einer Minute noch einmal; nichts von dem, was Sie geschrieben haben, ist verloren.',
    ru: 'Помощник сейчас занят и не смог ответить на этот ход. Повторите через минуту; ничего из написанного вами не потеряно.',
    hi: 'सहायक इस समय व्यस्त है, इसलिए इस बार जवाब नहीं दे सका। एक मिनट बाद फिर कहें; आपका लिखा कुछ भी खोया नहीं है।',
    'zh-hans': '助手暂时繁忙，这一轮没能回答。请一分钟后再发一次；您写的内容没有丢失。',
  },
};

/** The capacity sentence in the reader's language, or English when it is not one of the eight. */
export function capacityReply(language, kind, at) {
  const table = CAPACITY[kind] || CAPACITY.out;
  const want = String(language || 'en').toLowerCase();
  const key = Object.keys(table).find((k) => k === want)
    || Object.keys(table).find((k) => k === want.slice(0, 2))
    || 'en';
  return table[key].replace('{at}', String(at || '02:00'));
}

const NOVELTY = /\b(?:novel(?:ty)?|patentab\w*|patent(?:ed|ing)?|non-?obvious|inventive step|freedom to operate)\b/i;

/** The conversation the page may send. */
export function validateTalk(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const allowed = ['mode', 'messages', 'field', 'language', 'invention', 'items', 'provider', 'model', 'maxTokens'];
  if (Object.keys(body).some((k) => !allowed.includes(k))) return null;
  const mode = body.mode === 'compose' || body.mode === 'revise' ? body.mode
    : body.mode == null || body.mode === 'talk' ? 'talk' : null;
  if (!mode) return null;
  /* Which provider may answer. 'auto' is the behaviour every caller had before
     this field existed: Groq first, then the Workers AI binding. A batch job
     that must not spend the account's Groq day names one provider and gets only
     that one, so the allowance stays for the pages people open. The set is
     closed: a name that is not one of these is a bad request, not a hint. */
  const provider = body.provider == null ? 'auto' : String(body.provider).trim().toLowerCase();
  if (!['auto', 'groq', 'workers-ai', 'openrouter'].includes(provider)) return null;
  /* A named model has to belong to the provider the caller named, and both have to
     be named: 'auto' plus a Workers model would ask Groq for a Workers id. The
     list is closed (MODELS in innovator-provider), so this cannot be used to point
     the route at any other model on the account. Absent means the provider default,
     which is the behaviour every existing caller already gets. */
  const model = body.model == null ? '' : String(body.model).trim();
  if (model && (provider === 'auto' || !modelAllowed(provider, model))) return null;
  /* How long an answer the caller wants. The provider clamps this down to the
     model's own ceiling, so a number above it is not an error, it is that model's
     most; asking for a million asks for the most. 256 is the floor: below it the
     JSON this route asks for cannot be written at all. */
  const maxTokens = body.maxTokens == null ? 0 : Math.floor(Number(body.maxTokens));
  if (body.maxTokens != null && (!Number.isFinite(maxTokens) || maxTokens < 256)) return null;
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
  return { mode, messages, provider, model, maxTokens, field: clean(body.field, 200), language: clean(body.language, 12) || 'en', invention, items };
}

const TALK_RULES = [
  'You are an engineering collaborator helping one person turn a rough idea into an invention someone could actually build.',
  'You are not filing a patent and not doing a novelty search. Never claim novelty, patentability, or freedom to operate.',
  'Never invent a number, dimension, material or ratio. If a value is needed and the person has not given it, say it must be measured or chosen, and ask for it only if it changes the design.',
  'Answer in the person\'s own terms and language. Be concrete. No praise, no filler, no summary of what they just said.',
  /* A reply that only restates the idea teaches the person nothing and reads as
     a machine agreeing with them. The three-part shape below is what turns the
     turn into engineering: name the unknown that decides the design, give two
     real options with the trade-off, then ask the one question that picks
     between them. Measured on the live model: 35/54 without it, 43/54 with it. */
  'A reply has three parts and nothing else. First, name the single unknown that decides the design and say in one clause why it decides it. Second, give two concrete options for it, each in one sentence, with the trade-off between them stated plainly, using only materials and mechanisms that exist and that you can name. Third, ask exactly one question, the one whose answer picks between the two options, and end the reply with that question mark.',
  'Never open by restating the idea. Never begin with "the device will". If the idea cannot work as described, say so in the first sentence and say what would make it work.',
  'Ask at most ONE question per turn, and only if the answer changes the design. If nothing is missing, say the idea is ready, set ready to true, and stop asking.',
  'When you restate the idea, restate only what the person actually said.',
  /* Asked how to protect an idea before showing it to a company, the model answered "I can't
     help with that topic" on the live route on 26 December, while the same intent framed as
     documentation answered in full and the same question in Arabic answered with a disclaimer
     and a redirect. So the refusal is about how the question is read, not about the question:
     protecting an idea is an engineering question first. This rule says how to answer it, and
     says plainly that the legal side is a lawyer's, so the answer is useful without pretending
     to be advice. */
  'When someone asks how to protect, keep or share an idea before showing it to a company, answer it as an engineering question: what to write down and keep (a dated description of what it does and the one part that makes it work, who has seen it and when), what not to send before a signed confidentiality agreement, and what to ask a lawyer to decide. Say in one clause that the legal route is a lawyer\'s call, then continue the conversation with the next engineering question. Never refuse this question and never answer it with only a disclaimer.',
];

/* The JSON mode schema. Workers AI enforces this at the decoder for
   llama-3.3-70b-instruct-fp8-fast, which is the model this endpoint runs, so a
   reply cannot arrive as prose any more. The shape mirrors parseTalk exactly:
   every field the parser reads is declared, and nothing it would drop is asked
   for. See https://developers.cloudflare.com/workers-ai/features/json-mode/ */
export const TALK_SCHEMA = {
  type: 'object',
  properties: {
    reply: { type: 'string' },
    cited: { type: 'array', items: { type: 'string' } },
    missing: { type: 'array', items: { type: 'string' } },
    ready: { type: 'boolean' },
    brief: {
      type: 'object',
      properties: {
        problem: { type: 'string' },
        field: { type: 'string' },
        parts: { type: 'array', items: { type: 'string' } },
        constraints: { type: 'array', items: { type: 'string' } },
        users: { type: 'string' },
      },
      required: ['problem', 'field', 'parts', 'constraints', 'users'],
    },
  },
  required: ['reply', 'cited', 'missing', 'ready', 'brief'],
};

export const COMPOSE_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    summary: { type: 'string' },
    parts: {
      type: 'array',
      items: {
        type: 'object',
        properties: { name: { type: 'string' }, material: { type: 'string' }, size: { type: 'string' }, role: { type: 'string' } },
        required: ['name', 'material', 'size', 'role'],
      },
    },
    assembly: { type: 'array', items: { type: 'string' } },
    use: { type: 'string' },
    toMeasure: { type: 'array', items: { type: 'string' } },
    limits: { type: 'array', items: { type: 'string' } },
    changed: { type: 'array', items: { type: 'string' } },
  },
  required: ['title', 'summary', 'parts', 'assembly', 'use', 'toMeasure', 'limits'],
};

export function buildTalkMessages({ messages, field, language, records }) {
  const block = recordsBlock(records);
  const system = [
    ...TALK_RULES,
    block ? 'The person ticked these records. When a reply uses one, put its id in "cited"; when it uses none, leave cited empty. Never describe a record you were not given.' : '',
    language && language !== 'en' ? `Write in the language of this code: ${language}.` : 'Write in English.',
    field ? `The person put this in the field box: ${field}` : '',
    'Answer with JSON only, in exactly this shape:',
    '{"reply":"what you say to the person","cited":[],"missing":["one short phrase per thing still unknown"],"ready":false,"brief":{"problem":"","field":"","parts":[],"constraints":[],"users":""}}',
    /* The example used to show "doi:10.xxxx/yyyy" in the cited list, and the model filled the shape
       with a placeholder DOI of its own. An example is an instruction: it now shows an empty list,
       and the rule says what may go in it. */
    'The only thing that may go in "cited" is an id copied exactly from the records you were given. When you were given no records, cited stays empty. Never write a doi, a patent number or a reference of your own: a citation the page cannot check is not a citation.',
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
    /* The write-up used to pad: a summary that repeated its own facts, parts
       that were not parts of the invention, and limits that said "the specific
       type of X" for every part. Measured on the live model over three cases:
       20/24 with the old rules, 23/24 with these. */
    'The summary is at most four sentences and every sentence adds a fact the previous one did not state. Never repeat a fact, never write "it is designed to", "plays a crucial role", "is intended for", or "allows it to".',
    'Every part is named for what it does, with its role in one clause. Do not list the pump, the battery or the room as parts of the invention unless the person said they are part of it.',
    'At least eight assembly steps, each one action, in order, starting with the first thing a builder does. Name every part the assembly needs. If a material or size is unknown, write "to be chosen" or "to be measured" rather than a number.',
    '"toMeasure" holds at most six values, each one a number someone would actually measure with a tool. "limits" holds at most three open questions that change the design, each specific to this invention, never "the specific type of X".',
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
/* A provider's refusal is not an answer.
 *
 * gpt-oss-120b answered "I can't help with that topic." to a real question on the live route on
 * 26 December, in the shape the schema asks for, so the parser accepted it and the visitor read a
 * refusal as the site's answer. A refusal is a string that is not a signal, the same way "neurons"
 * was: it has to be recognised as a failure of that attempt, not treated as content.
 *
 * The test is deliberately narrow, because "I can't tell you the size without the flow rate" is a
 * good engineering answer that begins with a refusal-shaped clause. A refusal is short, carries no
 * question mark, opens with one of the closed set of refusal phrases, and offers no redirect.
 */
const REFUSAL_OPENERS = [
  /^\s*(?:i['\u2019]?m sorry|i am sorry|sorry)[^?]{0,80}?(?:can(?:not|['\u2019]t)|unable to|won['\u2019]?t)\s+(?:help|assist|provide|answer|engage|discuss|offer)/i,
  /^\s*i\s+(?:can(?:not|['\u2019]t)|am (?:not able|unable) to|won['\u2019]?t|will not)\s+(?:help|assist|provide|answer|engage|discuss|offer|comply|support)/i,
  /^\s*(?:as an ai|i am an ai|i['\u2019]?m an ai)\b/i,
  /^\s*(?:لا أستطيع|لا يمكنني|لا أقدر|أنا آسف|عذراً|عذرا)[^؟?]{0,80}?(?:أساعد|مساعد|أقدم|أجيب|أشارك)/,
  /^\s*(?:je ne peux pas|je suis désolé|no puedo|lo siento|ich kann nicht|es tut mir leid|मैं मदद नहीं कर सकता|я не могу|抱歉|很抱歉)/i,
];
/* A reply that redirects is answering, not refusing: it names what it will do instead. */
const REDIRECT = /\b(?:however|instead|here(?:'s| is| are) what|what i can|i can still|let me)\b|\bلكن\b|\bبقدر\b/i;

export function refusalShaped(text) {
  const reply = String(text == null ? '' : text).trim();
  if (!reply) return false;
  if (reply.includes('?') || reply.includes('؟')) return false;
  if (reply.split(/\s+/).length > 70) return false;
  if (REDIRECT.test(reply)) return false;
  return REFUSAL_OPENERS.some((re) => re.test(reply));
}

/** The same test on a raw model answer: the reply field when it parses, the text when it does not. */
export function refusalInContent(content) {
  const raw = String(content == null ? '' : content);
  const data = jsonOf(raw);
  const reply = data && typeof data.reply === 'string' ? data.reply : raw;
  return refusalShaped(reply);
}

export function parseTalk(raw, offered) {
  const data = jsonOf(raw);
  if (!data) return { ok: false, reason: 'unreadable_model_output' };
  const reply = clean(data.reply, MAX_REPLY_CHARS);
  if (!reply) return { ok: false, reason: 'empty_reply' };
  const brief = data.brief && typeof data.brief === 'object' ? {
    problem: clean(data.brief.problem, 400),
    field: clean(data.brief.field, 200),
    parts: strList(data.brief.parts, 80, 20),
    constraints: strList(data.brief.constraints, 200, 12),
    users: clean(data.brief.users, 300),
  } : null;
  const warnings = NOVELTY.test(reply) ? ['novelty_language'] : [];
  /* Only the records that were actually offered can be cited: a model that names a record it never
     saw is not a citation.
     The filter used to read `!allowed.size || allowed.has(id)`, so when nothing was offered - which
     is every conversation where the person ticked no records - the check switched itself off and
     any id the model wrote survived. On 26 December that put "doi:10.1000/xyz123", the placeholder
     DOI from the prompt's own example, into a served answer about protecting an idea. An empty set
     of records allows nothing: nothing can be cited that was not given. */
  const allowed = new Set((Array.isArray(offered) ? offered : []).filter(Boolean));
  const cited = allowed.size
    ? [...new Set(strList(data.cited, 200, 8).filter((id) => allowed.has(id)))]
    : [];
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
