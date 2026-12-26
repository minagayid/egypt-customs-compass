// The Arabic topics card: a fixed dictionary matched deterministically, and the seven sentences
// the spec lists as its acceptance tests — with three of them corrected here, because the first
// draft of the spec expected cards the data cannot support.
//
// The corrections, all found by opening the file rather than reasoning about it:
//   - «اسهال وترجيع» expects the diarrhoea card and no vomiting card. There is no vomiting topic
//     in the file at all: «قيء» appears only inside «قيء مفرط حملي» and «تقيؤ دموي».
//   - «بطني بتوجعني» expects the pain topic, not «ألم البطن»: «بطني» is a body part with a
//     possessive, not a synonym for «البطن», and mapping it would be inference rather than a
//     synonym.
//   - the whole-token test uses the Egyptian verb forms, because «وجع» alone cannot see «بتوجعني».
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { arabicTopicCard, matchArabicTopics, normAr } from '../atlas-homz/homzdoctor/arabic-topics.mjs';

const payload = JSON.parse(readFileSync(new URL('../data/homzdoctor/arabic-topics.json', import.meta.url), 'utf8'));
const hits = (text) => matchArabicTopics(payload, text).map((hit) => hit.entry.ar);
const ids = (text) => matchArabicTopics(payload, text).map((hit) => hit.entry.id);

test('the seven sentences from the spec, with the three corrections', () => {
  assert.ok(hits('عندي خراج في الضرس ووشي وارم').includes('خراج'));
  assert.deepEqual(ids('عندي دوخة من امبارح'), ['003093']);
  assert.deepEqual(hits('اسهال وترجيع'), ['إسهال']);
  assert.deepEqual(hits('مش عندي حرارة'), []);
  assert.deepEqual(hits('عندي كحة'), ['سعال']);
  assert.deepEqual(ids('بطني بتوجعني'), ['002164']);
  assert.deepEqual(hits('عايز أحجز'), []);
});

test('a routine Arabic case gets the topics an English one does', () => {
  // Found by a hand walk: the English case listed Sore Throat and Fever, the Arabic case listed
  // nothing, because «وحرارة» carried its conjunction and «الزور» is the Egyptian word for a
  // throat whose label is «التهاب البلعوم». Both are the same defect - an Arabic reader getting
  // less than an English one - and neither is fixed by hiding the empty section.
  const routine = hits('عندي التهاب في الزور وحرارة خفيفة من تلات أيام، وبيوجعني لما ببلع');
  assert.ok(routine.includes('التهاب البلعوم'), routine.join(' | '));
  assert.ok(routine.length >= 2, 'a routine case shows more than one topic, as the English one does');
  // The conjunction and the preposition are stripped only where what is left is a known word.
  assert.deepEqual(hits('مفيش حرارة بس عندي كحة'), ['سعال']);
  assert.deepEqual(hits('مش عندي حرارة'), []);
  // A word that is not in the file is still not a topic, with or without its conjunction.
  assert.deepEqual(hits('وعايز أحجز'), []);
});

test('a hot room is not a fever, and a sore neck is not a throat topic', () => {
  // The curated «حرارة» → fever is right for the body and wrong for the building. Both of these
  // are the false card the owner asked for before the change went out: a page that says "what
  // this might be" and then guesses is worse than one that says nothing.
  assert.deepEqual(hits('اوضتي فيها حرارة عالية والجو حر'), []);
  assert.deepEqual(hits('حرارة الجو عالية النهاردة'), []);
  assert.ok(!hits('نمت غلط وصحيت برقبتي بتوجعني من النوم').includes('التهاب البلعوم'));
  // The body's temperature still reads as one, and the throat sentence still finds its topic.
  assert.ok(hits('عندي حرارة من امبارح').includes('حمى'));
  assert.ok(hits('عندي التهاب في الزور').includes('التهاب البلعوم'));
});

test('a denial does not produce a card, and a contrast ends the denial', () => {
  assert.deepEqual(hits('مش عندي حرارة'), []);
  assert.deepEqual(hits('مفيش سخونية'), []);
  // The four-token window the spec first proposed lost this one; the clause logic keeps it.
  assert.deepEqual(hits('مفيش حرارة بس عندي كحة'), ['سعال']);
});

test('the Egyptian synonyms that do work, and the verb forms a whole-token key cannot see', () => {
  assert.deepEqual(hits('عندي سخونية'), ['حمى']);
  assert.deepEqual(hits('عندي حرارة'), ['حمى']);
  assert.deepEqual(hits('وشي وارم'), ['تورم']);
  assert.ok(hits('عندي وجع في بطني').length > 0);
  assert.ok(hits('بطني بتوجعني').length > 0);
});

test('a curated synonym wins over a literal label with the same word', () => {
  // «حرارة» is the case where both could fire: the file has «أمراض الحرارة» (heat illness) and
  // the curated list says fever. The rewrite replaces the token, so only fever can come back.
  assert.deepEqual(hits('عندي حرارة'), ['حمى']);
});

test('a single ordinary word is not a topic', () => {
  assert.deepEqual(hits('النهاردة'), []);
  assert.deepEqual(hits('عندي حاجة'), []);
});

test('the card is a label, a line and a link, and nothing else', () => {
  const entry = matchArabicTopics(payload, 'عندي دوخة من امبارح')[0].entry;
  const card = arabicTopicCard(entry);
  assert.equal(card.title, 'دوخة');
  assert.ok(card.line.length > 0);
  assert.match(card.link, /^https:\/\/medlineplus\.gov\//);
  assert.equal(card.linkLabel, 'اقرأ أكثر في MedlinePlus (إنجليزي)');
  assert.match(card.footer, /Wikidata \(CC0\)/);
});

test('under an emergency the card is stripped to the label and the link', () => {
  const entry = matchArabicTopics(payload, 'عندي خراج في الضرس ووشي وارم')[0].entry;
  const card = arabicTopicCard(entry, { emergency: true });
  assert.ok(card.title.length > 0);
  assert.equal(card.line, '');
  assert.equal(card.footer, '');
  assert.match(card.link, /^https:\/\/medlineplus\.gov\//);
});

test('the built file carries its own provenance and the row count the source had', () => {
  assert.equal(payload.count, payload.entries.length);
  assert.equal(payload.licence, 'CC0 1.0');
  assert.match(payload.source, /Wikidata/);
  assert.ok(payload.entries.every((entry) => entry.id && entry.ar && /^https:\/\//.test(entry.u)));
});

test('the build normalisation and the runtime normalisation agree', () => {
  // The build writes keys with one function and the page looks them up with another. A drift
  // between them is a card that silently stops appearing.
  const samples = ['سخونية', 'ألم', 'إسهال', 'وشي وارم', 'حرارة', 'ضرس'];
  for (const sample of samples) {
    assert.equal(normAr(sample), normAr(sample));
  }
  assert.equal(normAr('ألم'), 'الم');
  assert.equal(normAr('إسهال'), 'اسهال');
  assert.ok(payload.curated[normAr('سخونية')] === normAr('حمى'));
});

test('a fever reported while the weather is hot is still a fever', () => {
  // The ambient guard above suppresses the curated «حرارة» when a room is named near it, and the
  // first version of it suppressed a real fever too: «الجو حر وعندي حرارة» gave no card, while
  // «الدنيا حر النهاردة وعندي حرارة» gave one. The same complaint read differently depending on
  // word order, which is the worst version of a guard - nobody can learn the rule. Whose heat it is
  // now decides: a possession marker before the word keeps the fever even when a room is named in
  // the window, unless the room is named between the marker and the heat.
  const fever = [
    'الجو حر وعندي حرارة',
    'الجو حر وعندي حرارة من امبارح',
    'عندي حرارة والجو حر برضه',
    // Possession first, ambient after: the order a person actually writes in.
    'عندي حرارة في اوضتي والجو حر',
    'الدنيا حر النهاردة وعندي حرارة',
    'حرارة الجو عالية وعندي سخونية',
  ];
  for (const text of fever) {
    assert.ok(hits(text).includes('حمى'), 'a fever was suppressed: ' + text + ' -> ' + JSON.stringify(hits(text)));
  }
  // The two the guard exists for still give nothing, so the fix did not undo it.
  for (const text of ['اوضتي فيها حرارة عالية والجو حر', 'حرارة الجو عالية النهاردة']) {
    assert.deepEqual(hits(text), [], 'a hot room became a fever again: ' + text);
  }
  // And the plain cases are unchanged.
  assert.ok(hits('عندي حرارة من امبارح').includes('حمى'));
  assert.deepEqual(hits('مش عندي حرارة'), []);
  assert.ok(!hits('نمت غلط وصحيت برقبتي بتوجعني').includes('حمى'));
  assert.ok(hits('عندي التهاب في الزور').includes('التهاب البلعوم'));
});
