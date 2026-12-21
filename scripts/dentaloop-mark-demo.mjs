#!/usr/bin/env node
// Re-file the cases already in the DentaLoop store as demonstration cases.
//
// They were filed before a case carried an author, so none of them says who filed it and
// none of them is a clinic's work. This marks each one `state: "demo"` and keeps everything
// else exactly as it was: the reference, the chart, the versions, the scan. Nothing is
// deleted, and running it twice changes nothing the second time.
//
// Dry run (default, writes nothing):
//   CLOUDFLARE_ACCOUNT_ID=... ATLAS_ACCOUNTS_NAMESPACE=... CLOUDFLARE_API_TOKEN=... \
//     node scripts/dentaloop-mark-demo.mjs
// Apply:
//   ... node scripts/dentaloop-mark-demo.mjs --apply
//
// The token needs KV read and write on that one namespace. One operator at a time: KV has no
// transactions, and this rewrites records in place.

const PREFIX = 'dl:dentaloop:case:';

function config() {
  const account = String(process.env.CLOUDFLARE_ACCOUNT_ID || '');
  const namespace = String(process.env.ATLAS_ACCOUNTS_NAMESPACE || '');
  const token = String(process.env.CLOUDFLARE_API_TOKEN || '');
  if (!/^[\da-f]{32}$/i.test(account) || !/^[\da-f]{32}$/i.test(namespace) || !token) {
    throw new Error('CLOUDFLARE_ACCOUNT_ID, ATLAS_ACCOUNTS_NAMESPACE and CLOUDFLARE_API_TOKEN are required');
  }
  return { root: `https://api.cloudflare.com/client/v4/accounts/${account}/storage/kv/namespaces/${namespace}`, token };
}

async function call({ root, token }, method, path, value) {
  const res = await fetch(root + path, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(method === 'PUT' ? { 'content-type': 'text/plain; charset=utf-8' } : {}),
    },
    ...(method === 'PUT' ? { body: value } : {}),
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`KV ${method} ${path} failed (${res.status})`);
  if (method === 'PUT') return null;
  return res.text();
}

async function listAll(kv) {
  const names = [];
  let cursor = '';
  do {
    const page = JSON.parse(await call(kv, 'GET', '/keys?limit=1000&prefix=' + encodeURIComponent(PREFIX) + (cursor ? '&cursor=' + encodeURIComponent(cursor) : '')));
    if (!Array.isArray(page.result)) throw new Error('KV listing was not a list');
    for (const item of page.result) names.push(item.name);
    cursor = page.result_info && page.result_info.cursor ? page.result_info.cursor : '';
  } while (cursor);
  return names;
}

function stateOf(record) {
  if (record && record.state) return record.state;
  if (record && record.demo === true) return 'demo';
  return record && record.by_user ? 'open' : 'unclaimed';
}

const apply = process.argv.includes('--apply');

try {
  const kv = config();
  const keys = await listAll(kv);
  if (!keys.length) {
    console.log(`No cases under ${PREFIX}. Nothing to do.`);
    process.exit(0);
  }
  console.log(`${keys.length} case(s) under ${PREFIX}${apply ? '' : ' (dry run: nothing is written)'}`);
  let changed = 0;
  for (const key of keys) {
    const raw = await call(kv, 'GET', '/values/' + encodeURIComponent(key));
    let record;
    try { record = JSON.parse(raw); } catch { console.log(`  ${key}: not JSON, left alone`); continue; }
    const before = stateOf(record);
    const reference = record.reference || key.split(':').pop();
    if (before === 'demo' && record.demo === true) {
      console.log(`  ${reference}: already demo, left alone`);
      continue;
    }
    const after = { ...record, state: 'demo', demo: true, state_at: new Date().toISOString() };
    if (apply) await call(kv, 'PUT', '/values/' + encodeURIComponent(key), JSON.stringify(after));
    changed += 1;
    console.log(`  ${reference}: ${before} -> demo${apply ? '' : ' (not written)'}`);
  }
  console.log(apply ? `Marked ${changed} case(s) as demo. Nothing was deleted.` : `Would mark ${changed} case(s) as demo. Run again with --apply.`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
