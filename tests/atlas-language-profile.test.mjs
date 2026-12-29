import assert from 'node:assert/strict';
import test from 'node:test';
import { languageHint } from '../lib/text/language-signal.mjs';

for (const [lang, text] of [
  ['fr','Veuillez patienter quelques instants'],
  ['fr','Merci beaucoup bonne journée'],
  ['fr','Parfois brusquement pendant plusieurs heures'],
  ['es','Muchas gracias buenos dias'],
  ['de','Guten Morgen vielen Dank'],
  ['en','Please check these numbers again'],
  ['ar','هل ممكن أعرف النتيجة'],
  ['zh-hans','今天天气很好'],
  ['ru','Доброе утро'],
  ['hi','नमस्ते दुनिया']
]) {
  test('locale hint for ' + text, () => {
    assert.equal(languageHint(text), lang);
    assert.equal(languageHint(text.normalize('NFD').toUpperCase()), lang);
  });
}
test('no guess for unsupported data, mixed scripts or short Latin text', () => {
  for (const s of [null, 7, {}, 'one word', '123', 'اللغة 中文', 'x'.repeat(4097)]) {
    assert.equal(languageHint(s), null);
  }
});
