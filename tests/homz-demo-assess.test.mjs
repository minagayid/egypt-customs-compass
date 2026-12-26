// The public demonstration refused before the model: HOMZ_MODE defaults to demo and the clinical
// check answered with a typed refusal, so the page a person lands on never showed the pipeline
// working. The storage boundary was right; the product was wrong.
//
// The boundary stays where it is. This route builds the case in memory, runs one model call, and
// keeps nothing about the person — not a case, not an image, not an identifier. The one write it
// makes is a counter: a single key per day with no IP, no hash and no session in it, because
// without a cap one visitor can spend the free allowance the whole page depends on.
import test from 'node:test';
import assert from 'node:assert/strict';

import { DEMO_MODEL_CALLS_PER_DAY, demoCounterKey, onRequestPost, takeDemoCall } from '../functions/api/homz/demo-assess.js';

const origin = 'https://atlasworkbench.pages.dev';

function envWith({ model = true, stored = {} } = {}) {
  const writes = [];
  const store = { ...stored };
  const kv = {
    get: async (key) => (key in store ? store[key] : null),
    put: async (key, value) => { writes.push({ key, value }); store[key] = value; },
    delete: async (key) => { writes.push({ key, deleted: true }); delete store[key]; },
  };
  const env = {
    HOMZ_MODE: 'demo',
    HOMZ_KV: kv,
    GROQ_API_KEY: 'gsk_test_key_long_enough',
  };
  if (!model) delete env.GROQ_API_KEY;
  return { env, writes, store };
}

function request(body) {
  return new Request(origin + '/api/homz/demo-assess', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin },
    body: JSON.stringify(body),
  });
}

/* The answer carries an echo, because the guard reads it: without one the route refuses the
   reading, and with the field missing from the shaper it refused every reading. The echo here is
   the fixture's own sentence, which is what a correct reading repeats. */
const answer = JSON.stringify({
  echo: 'sore throat and fever for two days',
  severity_class: 'routine',
  differential: [{ condition: 'viral pharyngitis', why: 'sore throat and fever', dangerous: false }],
  tests: [{ kind: 'lab', name: 'throat swab', excludes: 'bacterial pharyngitis' }],
  missing: [],
  recommendation: 'otc',
  notes: 'draft',
});

function stubFetch(calls) {
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), body: init && init.body ? JSON.parse(init.body) : null });
    return {
      ok: true, status: 200, headers: { get: () => null },
      json: async () => ({ choices: [{ message: { content: answer } }] }),
    };
  };
  return () => { globalThis.fetch = original; };
}

/* The bug the served page showed on 26 December: the model answered, our echo guard withheld the
   answer, in both languages, on both fixtures. The guard was right and the shaper was wrong -
   shapeInitial dropped the echo field, so echoMatches saw an empty echo on every initial reading,
   and the retry for a missing echo went through the same shaper and came back missing again. These
   two tests pin the field and the two outcomes that depend on it. */
test('the initial shaper keeps the echo the guard checks', async () => {
  const { shapeInitial } = await import('../functions/api/homz/assess.js');
  const shaped = shapeInitial({ echo: 'sore throat and fever for two days', severity_class: 'routine', summary: 's', differential: [], tests: [] });
  assert.equal(shaped.echo, 'sore throat and fever for two days');
});

function stubFetchWith(content, calls) {
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), body: init && init.body ? JSON.parse(init.body) : null });
    return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ choices: [{ message: { content } }] }) };
  };
  return () => { globalThis.fetch = original; };
}

test('a reading whose echo names something the person did not say is refused, not shown', async () => {
  const { env } = envWith();
  const calls = [];
  const wrong = JSON.stringify({
    echo: 'chest pain for three days', severity_class: 'routine', summary: 's',
    differential: [{ condition: 'angina', why: 'chest pain', dangerous: true }], tests: [],
  });
  const restore = stubFetchWith(wrong, calls);
  try {
    const body = await (await onRequestPost({ request: request({ fixtureId: 'throat' }), env })).json();
    assert.equal(body.refused, 'echo_mismatch');
    assert.deepEqual(body.assessment.differential, [], 'a misread differential was shown');
  } finally { restore(); }
});

/* The Arabic twin is where the guard was born: «زوري بيوجعني وسخونية بقالي يومين» came back as
   chest pain on one run and back pain on another, and the English twin of the same picture came
   back correctly. So the Arabic case gets its own pair of tests, and the misread one is the exact
   historical failure. */
test('an Arabic reading that says chest pain for a sore throat is refused', async () => {
  const { env } = envWith();
  const calls = [];
  const misread = JSON.stringify({
    echo: 'ألم في الصدر', severity_class: 'urgent', summary: 's',
    differential: [{ condition: 'angina', why: 'chest pain', dangerous: true }], tests: [],
  });
  const restore = stubFetchWith(misread, calls);
  try {
    const body = await (await onRequestPost({ request: request({ fixtureId: 'throat-ar', lang: 'ar' }), env })).json();
    assert.equal(body.refused, 'echo_mismatch');
    assert.deepEqual(body.assessment.differential, []);
  } finally { restore(); }
});

test('an Arabic reading that repeats the words is shown', async () => {
  const { env } = envWith();
  const calls = [];
  const right = JSON.stringify({
    echo: 'زوري بيوجعني وسخونية بقالي يومين', severity_class: 'routine', summary: 's',
    differential: [{ condition: 'التهاب الحلق الفيروسي', why: 'ألم في الزور مع سخونية', dangerous: false }],
    tests: [{ test: 'مسحة الحلق', kind: 'lab', excludes: ['التهاب بكتيري'], why: 'يفرق بين السببين' }],
  });
  const restore = stubFetchWith(right, calls);
  try {
    const body = await (await onRequestPost({ request: request({ fixtureId: 'throat-ar', lang: 'ar' }), env })).json();
    assert.equal(body.refused, undefined, JSON.stringify(body).slice(0, 300));
    assert.equal(body.assessment.echo, 'زوري بيوجعني وسخونية بقالي يومين');
    assert.ok(body.assessment.differential.length > 0);
  } finally { restore(); }
});

/* Two failures seen on the served page on 26 December, both in Arabic and both non-deterministic:
   the model sometimes writes the level in Arabic («روتيني») and shapeInitial returned null, so the
   whole reading died as bad_json; and it sometimes paraphrases the complaint instead of quoting it,
   which the guard refused. Neither is a misread. */
test('a level written in Arabic is read as the level it names, not as a broken answer', async () => {
  const { shapeInitial } = await import('../functions/api/homz/assess.js');
  for (const [word, level] of [['روتيني', 'routine'], ['عاجل', 'urgent'], ['طارئ', 'emergency'], ['routine', 'routine'], ['URGENT', 'urgent']]) {
    const shaped = shapeInitial({ echo: 'x', severity_class: word, summary: 's', differential: [], tests: [] });
    assert.equal(shaped && shaped.severity_class, level, word);
  }
  /* A word that names no level is still refused, not guessed at. */
  assert.equal(shapeInitial({ echo: 'x', severity_class: 'متوسط', summary: 's', differential: [], tests: [] }), null);
});

test('a paraphrased echo gets one retry, and the quoted second answer is shown', async () => {
  const { env } = envWith();
  const calls = [];
  const paraphrased = JSON.stringify({
    echo: 'ألم في الزور مع حرارة', severity_class: 'روتيني', summary: 's',
    differential: [{ condition: 'التهاب الحلق', why: 'ألم', dangerous: false }], tests: [],
  });
  const quoted = JSON.stringify({
    echo: 'زوري بيوجعني وسخونية بقالي يومين', severity_class: 'روتيني', summary: 's',
    differential: [{ condition: 'التهاب الحلق', why: 'ألم', dangerous: false }], tests: [],
  });
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), body: init && init.body ? JSON.parse(init.body) : null });
    const content = calls.length === 1 ? paraphrased : quoted;
    return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ choices: [{ message: { content } }] }) };
  };
  try {
    const body = await (await onRequestPost({ request: request({ fixtureId: 'throat-ar', lang: 'ar' }), env })).json();
    assert.equal(calls.length, 2, 'the paraphrase was not retried');
    assert.equal(body.refused, undefined, JSON.stringify(body).slice(0, 300));
    assert.equal(body.assessment.echo, 'زوري بيوجعني وسخونية بقالي يومين');
    /* The retry asks for a quotation, not a description. */
    assert.match(JSON.stringify(calls[1].body), /copy the patient|quotation/i);
  } finally { globalThis.fetch = original; }
});

test('a reading that repeats the words is shown with its differential', async () => {
  const { env } = envWith();
  const calls = [];
  const restore = stubFetchWith(answer, calls);
  try {
    const body = await (await onRequestPost({ request: request({ fixtureId: 'throat' }), env })).json();
    assert.equal(body.refused, undefined, JSON.stringify(body).slice(0, 300));
    assert.ok(body.assessment.differential.length > 0, 'the reading came back empty');
    assert.equal(body.assessment.echo, 'sore throat and fever for two days');
  } finally { restore(); }
});

test('a demo request reaches the model and stores nothing but the counter', async () => {
  const { env, writes } = envWith();
  const calls = [];
  const restore = stubFetch(calls);
  try {
    const response = await onRequestPost({ request: request({ fixtureId: 'throat' }), env });
    const body = await response.json();
    assert.equal(response.status, 200, JSON.stringify(body));
    assert.equal(calls.length, 1, 'the model was not called exactly once');
    assert.equal(body.demo, true);
    assert.equal(body.persisted, false);
    assert.ok(body.assessment, 'no assessment came back');
    assert.equal(body.assessment.id, undefined, 'the reading carried an id');
    assert.match(body.notice, /Research-only fixed fictional case/);
    /* Two writes, and both are counters: the day's demo counter and the ladder's reservation for
       the provider that answered. Nothing about a person is in either. Before this change the
       route built its own environment from the Groq key alone, so the ladder never saw the call
       and up to five demo calls a day spent real requests that nothing counted. */
    assert.deepEqual(writes.map((w) => w.key).sort(), [demoCounterKey(), 'model_use:groq:' + new Date().toISOString().slice(0, 10)].sort(),
      'unexpected writes: ' + JSON.stringify(writes));
    assert.equal(writes.find((w) => w.key === demoCounterKey()).value, '1');
  } finally {
    restore();
  }
});

test('the counter is the only key anything touches, and it carries no identifier', async () => {
  const { env, writes } = envWith();
  const calls = [];
  const restore = stubFetch(calls);
  try {
    await onRequestPost({ request: request({ fixtureId: 'throat' }), env });
    for (const write of writes) {
      assert.match(write.key, /^(demo_calls:\d{4}-\d{2}-\d{2}|model_use:[a-z-]+:\d{4}-\d{2}-\d{2})$/, 'a write outside the counters: ' + write.key);
    }
    assert.ok(!JSON.stringify(writes).includes('headache'), 'the sentence reached the counter');
  } finally {
    restore();
  }
});

test('the daily cap refuses without calling the model', async () => {
  const { env, writes } = envWith({ stored: { [demoCounterKey()]: String(DEMO_MODEL_CALLS_PER_DAY) } });
  const calls = [];
  const restore = stubFetch(calls);
  try {
    const response = await onRequestPost({ request: request({ fixtureId: 'throat' }), env });
    const body = await response.json();
    assert.equal(response.status, 429);
    assert.equal(body.error, 'demo_cap_reached');
    assert.equal(calls.length, 0, 'the model was called past the cap');
    assert.equal(writes.length, 0, 'the cap still wrote');
  } finally {
    restore();
  }
});

test('takeDemoCall counts up to the cap and then stops', async () => {
  const { env } = envWith();
  const first = await takeDemoCall(env);
  assert.deepEqual([first.allowed, first.used], [true, 1]);
  const full = envWith({ stored: { [demoCounterKey()]: String(DEMO_MODEL_CALLS_PER_DAY - 1) } });
  const last = await takeDemoCall(full.env);
  assert.deepEqual([last.allowed, last.used], [true, DEMO_MODEL_CALLS_PER_DAY]);
  const over = await takeDemoCall(full.env);
  assert.equal(over.allowed, false);
});

test('arbitrary text, extra labs and invalid fixture ids never reach the model', async()=>{
 const {env,writes}=envWith(); const calls=[];const restore=stubFetch(calls);
 try{
  for(const data of [{intake:{story:'MUST_NOT_SEND'}},{fixtureId:'throat',labs:[{value:'MUST_NOT_SEND'}]},{fixtureId:'invalid'}]){
   const r=await onRequestPost({request:request(data),env});assert.equal(r.status,400);
  }
  const r=await onRequestPost({request:new Request(origin+'/api/homz/demo-assess',{method:'POST',headers:{origin:'https://other.example'},body:JSON.stringify({fixtureId:'throat'})}),env});assert.equal(r.status,403);
  assert.equal(calls.length,0);assert.equal(writes.length,0);
  const ok=await onRequestPost({request:request({fixtureId:'cough'}),env});assert.equal(ok.status,200);
  const payload=JSON.stringify(calls[0].body);assert.match(payload,/13.4/);assert.match(payload,/FICTIONAL/);assert.doesNotMatch(payload,/MUST_NOT_SEND/);
  const body=await ok.json();assert.equal(body.clinical_release,false);assert.equal(body.image_inference,false);assert.equal(body.prescription,null);
 }finally{restore()}
});
test('no key on the deployment says so instead of pretending to read the case', async () => {
  const { env } = envWith({ model: false });
  const calls = [];
  const restore = stubFetch(calls);
  try {
    const response = await onRequestPost({ request: request({ fixtureId: 'throat' }), env });
    assert.equal(response.status, 503);
    assert.equal(calls.length, 0);
  } finally {
    restore();
  }
});

// The KV free tier allows 100,000 reads a day and one write per second to the same key. Both
// limits sit under a single global counter, so the route has to survive them without turning a
// budget guard into a broken page.

test('a failed counter write refuses without spending the provider allowance', async()=>{
 const {env}=envWith(); env.HOMZ_KV.put=async()=>{throw Error('counter unavailable')};
 const calls=[];const restore=stubFetch(calls);
 try{const r=await onRequestPost({request:request({fixtureId:'throat'}),env});assert.equal(r.status,429);assert.equal(calls.length,0);}finally{restore()}
});
test('the counter is read once per ten seconds, not once per request', async () => {
  const { env } = envWith();
  const reads = [];
  const inner = env.HOMZ_KV.get;
  /* Only the demonstration's own counter is counted here. The ladder reads its own keys per call,
     which is a different budget with its own test. */
  env.HOMZ_KV.get = async (key) => { if (String(key).startsWith('demo_calls:')) reads.push(key); return inner(key); };
  const calls = [];
  const restore = stubFetch(calls);
  try {
    for (let i = 0; i < 5; i += 1) {
      const response = await onRequestPost({ request: request({ fixtureId: 'throat' }), env });
      assert.equal(response.status, 200);
    }
    assert.equal(reads.length, 1, 'the count was read ' + reads.length + ' times for 5 requests');
    assert.equal(calls.length, 5, 'every request still reached the model');
  } finally {
    restore();
  }
});

test('the reading notice is in the language of the page that asked', async () => {
  const { env } = envWith();
  const calls = [];
  const restore = stubFetch(calls);
  try {
    const ar = await (await onRequestPost({ request: request({ lang: 'ar', fixtureId: 'throat' }), env })).json();
    const en = await (await onRequestPost({ request: request({ lang: 'en', fixtureId: 'throat' }), env })).json();
    assert.match(ar.notice, /حالة وهمية ثابتة/);
    assert.match(en.notice, /Research-only fixed fictional case/);
    assert.ok(!/\d/.test(ar.notice), 'the Arabic notice carries no digits');
  } finally {
    restore();
  }
});

test('intake pages do not forward free text to the fixture endpoint', async()=>{const {readFile}=await import('node:fs/promises');for(const path of ['../atlas-homz/homzdoctor/app.js','../atlas-pages/homzdoctor.js']){const source=await readFile(new URL(path,import.meta.url),'utf8');assert.doesNotMatch(source,/demo-assess|runDemoReading/);}});

/* Changed deliberately on 26 December: the route now gets the deployment's whole environment, so a
   demonstration with no Groq key but a second provider configured is answered by that provider
   instead of a 503. That is the point of routing the demo through the same model path as the
   clinic - a free deployment that has Workers AI or OpenRouter and no Groq key should still be able
   to show the pipeline working, and the call should be counted by the ladder. */
test('the fixture route falls over to a configured second provider, and the ladder counts it', async()=>{
 const {env,writes}=envWith({model:false});env.OPENROUTER_API_KEY='stub-second-provider';
 const calls=[];const restore=stubFetch(calls);
 try {
  const r=await onRequestPost({request:request({fixtureId:'cough'}),env});
  const body=await r.json();
  assert.equal(r.status,200,JSON.stringify(body).slice(0,200));
  assert.ok(calls.length>=1,'the second provider was not asked');
  assert.match(calls[0].url,/openrouter/);
  assert.ok(writes.some((w)=>String(w.key).startsWith('model_use:openrouter:')),'the ladder did not count the call: '+JSON.stringify(writes));
 }finally{restore()}
});

test('preserve prior rule screen fixtures after removing arbitrary text from the demo model endpoint', async()=>{
 const {screen}=await import('../functions/api/homz/redflags.mjs');
 for(const story of ['headache for two days','التهاب في الزور وسخونية من تلات أيام'])assert.equal(screen(story).level,'routine');
});

test('the vague complaint is a fixture in both languages, and it stops at the floor', async () => {
  // The inverse probe, made runnable through the approved demo path. A complaint that names no
  // symptom does not reach the model at all now, so the fixture proves the stop rather than the
  // reading: no call, a sentence asking for the symptom, and nothing sent.
  for (const [fixtureId, expected, needle] of [
    ['vague-ar', '\u0645\u0634 \u062d\u0627\u0633\u0633 \u0628\u0646\u0641\u0633\u064a \u0643\u0648\u064a\u0633', '\u0625\u064a\u0647 \u0627\u0644\u0644\u064a \u0628\u064a\u0648\u062c\u0639\u0643'],
    ['vague-en', "I don't feel well", 'Say what hurts'],
  ]) {
    const calls = [];
    const restore = stubFetchWith(answer, calls);
    try {
      const body = await (await onRequestPost({ request: request({ fixtureId, lang: fixtureId === 'vague-ar' ? 'ar' : 'en' }), env: envWith().env })).json();
      assert.ok(body.fixture.intake.story.includes(expected), 'the fixture story is ' + body.fixture.intake.story);
      assert.equal(body.refused, 'needs_symptom', JSON.stringify(body).slice(0, 300));
      assert.equal(calls.length, 0, 'a model call was spent on a complaint with no symptom in it');
      assert.ok(body.assessment.summary.includes(needle), body.assessment.summary);
      assert.deepEqual(body.assessment.differential, []);
    } finally { restore(); }
  }
  const restore = stubFetchWith(answer, []);
  try {
    const body = await (await onRequestPost({ request: request({ fixtureId: 'throat' }), env: envWith().env })).json();
    assert.equal(body.fixture.intake.story, 'FICTIONAL: sore throat and fever for two days');
  } finally { restore(); }
});
