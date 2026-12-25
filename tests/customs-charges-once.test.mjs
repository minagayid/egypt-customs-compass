// What the border takes, printed once.
//
// A visitor typed what they were importing, and the answer printed the charges with the
// money worked out from them. Further down the same screen, under the same heading, the
// card printed the same charges again as bare percentages: the same list twice, and the
// second copy without the money, which is the only thing the reader asked for.
//
// The card is right on its own - it is the only list when a code has been read and no value
// entered - so it is not deleted. It stands down when the answer has already printed the
// charges, and keeps whatever it alone can say (a fact the line still needs, a rate we do
// not hold). This asserts the wiring of that rule: the behaviour needs a browser and the
// served read, and the served read is where it was checked.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const JS = readFileSync(new URL('../atlas-pages/customs.js', import.meta.url), 'utf8');

test('the card folds its list when the answer has printed the same charges with money', () => {
  const fold = JS.slice(JS.indexOf('function foldCardCharges(fold)'), JS.indexOf('function foldCardCharges(fold)') + 700);
  assert.match(fold, /querySelector\('h4'\)/, 'the card heading is part of what folds');
  assert.match(fold, /cc-components-list/, 'the repeated list is what folds');
  assert.match(fold, /cc-components-src/, 'and its source note goes with the list it explains');
  assert.doesNotMatch(fold, /box\.hidden = true/, 'the card itself stays: it can still carry a warning');
});

test('the money decides the fold, and clearing the answer undoes it', () => {
  const money = JS.slice(JS.indexOf('function askMoney(answer)'), JS.indexOf('function askMoney(answer)') + 700);
  assert.match(money, /moneyOnScreen = comps\.length > 0/,
    'money on screen is exactly the answer that printed components');
  assert.match(money, /foldCardCharges\(moneyOnScreen\)/, 'and it is what folds the card');
  const clear = JS.slice(JS.indexOf('function askClear()'), JS.indexOf('function askClear()') + 600);
  assert.match(clear, /moneyOnScreen = false/, 'a cleared answer is not money on screen');
  assert.match(clear, /foldCardCharges\(false\)/, 'so the card is the only list again');
});

test('the card folds on every path it can be painted by, including the ones that return early', () => {
  const paint = JS.slice(JS.indexOf('function paintComponents('), JS.indexOf('function paintStore('));
  assert.match(paint, /var done = function \(\) \{[\s\S]*?foldCardCharges\(moneyOnScreen\)/,
    'the fold is applied by one function, after the card knows what it has to say');
  /* Two of the three ways out set a warning and leave; the third hides the card and needs
     no fold. The warning is the thing that must survive the fold, so it is the thing the
     rule names: the fold runs after the warning has been written, never before it. */
  const warnReturns = (paint.match(/note\.setAttribute\('data-state', 'warn'\);\s*done\(\);\s*return;/g) || []).length;
  assert.equal(warnReturns, 1, 'the path that leaves early writes its warning, folds, then leaves');
  assert.match(paint, /done\(\);\s*\n\s*\}\s*\n\s*$/, 'and the path with nothing to warn about folds before it ends');
});
