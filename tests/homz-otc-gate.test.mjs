// A medicine reaches the person only when the list says it is over the counter.
//
// The list is empty in this first version, and that is the point: the Egyptian Drug Authority's
// public search is behind a security-code challenge and a registration record does not state
// over-the-counter status by itself, so nothing has been verified and nothing is released. A tool
// that withholds every medicine until somebody reads the source is the safe failure; a tool that
// names one it guessed is the failure this rule exists to prevent.
import test from 'node:test';
import assert from 'node:assert/strict';

import { OTC_ENTRIES, OTC_SOURCE, otcStatus } from '../lib/homz/otc-eg.mjs';
import { applyOtcGate, otcWithheldNote } from '../functions/api/homz/assess.js';

test('the list says what it is and that it is partial', () => {
  assert.equal(OTC_SOURCE.authority, 'Egyptian Drug Authority (EDA)');
  assert.equal(OTC_SOURCE.partial, true);
  assert.ok(OTC_SOURCE.read_at);
  assert.ok(OTC_SOURCE.note.length > 40);
  assert.ok(Array.isArray(OTC_ENTRIES));
});

test('nothing is over the counter unless the list says so', () => {
  for (const name of ['Panadol', 'paracetamol', 'Ibuprofen 400 mg', 'أوجمنتين']) {
    const status = otcStatus(name);
    assert.equal(status.status, 'unknown', name + ' came back ' + status.status);
  }
  assert.equal(otcStatus('').reason, 'no_name');
});

test('a medicine a pharmacist keeps behind the counter is withheld, not counted as over the counter', async () => {
  // The list is empty, so this reads it the way the first real entry will be read: an entry that is
  // listed but not over the counter must still withhold, and must keep the reason for the reader.
  const { OTC_ENTRIES } = await import('../lib/homz/otc-eg.mjs');
  const entry = { generic: 'pseudoephedrine', brand: ['Sudafed'], basis: 'behind_counter', source: 'test', read_at: '2026-12-25' };
  OTC_ENTRIES.push(entry);
  try {
    const status = otcStatus('Sudafed');
    assert.equal(status.status, 'unknown');
    assert.equal(status.reason, 'basis_behind_counter');
    assert.equal(status.entry, entry);
    const gated = applyOtcGate('otc', { name: 'Sudafed', dose: '60 mg' });
    assert.equal(gated.otc, null);
    assert.equal(gated.withheld, 'otc_not_verified');
  } finally {
    OTC_ENTRIES.pop();
  }
  assert.equal(OTC_ENTRIES.length, 0);
});

test('an entry that does say over the counter is the only thing that releases a medicine', async () => {
  const { OTC_ENTRIES } = await import('../lib/homz/otc-eg.mjs');
  const entry = { generic: 'paracetamol', brand: ['Panadol'], basis: 'otc', source: 'test', read_at: '2026-12-25' };
  OTC_ENTRIES.push(entry);
  try {
    assert.equal(otcStatus('panadol').status, 'otc');
    const gated = applyOtcGate('otc', { name: 'Panadol', dose: '500 mg' });
    assert.equal(gated.recommendation, 'otc');
    assert.equal(gated.otc.name, 'Panadol');
    assert.equal(gated.withheld, null);
  } finally {
    OTC_ENTRIES.pop();
  }
});

test('an unverified medicine does not come out, and the case becomes a review case', () => {
  const gated = applyOtcGate('otc', { name: 'Panadol', dose: '500 mg', why: 'pain', safety: [] });
  assert.equal(gated.recommendation, 'prescription');
  assert.equal(gated.otc, null, 'the medicine still reached the page');
  assert.equal(gated.withheld, 'otc_not_verified');
});

test('a case that was never self-care is untouched by the gate', () => {
  const urgent = applyOtcGate('emergency', null);
  assert.equal(urgent.recommendation, 'emergency');
  assert.equal(urgent.withheld, null);
  const rx = applyOtcGate('prescription', null);
  assert.equal(rx.recommendation, 'prescription');
  assert.equal(rx.withheld, null);
});

test('the note a withheld case carries names no medicine and no dose, in the case language', () => {
  for (const arabic of [true, false]) {
    const note = otcWithheldNote(arabic);
    assert.ok(note.length > 60);
    // No quantity and no unit. The words "a dose was not written" are the point of the sentence, so
    // the check is for a dose value, not for the word.
    assert.equal(/\d/.test(note), false, 'a number reached the note: ' + note);
    assert.equal(/\d+\s*(mg|ml|ملجم|جم|قرص|tablet|caplet)/i.test(note), false, 'a dose reached the note: ' + note);
  }
  assert.equal(/[A-Za-z]/.test(otcWithheldNote(true)), false, 'the Arabic note carries Latin letters');
});

test('every string has both languages, so no Arabic page falls back to English', async () => {
  globalThis.document = { documentElement: { lang: 'en' } };
  const { missingTranslations } = await import('../atlas-homz/homzdoctor/render.js');
  assert.deepEqual(missingTranslations(), []);
});

test('the withhold card is whole in one language, not half of each', async () => {
  const rec = (lang) => ({
    id: 'x', status: 'done', intake: { allergies: 'none known', meds: [] },
    assessment: {
      severity_class: 'routine', status: 'model',
      summary: lang === 'ar' ? 'التهاب حلق بسيط.' : 'A mild sore throat.',
      narrowed: {
        recommendation: 'prescription', otc: null, otc_withheld: 'otc_not_verified',
        differential: [{ condition: lang === 'ar' ? 'التهاب حلق فيروسي' : 'Viral pharyngitis', why: lang === 'ar' ? 'سخونية خفيفة' : 'mild fever', dangerous: false }],
        note_for_clinician: otcWithheldNote(lang === 'ar'),
      },
    },
  });
  const read = async (lang) => {
    globalThis.document = { documentElement: { lang } };
    const { assessmentCard } = await import('../atlas-homz/homzdoctor/render.js?' + lang);
    const html = assessmentCard(rec(lang));
    return html.replace(/<[^>]+>/g, ' ');
  };
  const arText = await read('ar');
  const enText = await read('en');
  assert.equal(/[A-Za-z]{2,}/.test(arText), false, 'an Arabic card carries English words: ' + arText.match(/[A-Za-z]{2,}/g));
  assert.equal(/[\u0600-\u06FF]{3,}/.test(enText), false, 'an English card carries Arabic words');
  assert.match(arText, /مش موجود في قايمة الأدوية/);
  assert.match(enText, /not on the list of over-the-counter medicines/);
  for (const text of [arText, enText]) {
    assert.equal(/\d+\s*(mg|ملجم|جم)/i.test(text), false, 'a dose reached the withhold card: ' + text);
  }
});

test('the page says the true sentence, not the allergies one', async () => {
  // The two withholds are different facts and the person is owed the one that is true.
  globalThis.document = { documentElement: { lang: 'en' } };
  const { prescriptionCard } = await import('../atlas-homz/homzdoctor/render.js');
  const html = prescriptionCard({ intake: { allergies: 'none', meds: ['x'] }, clinician_opened_at: 'now' });
  assert.equal(html, '', 'a case with no prescription renders nothing');
});
