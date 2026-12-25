// The store the owner scripts write, and the store the product reads.
//
// Accounts live in D1. These scripts used to write KV keys directly, which produced an account
// that only the legacy fallback could find: absent from the users table, absent from the counts,
// and outside the rows the delete route treats as an account. A script that reports success while
// the product's own lookup cannot see the row is the defect this file removes.
//
//   CLOUDFLARE_ACCOUNT_ID=... ATLAS_ACCOUNTS_D1_ID=... CLOUDFLARE_API_TOKEN=... \
//     [ATLAS_ACCOUNTS_NAMESPACE=...] node scripts/account-create.mjs ...
//
// ATLAS_ACCOUNTS_NAMESPACE is optional and only ever a mirror: when it is set the scripts write
// the legacy keys after the D1 row, so the read-both window still resolves an account that was
// made before the move. Nothing here treats the mirror as the record of truth.

const HEX32 = /^[\da-f]{32}$/i;
/* D1 database ids are issued as dashed UUIDs, and that is the form the REST endpoint accepts: the
 * same id with the dashes removed answers 400. The check here accepted only 32 bare hex characters,
 * so a real database id was refused by the tooling while the API refused its undashed twin - every
 * owner script was unusable against the database it was written for. Both forms are accepted now,
 * and the undashed one is written back into the form the API takes. */
const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;

export function d1DatabaseId(value) {
  const raw = String(value || '');
  if (UUID.test(raw)) return raw;
  if (!HEX32.test(raw)) return '';
  return `${raw.slice(0, 8)}-${raw.slice(8, 12)}-${raw.slice(12, 16)}-${raw.slice(16, 20)}-${raw.slice(20)}`;
}

/* A D1 database over the REST endpoint, in the shape the Workers binding has: prepare().bind()
   with first/all/run, plus batch. */
export function cloudflareD1({account, database, token, request = fetch}) {
  const databaseId = d1DatabaseId(database);
  if (!HEX32.test(String(account || '')) || !databaseId || !token)
    throw new Error('Authorized Cloudflare account ID, D1 database ID and scoped token required');
  const url = `https://api.cloudflare.com/client/v4/accounts/${account}/d1/database/${databaseId}/query`;

  async function call(sql, params) {
    let res;
    try {
      res = await request(url, {
        method: 'POST',
        headers: {Authorization: `Bearer ${token}`, 'content-type': 'application/json'},
        body: JSON.stringify({sql, params}),
        redirect: 'error', signal: AbortSignal.timeout(10000),
      });
    } catch { throw new Error('Cloudflare D1 request did not complete'); }
    if (!res.ok) throw new Error(`Cloudflare D1 query failed (${res.status})`);
    const body = await res.json().catch(() => null);
    if (body?.success !== true) throw new Error('Cloudflare D1 query not confirmed');
    const result = Array.isArray(body.result) ? body.result[0] : body.result;
    if (!result || typeof result !== 'object') throw new Error('Cloudflare D1 result invalid');
    return result;
  }

  function prepare(sql) {
    let params = [];
    const statement = {
      bind(...values) { params = values; return statement; },
      async first(column) {
        const row = (await call(sql, params)).results?.[0] ?? null;
        if (!row) return null;
        return column ? row[column] : row;
      },
      async all() {
        const result = await call(sql, params);
        return {results: result.results || [], success: true, meta: result.meta || {}};
      },
      async run() {
        const result = await call(sql, params);
        return {success: true, meta: result.meta || {}};
      },
    };
    return statement;
  }

  return {
    prepare,
    /* The binding's batch is one transaction. Over REST each statement is its own request, so this
       is sequential and atomic is false: a caller that needs both rows to land together must look
       at what landed and say so. The scripts below do, rather than retrying blind. */
    async batch(statements) {
      const out = [];
      for (const statement of statements) out.push(await statement.run());
      return out;
    },
    atomic: false,
  };
}

/* The legacy namespace, for the mirror only. */
export function cloudflareKV({account, namespace, token, request = fetch}) {
  if (!HEX32.test(String(account || '')) || !HEX32.test(String(namespace || '')) || !token)
    throw new Error('Authorized Cloudflare account ID, bound namespace ID and scoped token required');
  const root = `https://api.cloudflare.com/client/v4/accounts/${account}/storage/kv/namespaces/${namespace}`;
  async function call(method, url, value) {
    let res;
    try {
      res = await request(url, {
        method, headers: {
          Authorization: `Bearer ${token}`,
          ...(method === 'PUT' ? {'content-type': 'text/plain; charset=utf-8'} : {}),
        },
        ...(method === 'PUT' ? {body: value} : {}),
        redirect: 'error', signal: AbortSignal.timeout(10000),
      });
    } catch { throw new Error('Cloudflare KV request did not complete'); }
    if (!res.ok) throw new Error(`Cloudflare KV ${method} failed (${res.status})`);
    const body = await res.json().catch(() => null);
    if (body?.success !== true) throw new Error(`Cloudflare KV ${method} not confirmed`);
    return body;
  }
  return {
    async has(key) {
      const suffix = `?limit=10&prefix=${encodeURIComponent(key)}`;
      const page = await call('GET', root + '/keys' + suffix);
      if (!Array.isArray(page.result)) throw new Error('Cloudflare KV result invalid');
      if (page.result.some((item) => item?.name === key)) return true;
      if (page.result_info?.cursor) throw new Error('Cloudflare KV lookup incomplete');
      return false;
    },
    put: async (key, value) => { await call('PUT', root + '/values/' + encodeURIComponent(key), value); },
  };
}

/* What the scripts hand to the auth library: an env with the D1 binding, and the KV binding only
   when a mirror was asked for. `db` is required: a run with no database is refused here rather
   than half-succeeding somewhere else. */
export function storeFromEnv(env = process.env) {
  const account = String(env.CLOUDFLARE_ACCOUNT_ID || '');
  const database = String(env.ATLAS_ACCOUNTS_D1_ID || '');
  const token = String(env.CLOUDFLARE_API_TOKEN || '');
  const namespace = String(env.ATLAS_ACCOUNTS_NAMESPACE || '');
  if (!database || !token)
    throw new Error('CLOUDFLARE_ACCOUNT_ID, ATLAS_ACCOUNTS_D1_ID and CLOUDFLARE_API_TOKEN are required: accounts are written to D1, never to KV alone');
  const db = cloudflareD1({account, database, token});
  const kv = namespace ? cloudflareKV({account, namespace, token}) : null;
  return {db, kv};
}

export function accountsEnv(store) {
  if (!store || !store.db) throw new Error('A D1 database is required: accounts are not written to KV alone');
  return {ATLAS_ACCOUNTS_DB: store.db, ...(store.kv ? {ATLAS_ACCOUNTS_KV: store.kv} : {})};
}
