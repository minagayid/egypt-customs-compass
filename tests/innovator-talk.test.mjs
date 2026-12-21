import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildComposeMessages, buildReviseMessages, buildTalkMessages, parseCompose, parseTalk, validateTalk,
} from '../functions/_lib/innovator-talk.mjs';
import { onRequestPost } from '../functions/api/innovator/talk.js';

const post = (body) => new Request('https://example.test/api/innovator/talk', {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
});

const turn = {
  reply: 'A glazed box with an absorber plate and a chimney will dry mango slices. What is the tray made of?',
  missing: ['tray material'],
  ready: false,
  brief: { problem: 'dry mango slices without electricity', field: 'solar drying', parts: ['glazed box', 'absorber plate'], constraints: ['no electricity'], users: 'small farms' },
};

const invention = {
  title: 'Cabinet solar dryer',
  summary: 'A glazed cabinet with a black absorber plate, mesh trays on rails and a chimney that sets the airflow.',
  parts: [
    { name: 'cabinet', material: 'plywood with glazing', size: 'to be chosen', role: 'holds the trays and the air' },
    { name: 'absorber plate', material: 'black painted steel', size: 'to be measured', role: 'heats the air' },
    { name: 'tray', material: 'mesh', size: 'to be chosen', role: 'holds the fruit' },
  ],
  assembly: ['Build the cabinet.', 'Fit the absorber plate.', 'Fit the rails.', 'Slide in the trays.', 'Fit the chimney.', 'Check the airflow.'],
  use: 'On a small farm in Upper Egypt, drying mango slices in season.',
  toMeasure: ['tray area against the daily fruit volume'],
  limits: ['drying time is not settled'],
};

test('a conversation is one to twenty-four turns, ends with the person, and nothing else is accepted', () => {
  const ok = validateTalk({ messages: [{ role: 'user', content: 'I want to dry mangoes' }] });
  assert.equal(ok.mode, 'talk');
  assert.equal(ok.language, 'en');
  assert.equal(validateTalk({ messages: [{ role: 'assistant', content: 'x' }] }), null, 'must end with the person');
  assert.equal(validateTalk({ messages: [] }), null);
  assert.equal(validateTalk({ messages: [{ role: 'user', content: 'x' }], brief: 'secret' }), null);
  assert.equal(validateTalk({ mode: 'nope', messages: [{ role: 'user', content: 'x' }] }), null);
  assert.equal(validateTalk({ mode: 'compose', messages: [{ role: 'user', content: 'x' }] }).mode, 'compose');
});

test('the prompt carries the rules that keep it honest and the conversation so far', () => {
  const messages = buildTalkMessages({
    messages: [{ role: 'user', content: 'a solar dryer for mangoes' }, { role: 'assistant', content: 'What is the tray made of?' }, { role: 'user', content: 'mesh' }],
    field: 'solar drying',
    language: 'ar',
  });
  assert.match(messages[0].content, /Never invent a number/);
  assert.match(messages[0].content, /at most ONE question/);
  assert.match(messages[0].content, /Never claim novelty/);
  assert.match(messages[0].content, /ar/, 'the language is passed through');
  assert.equal(messages.length, 4, 'system plus the three turns');
  assert.equal(messages[3].content, 'mesh');

  const compose = buildComposeMessages({ messages: [{ role: 'user', content: 'a solar dryer' }], field: '', language: 'en' });
  assert.match(compose[1].content, /CONVERSATION:/);
  assert.match(compose[0].content, /eight assembly steps/);
  assert.match(compose[0].content, /at most four sentences/);
  assert.match(compose[0].content, /plays a crucial role/);
  assert.match(compose[0].content, /to be measured/);
});

test('a turn that claims novelty is flagged, and a reply with no words is refused', () => {
  const flagged = parseTalk({ ...turn, reply: 'This novel device is patentable and has an inventive step.' });
  assert.equal(flagged.ok, true);
  assert.deepEqual(flagged.turn.warnings, ['novelty_language']);
  assert.equal(parseTalk({ reply: '   ' }).reason, 'empty_reply');
  assert.equal(parseTalk('not json').reason, 'unreadable_model_output');
  const ready = parseTalk({ ...turn, ready: true, missing: [] });
  assert.equal(ready.turn.ready, true);
  assert.equal(ready.turn.label, 'conversation_not_a_search');
});

test('an invention missing its parts or its assembly is a refusal, not a thin result', () => {
  assert.equal(parseCompose({ ...invention, assembly: ['one step'] }).reason, 'incomplete_invention');
  assert.equal(parseCompose({ ...invention, parts: [invention.parts[0]] }).reason, 'incomplete_invention');
  assert.equal(parseCompose({ ...invention, summary: '' }).reason, 'incomplete_invention');
  const good = parseCompose(invention);
  assert.equal(good.ok, true);
  assert.equal(good.invention.labels.framing, 'built_from_your_description');
  assert.equal(good.invention.labels.drawing, 'not_a_manufacturing_drawing');
  assert.deepEqual(good.invention.warnings, []);
});

test('a revision carries the written invention and changes only what was asked', () => {
  const messages = [{ role: 'user', content: 'make the chimney taller' }];
  const revised = validateTalk({ mode: 'revise', messages, invention });
  assert.equal(revised.mode, 'revise');
  assert.equal(revised.invention.title, 'Cabinet solar dryer');
  assert.equal(revised.invention.parts.length, 3);

  assert.equal(validateTalk({ mode: 'revise', messages }), null, 'a revision with no invention is refused');
  assert.equal(validateTalk({ mode: 'revise', messages, invention: { title: 'x' } }), null, 'a thin invention is refused');

  const prompt = buildReviseMessages(revised);
  assert.match(prompt[0].content, /Change only what their instruction asks for/);
  assert.match(prompt[0].content, /"changed"/);
  assert.match(prompt[1].content, /CURRENT INVENTION:/);
  assert.match(prompt[1].content, /INSTRUCTION: make the chimney taller/);
  assert.match(prompt[1].content, /Cabinet solar dryer/);

  const out = parseCompose({ ...invention, changed: ['chimney taller'] });
  assert.deepEqual(out.invention.changed, ['chimney taller']);
});

test('the endpoint revises and returns the whole changed invention', async () => {
  const res = await onRequestPost({
    request: post({ mode: 'revise', messages: [{ role: 'user', content: 'make the chimney taller' }], invention }),
    env: { WORKERS_AI_ENABLED: 'true', AI: { run: async () => ({ response: JSON.stringify({ ...invention, changed: ['chimney taller'] }) }) } },
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.title, 'Cabinet solar dryer');
  assert.deepEqual(body.changed, ['chimney taller']);
});

test('the endpoint refuses a bad body, refuses without the binding, and answers with a turn', async () => {
  const bad = await onRequestPost({ request: post({ messages: [] }), env: {} });
  assert.equal(bad.status, 400);
  const unbound = await onRequestPost({ request: post({ messages: [{ role: 'user', content: 'hi' }] }), env: {} });
  assert.equal(unbound.status, 503);
  assert.equal((await unbound.json()).error, 'ai_not_configured');

  const answered = await onRequestPost({
    request: post({ messages: [{ role: 'user', content: 'I want to dry mangoes with the sun' }] }),
    env: { WORKERS_AI_ENABLED: 'true', AI: { run: async () => ({ response: JSON.stringify(turn) }) } },
  });
  assert.equal(answered.status, 200);
  const body = await answered.json();
  assert.match(body.reply, /glazed box/);
  assert.equal(body.ready, false);

  const composed = await onRequestPost({
    request: post({ mode: 'compose', messages: [{ role: 'user', content: 'a solar dryer' }] }),
    env: { WORKERS_AI_ENABLED: 'true', AI: { run: async () => ({ response: JSON.stringify(invention) }) } },
  });
  assert.equal(composed.status, 200);
  assert.equal((await composed.json()).title, 'Cabinet solar dryer');
});

test('a short first answer is asked for again before the whole invention is refused', async () => {
  const short = { title: 'Cabinet dryer', summary: 'A box.', parts: [{ name: 'box' }], assembly: ['build it'], use: 'drying' };
  let calls = 0;
  const res = await onRequestPost({
    request: post({ mode: 'compose', messages: [{ role: 'user', content: 'a solar dryer' }] }),
    env: {
      WORKERS_AI_ENABLED: 'true',
      AI: {
        run: async () => {
          calls += 1;
          return { response: JSON.stringify(calls === 1 ? short : invention) };
        },
      },
    },
  });
  assert.equal(calls, 2, 'the model is asked once more before a refusal');
  assert.equal(res.status, 200);
  assert.equal((await res.json()).title, 'Cabinet solar dryer');
});

test('two short answers are refused with the counts that were short', async () => {
  const short = { title: 'Cabinet dryer', summary: 'A box.', parts: [{ name: 'box' }], assembly: ['build it'], use: 'drying' };
  const res = await onRequestPost({
    request: post({ mode: 'compose', messages: [{ role: 'user', content: 'a solar dryer' }] }),
    env: { WORKERS_AI_ENABLED: 'true', AI: { run: async () => ({ response: JSON.stringify(short) }) } },
  });
  assert.equal(res.status, 422);
  const body = await res.json();
  assert.equal(body.error, 'incomplete_invention');
  assert.equal(body.detail.parts, 1);
  assert.equal(body.detail.assembly, 1);
});

test('the whole invention comes back for a normal, a long and an Arabic brief', async () => {
  const env = { WORKERS_AI_ENABLED: 'true', AI: { run: async () => ({ response: JSON.stringify(invention) }) } };
  const briefs = {
    normal: 'A passive cooling panel for a dental clinic in Cairo, from fired clay and a water channel.',
    long: 'A passive cooling panel for a dental clinic in Cairo. '.repeat(40),
    arabic: 'لوح تبريد سلبي لعيادة أسنان في القاهرة، من طين محروق ومجرى ميه.',
  };
  for (const [name, content] of Object.entries(briefs)) {
    const res = await onRequestPost({
      request: post({ mode: 'compose', messages: [{ role: 'user', content }] }),
      env,
    });
    assert.equal(res.status, 200, name + ' brief is accepted');
    const body = await res.json();
    assert.ok(body.title && body.parts.length >= 3 && body.assembly.length >= 6, name + ' comes back whole');
  }
});

test('the conversation is grounded in the ticked records, and only they can be cited', async () => {
  const { buildTalkMessages, parseTalk } = await import('../functions/_lib/innovator-talk.mjs');
  const messages = buildTalkMessages({
    messages: [{ role: 'user', content: 'what could I build from this?' }],
    records: [{ id: 'doi:10.1000/a', title: 'Hollow clay panel', kind: 'abstract', text: 'A clay panel with an air gap.' }],
  });
  const all = messages.map((m) => m.content).join('\n');
  assert.match(all, /id=doi:10\.1000\/a/);
  assert.match(all, /A clay panel with an air gap/);
  assert.match(all, /put its id in "cited"/);

  const offered = parseTalk(JSON.stringify({ reply: 'Use the air gap.', cited: ['doi:10.1000/a', 'doi:9.9/never-offered'] }), ['doi:10.1000/a']);
  assert.deepEqual(offered.turn.cited, ['doi:10.1000/a']);
});
