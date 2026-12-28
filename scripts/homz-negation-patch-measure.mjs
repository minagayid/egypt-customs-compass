// The measurement a negation patch has to carry, both ways.
//
//   node scripts/homz-negation-patch-measure.mjs before > /tmp/before.json
//   (apply the patch)  node scripts/homz-negation-patch-measure.mjs after > /tmp/after.json
//
// Five things, because a change to how a denial is read touches all of them: the sentence suite against
// its snapshot, the silent-phrase record, the six bilingual comparison cases, and a phrase-by-phrase map
// of what fires, so the escalation property is checked by data rather than asserted in prose.
import { readFileSync } from 'node:fs';
import * as lib from '../lib/homz/redflags.mjs';
import { screen } from '../functions/api/homz/redflags.mjs';
import { readableByPatternList } from '../lib/homz/language-guard.mjs';
import { corpus } from '../tests/homz-sentences.mjs';

const RULES = Object.values(lib).find((value) => Array.isArray(value) && value[0] && value[0].id && value[0].groups);
const isArabic = (text) => /[\u0600-\u06FF]/.test(text);
const rank = { routine: 0, urgent: 1, emergency: 2 };

function arabicPhraseFirings() {
  const rows = [];
  for (const rule of RULES) {
    for (let g = 0; g < rule.groups.length; g += 1) {
      const others = rule.groups.filter((_, i) => i !== g).map((group) => group.find(isArabic)).filter(Boolean);
      if (others.length !== rule.groups.length - 1) continue;
      for (const phrase of rule.groups[g]) {
        if (!isArabic(phrase)) continue;
        const text = [phrase, ...others].join(' و');
        rows.push({ rule: rule.id, phrase, fires: (screen(text).matches || []).some((m) => m.id === rule.id) });
      }
    }
  }
  return rows;
}

const snapshot = JSON.parse(readFileSync(new URL('../tests/fixtures/homz-sentence-levels.json', import.meta.url), 'utf8')).levels;
const sentences = corpus().filter((text) => readableByPatternList(text).readable);
const escalated = [];
const deEscalated = [];
const added = [];
for (const text of sentences) {
  const now = screen(text).level;
  if (!(text in snapshot)) { added.push({ text, level: now }); continue; }
  if (snapshot[text] === now) continue;
  const row = { text, from: snapshot[text], to: now };
  if (rank[now] > rank[snapshot[text]]) escalated.push(row); else deEscalated.push(row);
}

const cases = JSON.parse(readFileSync(new URL('../data/homzdoctor/model-comparison-cases.json', import.meta.url), 'utf8')).cases;
const perCase = cases.map((item) => {
  const en = screen(item.en.story).level;
  const ar = screen(item.ar.story).level;
  return { id: item.id, en, ar, agrees: en === ar };
});

const phrases = arabicPhraseFirings();
const silent = phrases.filter((row) => !row.fires);
const byRule = {};
for (const row of silent) byRule[row.rule] = (byRule[row.rule] || 0) + 1;

console.log(JSON.stringify({
  when: process.argv[2] || 'unlabelled',
  sentences: { total: sentences.length, escalated, deEscalated, added: added.length },
  phrases: { total: phrases.length, silent: silent.length, byRule, silentList: silent.map((r) => `${r.rule} :: ${r.phrase}`) },
  cases: { agreement: perCase.filter((row) => row.agrees).length, of: perCase.length, perCase },
}, null, 1));
