// A clinic reception tablet: the page used to open with the saved-cases list
// expanded, so the next patient read the previous patient's words before touching
// anything. These pin what the first paint shows, and what the clear control does.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CASES_KEY, CURRENT_KEY, DRAFT_KEY, bootPlan, casesPanelState, clearLocalState, draftOffer, savedCountText,
} from '../atlas-homz/homzdoctor/cases-list.mjs';

function fakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => { map.set(key, String(value)); },
    removeItem: (key) => { map.delete(key); },
    keys: () => [...map.keys()],
  };
}

test('the count is a sentence, in both languages, with the right Arabic form', () => {
  assert.equal(savedCountText(0, 'en'), 'No cases are saved on this device, and nothing is saved on the server.');
  assert.equal(savedCountText(1, 'en'), '1 case is saved on this device, not on the server.');
  assert.equal(savedCountText(4, 'en'), '4 cases are saved on this device, not on the server.');

  assert.equal(savedCountText(0, 'ar'), 'مفيش حالات محفوظة على الجهاز ده، ومفيش حاجة محفوظة على السيرفر.');
  assert.equal(savedCountText(1, 'ar'), 'حالة واحدة محفوظة على الجهاز ده، مش على السيرفر.');
  assert.equal(savedCountText(2, 'ar'), 'حالتين محفوظين على الجهاز ده، مش على السيرفر.');
  // The site prints one numeral system, Latin digits, so the Arabic sentence does too
  // (Mina's call on 17 December, recorded in scripts/build-atlas-pages.py).
  assert.match(savedCountText(9, 'ar'), /9 حالات/);
  assert.match(savedCountText(12, 'ar'), /12 حالة/);
  assert.doesNotMatch(savedCountText(9, 'ar'), /[٠-٩]/, 'Arabic-Indic digits in a page that prints Latin digits');
});

test('cases from an earlier build are named as such, and the demonstration line stays true', () => {
  // A returning visitor's device: the count and the "this demonstration keeps no cases"
  // sentence sat beside each other and contradicted each other. The cases are the
  // visitor's own, so they are named, not deleted.
  const one = savedCountText(1, 'en', { earlierBuild: true });
  assert.match(one, /saved by an earlier version of this page/);
  assert.match(one, /no longer keeps cases/);
  assert.match(one, /open it or delete it here/);
  const many = savedCountText(3, 'en', { earlierBuild: true });
  assert.match(many, /^3 cases are saved/);
  assert.match(many, /saved by an earlier version of this page/);
  assert.match(many, /open or delete them/);

  const arOne = savedCountText(1, 'ar', { earlierBuild: true });
  assert.match(arOne, /حالة واحدة محفوظة على الجهاز ده/);
  assert.match(arOne, /نسخة أقدم من الصفحة دي/);
  assert.doesNotMatch(arOne, /[0-9]/, 'Latin digits in an Arabic sentence');
  assert.match(savedCountText(2, 'ar', { earlierBuild: true }), /حالتين محفوظين.*أقدم/);
  assert.match(savedCountText(7, 'ar', { earlierBuild: true }), /7 حالات.*أقدم/);

  // The ordinary sentence is untouched where the deployment does keep cases.
  assert.equal(savedCountText(1, 'en'), '1 case is saved on this device, not on the server.');
  assert.equal(savedCountText(1, 'en', { earlierBuild: false }), '1 case is saved on this device, not on the server.');
  assert.equal(casesPanelState({ count: 1, lang: 'en' }).summary, '1 case is saved on this device, not on the server.');
  assert.match(casesPanelState({ count: 1, lang: 'en', earlierBuild: true }).summary, /earlier version/);
});

test('the first paint shows a count and not the cases', () => {
  const closed = casesPanelState({ count: 3, open: false, lang: 'en' });
  assert.equal(closed.visible, true);
  assert.equal(closed.listVisible, false, 'the list is open on the first paint');
  assert.match(closed.summary, /3 cases/);
});

test('opening the list is a decision, not the default', () => {
  assert.equal(casesPanelState({ count: 3, open: true, lang: 'en' }).listVisible, true);
  assert.equal(casesPanelState({ count: 0, open: true, lang: 'en' }).visible, false);
});

test('a saved draft is enough for the panel to exist, with no case at all', () => {
  // The person who typed something and left before submitting has no case yet, which
  // is exactly when the offer to get their words back matters. Hiding the panel on a
  // count of zero hid the offer with it.
  const none = casesPanelState({ count: 0, open: false, hasDraft: true, lang: 'en' });
  assert.equal(none.visible, true);
  assert.equal(none.listVisible, false, 'the list itself stays shut');
  assert.equal(casesPanelState({ count: 0, hasDraft: false }).visible, false, 'nothing to show and nothing saved');
  assert.equal(casesPanelState({ count: 1, hasDraft: false }).visible, true);
  assert.equal(casesPanelState({ count: 1, open: true, hasDraft: true }).listVisible, true);
});

test('the first paint contains no patient words', async () => {
  const { readFile } = await import('node:fs/promises');
  const html = await readFile(new URL('../atlas-homz/homzdoctor/app/index.html', import.meta.url), 'utf8');
  const wrap = html.slice(html.indexOf('id="hd-cases-wrap"'));
  const body = wrap.slice(0, wrap.indexOf('</section>'));
  assert.match(body, /id="hd-cases-body" hidden/, 'the list body is not hidden in the served markup');
  assert.match(body, /id="hd-cases-summary"/);
  assert.doesNotMatch(body, /hd-case-row/, 'a case row is in the static markup');
});

test('clearing this device removes the list, the reopened case and the draft', () => {
  const storage = fakeStorage({
    [CASES_KEY]: JSON.stringify([{ id: 'a', token: 't', headline: 'ألم شديد في الصدر من امبارح' }]),
    [CURRENT_KEY]: JSON.stringify({ id: 'a', token: 't' }),
    [DRAFT_KEY]: JSON.stringify({ intake: { story: 'ألم شديد في الصدر' } }),
    'unrelated.key': 'keep me',
  });
  const result = clearLocalState(storage);
  assert.equal(result.cleared, 3);
  assert.deepEqual(storage.keys(), ['unrelated.key'], 'something else was removed');
});

test('clearing a device that holds nothing is not an error', () => {
  const storage = fakeStorage();
  assert.deepEqual(clearLocalState(storage).cleared, 0);
});

test('clearing never talks to the server', async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('../atlas-homz/homzdoctor/app.js', import.meta.url), 'utf8');
  const handler = source.slice(source.indexOf("if ($('hd-cases-clear'))"));
  const body = handler.slice(0, handler.indexOf('\n}'));
  assert.doesNotMatch(body, /fetch\(/, 'the clear control calls the network');
});

test('the clear sentence says what it does and what it does not do, in both languages', async () => {
  globalThis.document = { documentElement: { lang: 'en' } };
  const { t } = await import('../atlas-homz/homzdoctor/render.js');
  assert.match(t('cases.clearArmed'), /Nothing is deleted on the server/);
  assert.match(t('cases.cleared'), /Nothing was deleted on the server/);
  assert.match(t('cases.note', { max: 10 }), /removing the list here does not/);
  assert.match(t('cases.clearArmed'), /draft/);
});

test('the page never opens a case on load, even when one is stored', () => {
  const plan = bootPlan({ hasStoredCase: true, hasDraft: true });
  assert.equal(plan.openStoredCase, false, 'the page opened the previous patient case on load');
  assert.equal(plan.restoreDraft, false, 'the previous patient draft was put into the form');
  assert.equal(plan.showForm, true);
  assert.equal(plan.casesClosed, true);
});

test('a stored case is one tap away, not gone', () => {
  assert.equal(bootPlan({ hasStoredCase: true }).hasStoredCase, true);
});

test('starting a new case never puts a draft in the form', () => {
  // It did until 18 December, and the button then said "new" over someone else's words.
  assert.equal(bootPlan({ action: 'new', hasDraft: true }).restoreDraft, false);
  assert.equal(bootPlan({ action: 'new', hasDraft: true }).draftOffered, true, 'the draft must still be offered');
  assert.equal(bootPlan({ action: 'new', hasDraft: false }).draftOffered, false);
});

test('a saved draft is offered where a person can see it, in both languages', () => {
  assert.equal(draftOffer({ hasDraft: false }).show, false);
  const en = draftOffer({ hasDraft: true, lang: 'en' });
  assert.match(en.line, /not in the form/);
  assert.match(en.action, /Open the draft/);
  const ar = draftOffer({ hasDraft: true, lang: 'ar' });
  assert.match(ar.line, /مسودة محفوظة/);
  assert.match(ar.action, /افتح المسودة/);
});

test('no code path restores a draft except the control the person presses', async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('../atlas-homz/homzdoctor/app.js', import.meta.url), 'utf8');
  // The declaration does not count: only assignments of a call do.
  const calls = [...source.matchAll(/=\s*restoreDraft\(\)/g)].length;
  assert.equal(calls, 1, 'restoreDraft is called from more than one place');
  const anchor = source.indexOf("$('hd-draft-open').addEventListener");
  assert.ok(anchor > 0, 'the draft control has no handler');
  const handler = source.slice(anchor, anchor + 400);
  assert.match(handler, /restoreDraft\(\)/, 'the only call is not in the draft control');
});

test('the boot path does not call refresh on a stored case', async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('../atlas-homz/homzdoctor/app.js', import.meta.url), 'utf8');
  const boot = source.slice(source.indexOf('async function boot()'));
  const body = boot.slice(0, boot.indexOf('\nboot();'));
  assert.doesNotMatch(body, /refresh\(/, 'boot still opens the stored case');
  assert.match(body, /bootPlan\(/);
});
