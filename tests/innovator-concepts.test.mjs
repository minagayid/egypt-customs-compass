import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_ITEMS, buildMessages, conceptResult, elementSupported, parseConcepts, validateConceptRequest,
} from '../functions/_lib/innovator-concepts.mjs';

/* Each call is a different machine. The fixtures used to be identical, which was
   fine until the parser started dropping a concept that restates one already kept;
   now a fixture that is meant to be a second idea has to read like one. */
let conceptSeq = 0;
const MARKS = ['steel', 'nylon', 'ceramic', 'carbon', 'glass', 'copper'];
const concept = (over = {}) => {
  conceptSeq += 1;
  const mark = MARKS[conceptSeq % MARKS.length];
  return {
    title: `Rotating brush head ${mark}`,
    abstract: `A brush head that follows panel tilt, built around ${mark} bearings.`,
    description: [`Mount the ${mark} rail.`, `Fit the ${mark} brush.`, `Set the ${mark} flow.`],
    use: 'Cleaning rows of panels in a desert site.',
    parts: ['rail', 'brush', 'pump'],
    basedOn: ['doi:10.1000/a'],
    takenFrom: [{ id: 'doi:10.1000/a', element: 'a rotating brush on a rail at two litres a minute' }],
    ...over,
  };
};

test('a selection is one to eight DOIs, deduplicated; anything else is refused', () => {
  const ok = validateConceptRequest({ items: [{ doi: '10.1000/A', title: 'A' }, { doi: '10.1000/a' }], field: '  a brush  ' });
  assert.equal(ok.items.length, 1);
  assert.equal(ok.items[0].id, 'doi:10.1000/a');
  assert.equal(ok.field, 'a brush');
  const many = Array.from({ length: MAX_ITEMS + 1 }, (_, i) => ({ doi: `10.1000/x${i}` }));
  assert.equal(validateConceptRequest({ items: many }), null);
  assert.equal(validateConceptRequest({ items: [] }), null);
  assert.equal(validateConceptRequest({ items: [{ doi: 'nope' }] }), null);
  assert.equal(validateConceptRequest({ items: [{ doi: '10.1000/a' }], brief: 'secret' }), null);
  assert.equal(validateConceptRequest({ items: ['10.1000/a'] }).items[0].doi, '10.1000/a');
});

test('the prompt carries the records, their ids and the rules that forbid a novelty claim', () => {
  const messages = buildMessages({
    items: [{ doi: '10.1000/a', id: 'doi:10.1000/a', title: 'Panel soiling' }],
    field: 'a brush a workshop could build',
    sources: [{ doi: '10.1000/a', kind: 'pmc_fulltext', text: 'Panels were cleaned with a rotating brush.', via: { name: 'Europe PMC' } }],
  });
  assert.equal(messages.length, 2);
  assert.match(messages[0].content, /Never claim novelty/);
  assert.match(messages[0].content, /do not invent it/);
  assert.match(messages[1].content, /id=doi:10\.1000\/a/);
  assert.match(messages[1].content, /TEXT SOURCE: pmc_fulltext via Europe PMC/);
  assert.match(messages[1].content, /rotating brush/);
  assert.match(messages[1].content, /"basedOn"/);
});

test('the words typed in the search box reach the prompt as the intent', () => {
  const messages = buildMessages({
    items: [{ doi: '10.1000/a', id: 'doi:10.1000/a', title: 'Panel soiling' }],
    field: '',
    query: 'passive cooling panel for a dental clinic in Cairo',
    sources: [{ doi: '10.1000/a', kind: 'abstract', text: 'Panels were cleaned with a rotating brush.' }],
  });
  /* The search words used to be dropped, so the model answered the records'
     own topic instead of what the person asked for. */
  assert.match(messages[1].content, /FIELD AND INTENT: passive cooling panel for a dental clinic in Cairo/);
  assert.match(messages[0].content, /Answer the intent that was stated/);
});

test('a concept that cites none of the selection is dropped, and three sourced concepts are required', () => {
  const allowed = ['doi:10.1000/a', 'doi:10.1000/b'];
  const unsourced = parseConcepts({ concepts: [concept({ basedOn: ['doi:10.1000/zzz'] }), concept(), concept()] }, allowed);
  assert.equal(unsourced.concepts.length, 2);
  assert.deepEqual(unsourced.dropped, [{ index: 0, reason: 'no_source' }]);
  assert.equal(unsourced.ok, false, 'two sourced concepts is a refusal, not a result');

  const incomplete = parseConcepts({ concepts: [concept({ description: ['one step'] }), concept(), concept()] }, allowed);
  assert.deepEqual(incomplete.dropped, [{ index: 0, reason: 'incomplete' }]);

  const good = parseConcepts({ concepts: [concept(), concept(), concept({ basedOn: ['doi:10.1000/b'], takenFrom: [{ id: 'doi:10.1000/b', element: 'a rail' }] })] }, allowed);
  assert.equal(good.ok, true);
  assert.deepEqual(good.concepts.map((c) => c.id), ['c1', 'c2', 'c3']);
  assert.deepEqual(good.concepts[2].basedOn, ['doi:10.1000/b']);
});

test('a concept that cites a record but does not say what it took from it is dropped', () => {
  const allowed = ['doi:10.1000/a'];
  const silent = parseConcepts({ concepts: [concept({ takenFrom: [] }), concept(), concept()] }, allowed);
  assert.deepEqual(silent.dropped, [{ index: 0, reason: 'no_derivation' }]);
  assert.equal(silent.ok, false, 'two concepts that say what they took is a refusal');

  const partial = parseConcepts({
    concepts: [
      concept({ basedOn: ['doi:10.1000/a', 'doi:10.1000/a'], takenFrom: [{ id: 'doi:10.1000/a', element: 'the brush' }] }),
      concept(),
      concept(),
    ],
  }, allowed);
  assert.equal(partial.ok, true, 'one element naming the cited record is enough when both ids are the same record');

  const two = parseConcepts({
    concepts: [
      concept({
        basedOn: ['doi:10.1000/a', 'doi:10.1000/b'],
        takenFrom: [{ id: 'doi:10.1000/a', element: 'the rail' }],
      }),
      concept(), concept(),
    ],
  }, ['doi:10.1000/a', 'doi:10.1000/b']);
  assert.deepEqual(two.dropped, [{ index: 0, reason: 'no_derivation' }], 'a second cited record with no element named is a drop');
});

test('the element a concept names has to be findable in the record it cites', () => {
  const text = 'Panels were cleaned with a rotating brush mounted on a rail; water ran at two litres a minute while the array stayed at full tilt.';
  assert.equal(elementSupported('a rotating brush on a rail, two litres a minute', text), true, 'a paraphrase of the record passes');
  assert.equal(elementSupported('ROTATING BRUSHES mounted on rails', text), true, 'case and plurals pass');
  assert.equal(elementSupported('a brushed aluminium mast welded to a concrete base', text), false, 'an invented assembly fails');
  assert.equal(elementSupported('the', text), false, 'a stopword is not an element');
  assert.equal(elementSupported('brush', ''), false, 'no text, no support');

  const allowed = ['doi:10.1000/a'];
  const texts = new Map([['doi:10.1000/a', text]]);
  const invented = parseConcepts({
    concepts: [
      concept({ takenFrom: [{ id: 'doi:10.1000/a', element: 'a carbon-fibre gantry with servo winches' }] }),
      concept({ takenFrom: [{ id: 'doi:10.1000/a', element: 'a rotating brush on a rail at two litres a minute' }] }),
      concept(),
    ],
  }, allowed, texts);
  assert.equal(invented.dropped.length, 1);
  assert.equal(invented.dropped[0].reason, 'element_not_in_record');
  assert.equal(invented.dropped[0].recordId, 'doi:10.1000/a');
  assert.match(invented.dropped[0].element, /carbon-fibre gantry/);
  assert.ok(invented.dropped[0].id, 'the dropped concept is logged with its id');
  assert.equal(invented.ok, false, 'the drop counts against the three-concept floor');
});

test('more than five concepts keeps the first five; fenced JSON is read; junk is refused', () => {
  const allowed = ['doi:10.1000/a'];
  const six = parseConcepts({ concepts: Array.from({ length: 6 }, () => concept()) }, allowed);
  assert.equal(six.concepts.length, 5);
  assert.deepEqual(six.dropped, [{ index: 5, reason: 'over_limit' }]);
  assert.equal(six.ok, true);

  const fenced = parseConcepts('```json\n' + JSON.stringify({ concepts: [concept(), concept(), concept()] }) + '\n```', allowed);
  assert.equal(fenced.ok, true);
  assert.equal(parseConcepts('no json here', allowed).reason, 'unreadable_model_output');
});

test('novelty wording is flagged, and the result labels never present a concept as a finding', () => {
  const parsed = parseConcepts({
    concepts: [concept({ abstract: 'A novel, patentable brush head.' }), concept(), concept()],
  }, ['doi:10.1000/a']);
  assert.deepEqual(parsed.concepts[0].warnings, ['novelty_language']);
  const result = conceptResult(parsed, [{ doi: '10.1000/a', kind: 'pmc_fulltext', chars: 900, figures: [], via: { name: 'Europe PMC' } }]);
  assert.equal(result.status, 'ok');
  assert.deepEqual(result.labels, {
    framing: 'built_from_prior_art',
    novelty: 'not_assessed',
    schematic: 'illustrative_not_to_scale',
    drawing: 'not_a_manufacturing_drawing',
  });
  assert.equal(result.sources[0].kind, 'pmc_fulltext');
  assert.equal(result.sources[0].chars, 900);
});
