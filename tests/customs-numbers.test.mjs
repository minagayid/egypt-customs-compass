// The page reads every amount with one parser. These tests run the parser out of
// the shipped source, so the rule that is tested is the rule the page runs: junk
// and negatives are refused rather than becoming zero, Arabic-Indic digits and
// thousands separators are read, and every amount is rounded the same way.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(join(here, '..', 'atlas-pages', 'customs.js'), 'utf8');

function extract(name) {
  const start = source.indexOf('function ' + name);
  assert.notEqual(start, -1, name + ' is not in the page source');
  let depth = 0;
  let i = source.indexOf('{', start);
  const from = i;
  for (; i < source.length; i += 1) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) { i += 1; break; }
    }
  }
  return source.slice(start, i);
}

const maxLine = (source.match(/var MAX_AMOUNT = [^;]+;/) || ['var MAX_AMOUNT = 1e12;'])[0];
// The parser reads the page's own number format, so the table and the shape test it
// uses come out of the same source rather than being restated here.
const numberFormat = /var NUMBER_FORMAT = (\{[\s\S]*?\n  \});/.exec(source);
assert.ok(numberFormat, 'NUMBER_FORMAT is in the page source');
const factory = new Function(
  'var LANG = "en";\n' + 'var NUMBER_FORMAT = ' + numberFormat[1] + ';\n' +
  maxLine + '\n' + extract('round2') + '\n' + extract('amountShape') + '\n' + extract('parseAmount') +
  '\nreturn { parseAmount, round2 };'
);
const { parseAmount, round2 } = factory();

test('empty is zero and not an error', () => {
  assert.deepEqual(parseAmount(''), { ok: true, value: 0, empty: true });
  assert.deepEqual(parseAmount('   '), { ok: true, value: 0, empty: true });
  assert.deepEqual(parseAmount(null), { ok: true, value: 0, empty: true });
});

test('zero is a number', () => {
  assert.equal(parseAmount('0').ok, true);
  assert.equal(parseAmount('0').value, 0);
  assert.equal(parseAmount('0.00').value, 0);
});

test('plain amounts, decimals and thousands separators', () => {
  assert.equal(parseAmount('10000').value, 10000);
  assert.equal(parseAmount('10,000').value, 10000);
  assert.equal(parseAmount('1,234,567.89').value, 1234567.89);
  assert.equal(parseAmount(' 12.5 ').value, 12.5);
});

test('Arabic-Indic and extended Arabic-Indic digits are read', () => {
  assert.equal(parseAmount('١٢٣٤').value, 1234);
  assert.equal(parseAmount('۱۲۳۴').value, 1234);
  assert.equal(parseAmount('١٠٠٠٠').value, 10000);
});

test('a negative is refused, not turned into zero', () => {
  const p = parseAmount('-5');
  assert.equal(p.ok, false);
  assert.equal(p.code, 'invalid');
});

test('junk is refused', () => {
  for (const bad of ['abc', '12abc', '1.2.3', '--5', '1,2,3.4.5', '1e5', 'NaN', 'Infinity']) {
    assert.equal(parseAmount(bad).ok, false, bad + ' should be refused');
  }
});

test('a very large amount is refused rather than losing precision', () => {
  assert.equal(parseAmount('1000000000000000000').ok, false);
  assert.equal(parseAmount('1000000000000000000').code, 'too_large');
  assert.equal(parseAmount('1000000000000').ok, false, 'the page and the API share one ceiling');
  assert.equal(parseAmount('1000000000').ok, true, 'exactly the limit prices');
});

test('one rounding rule: half up, two decimals', () => {
  assert.equal(round2(1.005), 1.01);
  assert.equal(round2(2.675), 2.68);
  assert.equal(round2(0.1 + 0.2), 0.3);
  assert.equal(parseAmount('1.0050').value, 1.01);
  assert.equal(parseAmount('1.0040').value, 1);
});

test('a missing csv cell is empty, never the word undefined', () => {
  const { csvCell } = new Function(extract('csvCell') + '\nreturn { csvCell };')();
  assert.equal(csvCell(undefined), '');
  assert.equal(csvCell(null), '');
  assert.equal(csvCell('EG'), 'EG');
  assert.equal(csvCell(0), '0');
});

test('a comma that is not a thousands group is refused, never read as a bigger number', () => {
  assert.equal(parseAmount('1,2').ok, false);
  assert.equal(parseAmount('12,5').ok, false);
  assert.equal(parseAmount('1,23').ok, false);
  assert.equal(parseAmount('1,234').value, 1234);
  assert.equal(parseAmount('1,234.56').value, 1234.56);
});

test('the Arabic decimal and thousands separators are read', () => {
  assert.equal(parseAmount('١٢٫٥٠').value, 12.5);
  assert.equal(parseAmount('١٬٢٣٤').value, 1234);
  assert.equal(parseAmount('١٢٫٥').value, 12.5);
});


// Money rounds half up on the decimal that was typed. The float route printed
// 10.07 for 10.075 because 10.075 is 10.074999999999999289 in binary, and a
// broker adding a hundred lines finds that difference.
test('a half-piastre rounds up on the typed decimal', () => {
  assert.equal(parseAmount('10.0750').value, 10.08);
  assert.equal(parseAmount('10.0740').value, 10.07);
  assert.equal(parseAmount('1.0050').value, 1.01);
  assert.equal(parseAmount('2.6750').value, 2.68);
  assert.equal(parseAmount('0.0050').value, 0.01);
  assert.equal(parseAmount('0.0040').value, 0.00);
  assert.equal(parseAmount('12.5050').value, 12.51);
});

test('round2 is the same rule for a computed amount', () => {
  assert.equal(round2(10.075), 10.08);
  assert.equal(round2(10.074), 10.07);
  assert.equal(round2(1007.4999), 1007.5);
  assert.equal(round2(0.1 + 0.2), 0.3);
  assert.equal(round2(-10.075), -10.08);
});


// The duplicate rule is keyed on market, code and component, never on the amount,
// and it runs on the list read back from storage: a stored row at 10.08 and a new
// one at 0.00 are the same line, which is how the audit's duplicate got through.
const duplicateOf = new Function(extract('duplicateOf') + '\nreturn duplicateOf;')();

test('a stored row is found whatever value the new one carries', () => {
  const stored = [{ jurisdiction: 'EG', code: '6109100000', component: 'duty', cif: 10.08 }];
  assert.equal(duplicateOf(stored, 'EG', '6109100000', 'duty').cif, 10.08);
  assert.equal(duplicateOf(stored, 'EG', 6109100000, 'duty').cif, 10.08, 'a numeric code is the same code');
  assert.equal(duplicateOf(stored, 'EG', '6109100000', 'vat'), null, 'VAT is a different row');
  assert.equal(duplicateOf(stored, 'US', '6109100000', 'duty'), null, 'another market is another row');
  assert.equal(duplicateOf([], 'EG', '6109100000', 'duty'), null);
  assert.equal(duplicateOf(null, 'EG', '6109100000', 'duty'), null);
});

test('a row saved before markets existed is not treated as this market', () => {
  const legacy = [{ code: '6109100000', component: 'duty', cif: 5 }];
  assert.equal(duplicateOf(legacy, 'EG', '6109100000', 'duty'), null);
  assert.equal(duplicateOf(legacy, 'unknown', '6109100000', 'duty').cif, 5);
});


// The refusal must not depend on the worksheet having been drawn. These run the
// page's own readSheet against a seeded store, the way a returning user arrives:
// rows in storage, sheet never rendered, then the same code added.
const readSheetFactory = new Function(
  "var SHEET_PREFIX = 'atlas.customs.sheet.v2.';\n" +
  "var SHEET_LEGACY = 'atlas.customs.sheet.v1';\n" +
  "var MARKETS = ['EG', 'US', 'AU', 'EU', 'unknown'];\n" +
  extract('marketKey') + '\n' + extract('readKey') + '\n' + extract('readSheet') + '\n' +
  'return readSheet;'
);

test('a stored row is found before the worksheet has ever been rendered', () => {
  const store = {};
  globalThis.localStorage = {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = v; },
  };
  const readSheet = readSheetFactory();
  store['atlas.customs.sheet.v2.EG'] = JSON.stringify([
    { jurisdiction: 'EG', code: '6109100000', component: 'duty', cif: 10.08 },
  ]);
  // nothing has rendered; the add path reads storage itself
  const rows = readSheet();
  assert.equal(rows.length, 1);
  assert.equal(duplicateOf(rows, 'EG', '6109100000', 'duty').cif, 10.08);
  assert.equal(duplicateOf(rows, 'EG', '6109100000', 'duty', 0).cif, 10.08);
  delete globalThis.localStorage;
});


// The confirmation is written into #cc-answer, so a branch that hides the panel
// while writing the question into it leaves the question in the DOM and off the
// screen: a broker types a description and sees nothing at all. This is the rule
// that was broken twice in one morning, in two different branches.
const render = extract('askRender');
test('no branch writes into #cc-answer while hiding it', () => {
  const start = render.indexOf('if (fromDescription && confirmBox)');
  assert.notEqual(start, -1, 'the confirmation branch is gone');
  const branch = render.slice(start, render.indexOf('} else {', start));
  assert.ok(!/askBox\.hidden\s*=\s*true/.test(branch),
    'the confirmation lives inside #cc-answer: hiding the panel hides the question');
  assert.ok(/askBox\.hidden\s*=\s*false/.test(branch),
    'the confirm branch must open the panel it writes into');
});
test('the refusal branch shows the panel before it writes the sentence', () => {
  const inv = extract('invalidateMoney');
  const at = inv.indexOf('if (message)');
  assert.notEqual(at, -1, 'invalidateMoney no longer takes a message');
  const tail = inv.slice(at);
  const show = tail.indexOf('askBox.hidden = false');
  const say = tail.indexOf('askSay(message');
  assert.ok(show !== -1 && say !== -1 && show < say,
    'the sentence goes into a child of #cc-answer, so the panel must be open first');
});

test('only correctly grouped spaces can separate currency thousands',()=>{
  for(const invalid of ['12 34.56','1 2,345.67','0.0 05','1\t234','12 .34'])
    assert.equal(parseAmount(invalid).ok,false,invalid);
  for(const valid of ['1 234.56','١ ٢٣٤٫٥٦','1\u202f234.56'])
    assert.equal(parseAmount(valid).value,1234.56,valid);
});
test('typed precision rounds exact cents and cannot exceed the upper bound invisibly',()=>{
  assert.equal(parseAmount('1.0049999').value,1);
  assert.equal(parseAmount('1.0050000').value,1.01);
  assert.equal(parseAmount('1,000,000,001.000001').ok,false);
  assert.equal(parseAmount('1000000000.000000').value,1000000000);
});

test('space-grouped whole numbers remain accepted in every locale without currency interpretation',()=>{
  for(const lang of ['en','ar','de','es','fr','ru','hi','zh-hans']){
    const parse=new Function('LANG','var NUMBER_FORMAT = '+numberFormat[1]+';\n'+maxLine+'\n'+
      extract('amountShape')+'\n'+extract('parseAmount')+'\nreturn parseAmount;')(lang);
    for(const text of ['1 234','1\u00a0234','1\u202f234']) assert.equal(parse(text).value,1234,lang+' '+text);
  }
});

test('cross-convention ambiguous three-decimal inputs are refused rather than rounded',()=>{
  function forLang(lang) {
    return new Function('LANG','var NUMBER_FORMAT = '+numberFormat[1]+';\n'+maxLine+'\n'+
      extract('amountShape')+'\n'+extract('parseAmount')+'\nreturn parseAmount;')(lang);
  }
  const en=forLang('en'),de=forLang('de');
  for(const [parse,text] of [[en,'1.234'],[de,'1,234'],[en,'0.005']]){
    assert.deepEqual(parse(text),{ok:false,code:'too_many_decimals'});
  }
  assert.equal(en('1,234').value,1234);
  assert.equal(de('1.234').value,1234);
  assert.equal(en('1.0050').value,1.01);
});

test('ambiguous and out-of-bound input exposes existing localized refusal feedback',()=>{
  const statuses=[];
  const numForTest=new Function('LANG','L','fmt','setStatus',
    'var NUMBER_FORMAT = '+numberFormat[1]+';\n'+maxLine+'\n'+
    extract('amountShape')+'\n'+extract('parseAmount')+'\n'+extract('num')+
    '\nreturn num;')('en',(_,fallback)=>fallback,(value,params)=>value.replace('{example}',params.example),
      (message,state)=>statuses.push({message,state}));
  for(const [value,expected] of [['1.234','two decimals'],['1000000001','limit']]){
    const input={value,setAttribute(name,v){this[name]=v;}};
    numForTest(input);
    assert.equal(input['aria-invalid'],'true');
    assert.equal(statuses.at(-1).state,'error');
    assert.ok(statuses.at(-1).message.includes(expected));
  }
});
