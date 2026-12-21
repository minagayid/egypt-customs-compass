import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';

/* Boots every route under functions/ the way the worker runs it, and asks each
   one for an answer.

   The rule this holds: no answer a reader can reach carries a string only a
   runtime failure produces. On 21 December the customs estimate route fetched
   the agreement coverage file from the path-only URL /data/customs/agreements.json;
   a worker cannot resolve that, fetch threw "Invalid URL", the route caught it
   and put the message in the answer's first note. Ninety-three tests passed,
   because every one of them called a handler with hand-made dependencies and
   none of them ran a route.

   So the fetch here behaves as the worker's does: a URL with no origin is an
   error, and nothing leaves the process. A route that needs a binding it does
   not have may answer 4xx or 503; that is fine. What it may not do is leak the
   failure into the answer. */

const ROOT = process.cwd();
const FUNCTIONS = join(ROOT, 'functions');
const ORIGIN = 'https://atlasworkbench.pages.dev';

/* Strings that only a runtime failure produces. A reader must never see one. */
const INTERNAL = [
  'Invalid URL',
  'is not a function',
  'is not defined',
  'Cannot read propert',
  'Cannot read properties',
  'undefined is not',
  'TypeError',
  'ReferenceError',
  'SyntaxError',
  'ECONNREFUSED',
  'fetch failed',
  'engine_failed',
  'Worker threw',
  'Unexpected token',
  'Maximum call stack',
];

function routes(dir = FUNCTIONS) {
  const found = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      found.push(...routes(path));
      continue;
    }
    if (!name.endsWith('.js')) continue;
    if (name === '_middleware.js') continue;
    found.push(path);
  }
  return found.sort();
}

/* functions/api/customs/estimate.js -> /api/customs/estimate
   functions/api/dentaloop/case.js   -> /api/dentaloop/case
   functions/customs/verified-register/[[asset]].js -> /customs/verified-register/anything */
function routePath(file) {
  let p = relative(FUNCTIONS, file).split(sep).join('/').replace(/\.js$/, '');
  p = p.replace(/\/index$/, '');
  p = p.replace(/\[\[([^\]]+)\]\]/g, 'anything');
  p = p.replace(/\[([^\]]+)\]/g, 'anything');
  return '/' + p;
}

/* The worker's rule, and no network: a relative URL throws, a known path is
   served from this checkout, anything else is a 404. */
function workerFetch(calls) {
  const impl = async (input) => {
    const url = String(input && input.url ? input.url : input);
    calls.push(url);
    let parsed;
    try {
      parsed = new URL(url);
    } catch {
      throw new TypeError(`Invalid URL: ${url}`);
    }
    const path = decodeURIComponent(parsed.pathname).replace(/^\/+/, '');
    if (!path || path.includes('..')) return new Response('not found', { status: 404 });
    try {
      const body = readFileSync(join(ROOT, path));
      return new Response(body, { status: 200 });
    } catch {
      return new Response('not found', { status: 404 });
    }
  };
  impl.calls = calls;
  return impl;
}

/* A route whose work only starts once it has something to work on needs a body
   that reaches that work: an empty object stops at the first shape check, and a
   broken core path would never be asked for an answer. */
const SAMPLES = {
  '/api/customs/estimate': { input: '8517130000', value: { invoice: 1000, currency: 'EGP' } },
};

async function dispatch(file) {
  const mod = await import(pathToFileURL(file).href);
  const path = routePath(file);
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = workerFetch(calls);
  try {
    const handler = mod.onRequestPost || mod.onRequest || mod.onRequestGet || mod.onRequestAll;
    if (typeof handler !== 'function') return { path, skipped: true, body: '', status: 0, calls };
    const sample = SAMPLES[path] ? JSON.stringify(SAMPLES[path]) : '{}';
    const init = { method: 'POST', headers: { 'content-type': 'application/json' }, body: sample };
    const request = new Request(ORIGIN + path, init);
    const context = {
      request,
      env: {},
      params: {},
      data: {},
      next: async () => new Response('next', { status: 404 }),
      waitUntil: () => {},
      passThroughOnException: () => {},
    };
    const answer = await Promise.race([
      Promise.resolve(handler(context)),
      new Promise((_, reject) => setTimeout(() => reject(new Error('no answer within 8s')), 8000)),
    ]);
    const body = answer && typeof answer.text === 'function' ? await answer.text() : String(answer);
    return { path, status: answer && answer.status, body, calls };
  } finally {
    globalThis.fetch = original;
  }
}

test('every route answers, and no answer carries a runtime failure', async (t) => {
  const files = routes();
  assert.ok(files.length >= 60, `expected the whole functions tree, found ${files.length} route files`);

  const problems = [];
  for (const file of files) {
    const name = relative(FUNCTIONS, file).split(sep).join('/');
    let result;
    try {
      result = await dispatch(file);
    } catch (e) {
      problems.push(`${name}: threw ${e && e.message}`);
      continue;
    }
    if (result.skipped) {
      problems.push(`${name}: exports no handler`);
      continue;
    }
    const body = String(result.body || '');
    for (const bad of INTERNAL) {
      if (body.includes(bad)) {
        const at = body.indexOf(bad);
        problems.push(`${name}: answer carries "${bad}" — ...${body.slice(Math.max(0, at - 60), at + 80).replace(/\s+/g, ' ')}...`);
        break;
      }
    }
    for (const url of result.calls) {
      if (!/^https?:\/\//.test(url)) problems.push(`${name}: asked fetch for a path-only URL ${url}`);
    }
  }
  assert.deepEqual(problems, [], `\n${problems.join('\n')}\n`);
});
