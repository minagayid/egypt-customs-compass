// The public page's whole product: symptoms in, the tests and imaging this case needs out.
//
// This module has no word for a diagnosis. It returns tests, reasons and sources, and there is no
// code path here that can write a condition name - the differential lives in the clinic product,
// where a signed-in clinician enters results and a reviewer sees the impression before a patient
// does. That is a structural gate, not a promise: a public surface cannot print what this module
// cannot produce, so the defect that put "Head and Neck Cancer" on a headache cannot come back
// through a wording change, a matcher change, or a helpful patch next month.
//
// Every rule carries its source and the date it was read. A rule without one does not go in the
// table: the card this replaces measured nothing, and a rule nobody can cite is the same thing
// wearing a citation.

export const RULES = [
  {
    id: 'sore-throat',
    // What the description has to contain for this rule to apply. Plain words a person types.
    any: ['sore throat', 'throat', 'swallow', 'tonsil', 'angina'],
    items: [
      {
        id: 'throat-swab',
        name_en: 'Throat swab (rapid strep test, or culture if the rapid test is not available)',
        name_ar: 'مسحة الزور (اختبار سريع للستربتوكوكس، أو مزرعة لو الاختبار السريع مش متاح)',
        why_en: 'A sore throat is usually viral, and a swab is how the bacterial ones are told apart. The FeverPAIN or Centor score is what decides whether it is worth taking: FeverPAIN 0-1 or Centor 0-2 means an antibiotic is unlikely to help, FeverPAIN 2-3 means it may, FeverPAIN 4-5 or Centor 3-4 means it is most likely to.',
        why_ar: 'التهاب الزور في الغالب فيروسي، والمسحة هي اللي بتفرّق البكتيري. اللي بيحدد إذا كانت تستاهل تتاخد هو نتيجة FeverPAIN أو Centor: FeverPAIN من 0 لـ1 أو Centor من 0 لـ2 يعني المضاد الحيوي مش هيفيد غالبًا، وFeverPAIN 2-3 يعني ممكن، وFeverPAIN 4-5 أو Centor 3-4 يعني الأرجح إنه يفيد.',
        changes_en: 'A positive swab is what makes an antibiotic the right treatment; a negative one means the sore throat is treated for comfort only.',
        changes_ar: 'المسحة الموجبة هي اللي بتخلي المضاد الحيوي هو العلاج الصح؛ والسلبية معناها إن الالتهاب بيتعالج لتخفيف الأعراض بس.',
        source: 'NICE NG84, Sore throat (acute): antimicrobial prescribing, recommendation 1.1.3 and the score bands under it',
        source_url: 'https://www.nice.org.uk/guidance/ng84/chapter/recommendations',
        source_date: 'read 2026-12-26',
      },
    ],
  },
  {
    id: 'headache',
    any: ['headache', 'head hurts', 'head pain', 'migraine', 'صداع'],
    items: [],
    none_en: 'No test is needed for this description on its own. NICE is explicit that people with a headache are not sent for imaging just to be reassured, and an imaging request without a specific finding to look for finds harmless things that then need chasing. What changes this is a red flag - a sudden worst-ever headache, fever with a stiff neck, weakness, confusion, a headache that started after a head injury, or a new headache over 50 - and those are handled by the warning check above, not by this list.',
    none_ar: 'مفيش تحليل مطلوب للوصف ده لوحده. NICE صريحة إن اللي عنده صداع مش بيتبعت لأشعة لمجرد الطمأنة، وطلب الأشعة من غير علامة محددة بيدوّر على حاجات بسيطة بتفتح باب لفحوصات ملهاش لازمة. اللي بيغيّر ده هو علامة إنذار - صداع مفاجئ أشد ما حصل، أو حرارة مع تيبس في الرقبة، أو ضعف، أو تشوّش، أو صداع بدأ بعد إصابة في الراس، أو صداع جديد بعد سن الخمسين - والعلامات دي بيعالجها فحص الإنذار فوق، مش القايمة دي.',
    source: 'NICE CG150, Headaches in over 12s, recommendation not to refer for neuroimaging solely for reassurance (2012)',
    source_url: 'https://www.nice.org.uk/guidance/cg150/chapter/Recommendations',
    source_date: 'read 2026-12-26',
  },
];

export const LIMITS = {
  en: 'This page cannot examine you, cannot read a test result, and cannot tell you what you have. It can tell you which tests this description usually needs and why. A clinician decides the rest.',
  ar: 'الصفحة دي ما تقدرش تكشف عليك، ولا تقرا نتيجة تحليل، ولا تقولك عندك إيه. هي بتقولك التحاليل اللي الوصف ده بيحتاجها عادةً وليه. والقرار الباقي للدكتور.',
};

/* When no rule covers the description, the card says so in the same three beats as the limits line
   below: no rule for this, still cannot examine or name anything, and a clinician decides what
   comes next. No apology, and no hint that a rule is on its way - a person reading this should not
   feel they are watching the page being built. */
export const NO_RULE = {
  en: 'This page has no rule for this description, so it lists no tests for it. It cannot examine you, cannot read a test result, and cannot tell you what you have. A clinician decides what to do next.',
  ar: 'الصفحة دي مفيش عندها قاعدة بتنطبق على الوصف ده، فمفيش تحاليل مكتوبة هنا. وهي ما تقدرش تكشف عليك، ولا تقرا نتيجة تحليل، ولا تقولك عندك إيه. والقرار في اللي بعده للدكتور.',
};

const has = (text, words) => {
  const t = String(text || '').toLowerCase();
  return words.some((w) => t.includes(String(w).toLowerCase()));
};

/** The plan for a description: which rules apply, what they ask for, and what this page cannot do. */
export function planFor(intake = {}) {
  const story = intake.story || '';
  if (String(story).trim().length < 3) return { matched: [], items: [], none: [], limits: LIMITS, empty: true };
  if (intake.emergency) return { matched: [], items: [], none: [], limits: LIMITS, emergency: true };
  const matched = RULES.filter((rule) => has(story, rule.any));
  const items = matched.flatMap((rule) => rule.items.map((item) => ({ ...item, rule: rule.id })));
  const none = matched.filter((rule) => !rule.items.length).map((rule) => ({ rule: rule.id, en: rule.none_en, ar: rule.none_ar, source: rule.source, source_url: rule.source_url, source_date: rule.source_date }));
  return { matched: matched.map((r) => r.id), items, none, limits: LIMITS, empty: false };
}

const esc = (v) => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The card: what this needs, why, what it would change, and what this page cannot do. */
export function planHtml(plan, lang = 'en') {
  const ar = lang === 'ar';
  if (!plan || plan.empty) return '';
  if (plan.emergency) {
    return `<p class="hd-read-head">${esc(ar ? 'فحص الإنذار لقى علامة طوارئ' : 'The warning check found an emergency sign')}</p>`
      + `<p class="sub">${esc(ar ? 'اتصل بالإسعاف أو روح أقرب استقبال طوارئ دلوقتي. ما تستناش.' : 'Call the emergency number or go to the nearest emergency department now. Do not wait.')}</p>`;
  }
  const head = ar ? 'اللي الحالة دي محتاجاه قبل أي إجابة' : 'What this needs before an answer';
  if (!plan.items.length && !plan.none.length) {
    return `<p class="hd-read-head">${esc(head)}</p><p class="sub">${esc(ar ? NO_RULE.ar : NO_RULE.en)}</p>`;
  }
  const rows = plan.items.map((item) => `<li><strong>${esc(ar ? item.name_ar : item.name_en)}</strong>`
    + `<div class="sub">${esc(ar ? item.why_ar : item.why_en)}</div>`
    + `<div class="sub">${esc(ar ? item.changes_ar : item.changes_en)}</div>`
    + `<div class="sub"><a href="${esc(item.source_url)}" target="_blank" rel="noopener noreferrer">${esc(item.source)}</a> · ${esc(item.source_date)}</div></li>`).join('');
  const noneRows = plan.none.map((n) => `<li><strong>${esc(ar ? 'مفيش تحليل مطلوب من الوصف ده' : 'No test is asked for by this description')}</strong>`
    + `<div class="sub">${esc(ar ? n.ar : n.en)}</div>`
    + `<div class="sub"><a href="${esc(n.source_url)}" target="_blank" rel="noopener noreferrer">${esc(n.source)}</a> · ${esc(n.source_date)}</div></li>`).join('');
  return `<p class="hd-read-head">${esc(head)}</p><ul class="hd-read-list">${rows}${noneRows}</ul>`
    + `<p class="sub">${esc(ar ? plan.limits.ar : plan.limits.en)}</p>`;
}
