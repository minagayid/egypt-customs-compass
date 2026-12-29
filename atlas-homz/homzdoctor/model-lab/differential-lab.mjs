'use strict';
/* The differential, ranked in the visitor's own tab.
 *
 * The artefact beside this file is the trained model's counts, and the ranking below is the same
 * arithmetic scripts/measure-in-page.mjs scored on 134,529 held-out rows - top-1 0.9714, top-3
 * 0.9997 - so the number printed on this page and the number in the report come from one code path.
 *
 * What this page does not do: turn typed sentences into evidence. The dataset's evidence vocabulary
 * is 527 opaque codes (E_45, E_204_@_V_10) and the repository has no map from words to codes, so the
 * ranking is driven by a fictional case's own evidence set. Typed notes still go through the red-flag
 * screen, which does read English and Arabic, and that screen owns the band the page would show.
 * A ranking never lowers that band: the model makes no urgency claim, so its band is routine and
 * combineWithFloor can only raise it.
 */
import { parseModel, rank, combineWithFloor } from '../../../lib/homz/browser-model.mjs';
import { screen } from '../redflags.mjs';
import { matchEvidence, nextQuestions } from '../../../lib/homz/evidence-lexicon.mjs';

/* Relative to this module, not to the document: a locale page sits one directory deeper and would
   otherwise ask its own folder for the artefact, which only the base page carries. */
const MODEL_URL = new URL('./differential.json', import.meta.url);

/* Three fictional cases, each a row of the synthetic DDXPlus release. Sex, age decade and evidence
   codes only - the recorded condition is kept to say afterwards where the model put it, never as
   input. */
const CASES = [
  { id: 'a', sex: 'F', decade: 2, codes: ['E_38', 'E_52', 'E_65', 'E_84', 'E_176', 'E_204_@_V_10'], gold: 'Myasthenia gravis' },
  { id: 'b', sex: 'F', decade: 4, codes: ['E_66', 'E_168', 'E_172', 'E_180', 'E_204_@_V_10', 'E_205'], gold: 'Acute dystonic reactions' },
  { id: 'c', sex: 'M', decade: 8, codes: ['E_20', 'E_45', 'E_47', 'E_66', 'E_77', 'E_118', 'E_201', 'E_204_@_V_10'], gold: 'Bronchiectasis' },
];

const TEXT = {
  en: {
    loading: 'Loading the model…',
    ready: 'Model ready.',
    failed: 'The model did not load, so nothing is ranked.',
    caseLabel: 'Fictional case',
    evidence: 'Evidence codes in this case',
    notes: 'Symptom notes to screen (optional, English or Arabic)',
    run: 'Rank conditions',
    top: 'Ranked conditions',
    recorded: 'The case’s recorded condition',
    at: 'ranked',
    absent: 'not in the top five',
    band: 'Red-flag band this page would show',
    none: 'no notes typed, so no screening ran',
    noFreeText: 'the fixed cases carry no free text, so no red-flag screening runs on this page',
    unreadable: 'the notes could not be read by the pattern list, so no band is claimed',
    contract: 'The ranking contributes no band of its own, so the band above is the floor.',
    accuracy: 'Measured in this same code path: top-1 0.9714 over 134,529 held-out rows, top-3 0.9997.',
    codes: 'codes',
    yourWords: 'Evidence from your words',
    nothingMatched: 'Your words named no symptom this model has a code for.',
    scoredZero: 'Scored denials (the six scale zeros this dataset records as answers)',
    deniedLine: 'Shown, not scored',
    deniedNote: 'this dataset records no denial for this code, so it is shown and not scored',
    unmatchedLine: 'Words this lexicon does not know',
    nextQuestions: 'Worth answering next',
    steep: 'These cases carry fewer evidences than a full record, which leaves the posterior steep; the bounds say so rather than printing certainty.',
  },
  ar: {
    loading: 'جارٍ تحميل النموذج…',
    ready: 'النموذج جاهز.',
    failed: 'لم يتم تحميل النموذج، فلا ترتيب.',
    caseLabel: 'حالة وهمية',
    evidence: 'رموز الأدلة في هذه الحالة',
    notes: 'ملاحظات الأعراض للفحص (اختياري، عربي أو إنجليزي)',
    run: 'رتّب الحالات المحتملة',
    top: 'الحالات المحتملة',
    recorded: 'الحالة المسجّلة لهذا المثال',
    at: 'في المرتبة',
    absent: 'ليست ضمن الخمس الأولى',
    band: 'درجة الخطورة التي ستعرضها الصفحة',
    none: 'لا ملاحظات مكتوبة، فلا فحص',
    noFreeText: 'الحالات الثابتة لا تحمل نصاً حراً، فلا يجري فحص درجات الخطورة على هذه الصفحة',
    unreadable: 'لم تُقرأ الملاحظات، فلا درجة',
    contract: 'الترتيب لا يضيف درجة خاصة به، فالدرجة أعلاه هي الحد الأدنى.',
    accuracy: 'مقيس بنفس هذا المسار: 0.9714 في المرتبة الأولى على 134,529 صفاً، و0.9997 في الثلاث الأولى.',
    codes: 'رمزاً',
    yourWords: 'أدلة من كلماتك',
    nothingMatched: 'لم تسمِّ كلماتك عرضاً له رمز في هذا النموذج.',
    scoredZero: 'نفي محتسب (أصفار المقاييس الستة التي تسجّلها هذه البيانات كإجابة)',
    deniedLine: 'يُعرض ولا يُحتسب',
    deniedNote: 'هذه البيانات لا تسجّل نفياً لهذا الرمز، فيُعرض ولا يُحتسب',
    unmatchedLine: 'كلمات لا يعرفها هذا المعجم',
    nextQuestions: 'يستحق الإجابة تالياً',
    steep: 'هذه الأمثلة تحمل أدلة أقل من سجل كامل، فيصبح التوزيع حاداً؛ والحدود المكتوبة تقول ذلك بدل ادّعاء اليقين.',
  },
};

const lang = (document.documentElement.lang || 'en').toLowerCase().startsWith('ar') ? 'ar' : 'en';
const t = TEXT[lang];

const caseSelect = document.getElementById('dx-case');
const evidenceBox = document.getElementById('dx-evidence');
/* The typed path is off wherever this element is absent, which is every built page: a notes field on a
   public surface invites a real person's symptoms, and HomzDoctor cannot accept those until isolation,
   a reviewing doctor and the legal review exist. The code below still runs on a page that has the
   field, which is how it was measured and how the fixed cases are tested. */
const TYPED_NOTES = document.getElementById('dx-notes');
const runButton = document.getElementById('dx-run');
const statusLine = document.getElementById('dx-status');
const resultBox = document.getElementById('dx-result');

let model = null;

function caseLabel(entry) {
  if (entry.id === 'none') return lang === 'ar' ? 'بدون حالة — كلماتك وحدها (أنثى، الأربعينات)' : 'No case - your words only (F, 40s)';
  return `${t.caseLabel} ${entry.id.toUpperCase()} · ${entry.sex}, ${entry.decade}0s`;
}

function populate() {
  for (const entry of CASES) {
    const option = document.createElement('option');
    option.value = entry.id;
    option.textContent = caseLabel(entry);
    caseSelect.append(option);
  }
  caseSelect.value = CASES[0].id;
  showCase();
}

function current() {
  return CASES.find((entry) => entry.id === caseSelect.value) || CASES[0];
}

function showCase() {
  const entry = current();
  evidenceBox.textContent = `${entry.codes.length} ${t.codes}: ${entry.codes.join(' ')}`;
  resultBox.replaceChildren();
}

/* The screen reads age bands, not decades. A decade below 1 is an infant, 1 is a child, 7 and above
   is the 65+ band the rules use; everything else is adult. */
function ageBand(decade) {
  if (decade <= 0) return '0-1';
  if (decade === 1) return '2-11';
  if (decade >= 7) return '65+';
  return '18-64';
}

function rankCase() {
  const entry = current();
  const notes = TYPED_NOTES ? TYPED_NOTES.value.trim() : '';
  const matched = notes ? matchEvidence(notes) : { present: [], denied: [], characters: [], values: [], scoredDenials: [], codes: [], unmatched: [] };
  const typed = matched.codes;
  const codes = [entry.sex === 'M' ? 'SEX_M' : 'SEX_F', `AGEB_${entry.decade}`, ...entry.codes, ...typed];
  const { ranked, reported } = rank(model, codes, { top: 5 });

  /* Six evidences leave the posterior steep enough that one decimal prints 100.0% beside 0.0%, which
     reads as certainty the model does not have. Above 99.9 the row says so as a bound, below 0.1 the
     same, and the bar is clamped to the same bound so no row looks like a full bar it did not earn. */
  const show = (p) => {
    if (p >= 0.999) return '>99.9';
    if (p < 0.001) return '<0.1';
    return (p * 100).toFixed(1);
  };

  const list = document.createElement('ol');
  list.className = 'dx-list';
  for (const row of ranked) {
    const item = document.createElement('li');
    const pct = show(row.p);
    const width = Math.max(0, Math.min(100, row.p * 100));
    item.innerHTML = `<span class="dx-bar" style="width:${width}%"></span><span class="dx-p">${pct}%</span> <span class="dx-name"></span>`;
    item.querySelector('.dx-name').textContent = row.label;
    list.append(item);
  }

  const recorded = document.createElement('p');
  recorded.className = 'dx-meta';
  if (entry.gold) {
    const place = ranked.findIndex((row) => row.id === entry.gold);
    recorded.textContent = place >= 0
      ? `${t.recorded}: ${entry.gold} — ${t.at} ${place + 1}.`
      : `${t.recorded}: ${entry.gold} — ${t.absent}.`;
  } else {
    recorded.textContent = '';
  }

  const typedLine = document.createElement('p');
  typedLine.className = 'dx-meta';
  if (!notes) {
    typedLine.textContent = '';
  } else if (typed.length === 0) {
    typedLine.textContent = `${t.yourWords}: ${t.nothingMatched}`;
  } else {
    const named = [...matched.present, ...matched.characters, ...(matched.values || [])].map((row) => `${row.code} (${row.phrase})`);
    typedLine.textContent = `${t.yourWords}: ${named.join(', ')}.`;
  }

  const scoredLine = document.createElement('p');
  scoredLine.className = 'dx-meta';
  scoredLine.textContent = matched.scoredDenials.length
    ? `${t.scoredZero}: ${matched.scoredDenials.map((row) => `${row.code} (${row.phrase})`).join(', ')}.`
    : '';

  const deniedLine = document.createElement('p');
  deniedLine.className = 'dx-meta';
  deniedLine.textContent = matched.denied.length
    ? `${t.deniedLine}: ${matched.denied.map((row) => `${row.code} (${row.phrase})`).join(', ')} - ${t.deniedNote}.`
    : '';

  const unmatchedLine = document.createElement('p');
  unmatchedLine.className = 'dx-meta';
  unmatchedLine.textContent = notes && matched.unmatched.length
    ? `${t.unmatchedLine}: ${matched.unmatched.join(' ')}.`
    : '';

  const questions = nextQuestions(model, codes, { leaders: ranked.map((row) => row.id), k: 3, lang });
  const questionsBlock = document.createElement('div');
  if (questions.length) {
    const heading = document.createElement('p');
    heading.className = 'dx-meta';
    heading.textContent = `${t.nextQuestions}:`;
    const list2 = document.createElement('ul');
    list2.className = 'dx-questions';
    for (const row of questions) {
      const item = document.createElement('li');
      /* Arabic first on an Arabic page, with the release's English beside it: the Arabic copy is ours
         and the English is what the dataset says, so a reader can see both. */
      item.textContent = lang === 'ar' && row.question_ar
        ? `${row.question_ar} [${row.code}] — ${row.question}`
        : `${row.question} [${row.code}]`;
      list2.append(item);
    }
    questionsBlock.append(heading, list2);
  }

  const bandLine = document.createElement('p');
  bandLine.className = 'dx-meta';
  if (!notes) {
    bandLine.textContent = `${t.band}: ${TYPED_NOTES ? t.none : t.noFreeText}.`;
  } else {
    const result = screen(notes, { age: ageBand(entry.decade) });
    const floor = result.screened ? result.level : null;
    if (floor) {
      bandLine.textContent = `${t.band}: ${combineWithFloor('routine', floor)} (${result.matches.length} rule matches). ${t.contract}`;
    } else {
      bandLine.textContent = `${t.band}: ${t.unreadable}.`;
    }
  }

  const accuracy = document.createElement('p');
  accuracy.className = 'dx-meta';
  accuracy.textContent = `${t.accuracy} ${reported} ${t.codes}.`;

  const steep = document.createElement('p');
  steep.className = 'dx-meta';
  steep.textContent = reported < 12 ? t.steep : '';

  resultBox.replaceChildren(list, recorded, typedLine, scoredLine, deniedLine, unmatchedLine, bandLine, questionsBlock, accuracy, steep);
}

caseSelect.addEventListener('change', showCase);
runButton.addEventListener('click', () => {
  if (!model) return;
  rankCase();
  statusLine.textContent = t.ready;
});

fetch(MODEL_URL)
  .then((response) => {
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  })
  .then((raw) => {
    model = parseModel(raw);
    populate();
    runButton.disabled = false;
    statusLine.textContent = t.ready;
  })
  .catch(() => {
    statusLine.textContent = t.failed;
    runButton.disabled = true;
  });
