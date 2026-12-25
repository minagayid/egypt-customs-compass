#!/usr/bin/env node
// Owner-only provisioning with public registration left unchanged. Use one authorized
// operator at a time: Cloudflare KV does not provide a conditional create or transactions.
// Inject CLOUDFLARE_API_TOKEN and ATLAS_ACCOUNT_PASSWORD from an approved secret store.
// Account and namespace IDs: CLOUDFLARE_ACCOUNT_ID and ATLAS_ACCOUNTS_NAMESPACE.
// Example: node scripts/account-create.mjs --email name@example.test --name Reviewer --tenant customs
import { pathToFileURL } from 'node:url';
import {
  emailKey, userKey, memberKey, sha256Hex, hashPassword, ITERATIONS,
  newSalt, normaliseEmail, randomId, validEmail, MIN_PASSWORD, tenantOf,
} from '../functions/api/auth/_lib.mjs';

function parse(argv) {
  const args = new Map();
  /* --no-password is a bare switch, not a pair: it says this account has no password at all, so
     there is no secret to supply and none to handle. Everything else takes a value. */
  const rest = [];
  for (const arg of argv) {
    if (arg === '--no-password') args.set('--no-password', 'true');
    else rest.push(arg);
  }
  argv = rest;
  for (let i = 0; i < argv.length; i += 2) {
    const flag = argv[i], value = argv[i + 1];
    if (!['--email', '--name', '--org', '--tenant'].includes(flag) || args.has(flag) ||
        typeof value !== 'string' || value.startsWith('--')) throw new Error('Invalid account options');
    args.set(flag, value);
  }
  return Object.fromEntries([...args].map(([key, value]) => [key.slice(2), value]));
}

export async function provisionAccount(store, input, password) {
  const email = normaliseEmail(input.email);
  const name = String(input.name ?? '').trim();
  const org = String(input.org ?? '').trim();
  const tenant = tenantOf(input.tenant)?.id;
  if (!validEmail(email) || name.length < 2 || name.length > 120 || org.length > 120 || !tenant)
    throw new Error('Invalid email, name, organisation or tenant');
  /* No password means no password field: not an empty string and not a placeholder hash, because
     the sign-in route reads an absent hash as "no password" and claims the account on a verified
     Google address instead. A hash of an empty password would be a real password. */
  const passwordless = input['no-password'] === 'true';
  if (!passwordless && (typeof password !== 'string' || password.length < MIN_PASSWORD || password.length > 256))
    throw new Error('Password does not meet the account limits');

  const lookup = emailKey(await sha256Hex(email));
  if (await store.has(lookup))
    throw new Error('Account already indexed; no changes made');

  const id = randomId(), salt = newSalt(), now = new Date().toISOString();
  const user = passwordless
    ? {id, email, name, org, epoch: 0, created_at: now, verified_at: null}
    : {id, email, name, org, salt, iterations: ITERATIONS,
       hash: await hashPassword(password, salt), epoch: 0, created_at: now, verified_at: null};
  const membership = {tenant, user_id: id, role: 'member', joined_at: now};

  // Publish the index last so a partial prior write cannot sign anyone in.
  // No destructive cleanup or blind retries after an incomplete/uncertain write.
  try {
    await store.put(userKey(id), JSON.stringify(user));
    await store.put(memberKey(tenant, id), JSON.stringify(membership));
    await store.put(lookup, id);
  } catch {
    throw new Error('Provisioning incomplete or uncertain; verify KV metadata securely before retrying');
  }
  return {id, tenant};
}

export function cloudflareKV({account, namespace, token, request = fetch}) {
  if (!/^[\da-f]{32}$/i.test(account) || !/^[\da-f]{32}$/i.test(namespace) || !token)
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
      // A partial/truncated listing is not evidence the requested account is absent.
      if (page.result_info?.cursor) throw new Error('Cloudflare KV lookup incomplete');
      return false;
    },
    put: async (key, value) => { await call('PUT', root + '/values/' + encodeURIComponent(key), value); },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result = await provisionAccount(cloudflareKV({account: process.env.CLOUDFLARE_ACCOUNT_ID ?? '',
      namespace: process.env.ATLAS_ACCOUNTS_NAMESPACE ?? '', token: process.env.CLOUDFLARE_API_TOKEN ?? ''}),
      parse(process.argv.slice(2)), process.env.ATLAS_ACCOUNT_PASSWORD);
    console.log(`Provisioning accepted for ${result.tenant}; verify private sign-in after KV propagation.`);
  } catch (err) {
    console.error(err.message);
    process.exitCode = 1;
  }
}
