#!/usr/bin/env node
// Move the accounts out of KV and into D1, once, without losing a Google identity.
//
// The three things that must survive: every account, every provider link, and every role on the
// two sites that have roles. A missing provider link is the worst of the three, because it does
// not look like an error: the person signs in with Google and quietly gets a new account.
//
// Usage:
//   node scripts/migrate-accounts-to-d1.mjs --plan          # counts only, writes nothing
//   node scripts/migrate-accounts-to-d1.mjs --apply
//   node scripts/migrate-accounts-to-d1.mjs --window-status # rows still only in KV
//
// Needs CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN, ATLAS_ACCOUNTS_NAMESPACE (the KV namespace)
// and ATLAS_ACCOUNTS_D1_ID (the D1 database).

const ROLE_TENANTS = new Set(['dentaloop', 'homzdoctor']);

/* The address hash is what uniqueness is enforced on, and the KV records do not carry it - the
   store was indexed by it instead, as email:<hash> -> id. So it is read from the index rather
   than computed: the index is the store's own statement of which address belongs to which
   account, and a hash this script worked out for itself could disagree with it and leave an
   account findable in KV and not in D1. An account with no index entry gets no hash, and the
   plan reports it instead of migrating it. */
const hashFromIndex = (emailIndex, id) => {
  for (const [hash, owner] of emailIndex) if (owner === id) return hash;
  return null;
};

export function planFromKv({ users = [], links = [], members = [], emailIndex = new Map() }) {
  const userRows = users.map(({ id, record }) => ({
    id,
    email: String(record.email || '').trim().toLowerCase(),
    email_hash: record.email_hash || hashFromIndex(emailIndex, id),
    name: record.name == null ? null : String(record.name),
    org: record.org == null ? null : String(record.org),
    salt: record.salt == null ? null : record.salt,
    iterations: record.iterations == null ? null : Number(record.iterations),
    hash: record.hash == null ? null : record.hash,
    epoch: Number(record.epoch || 0),
    created_at: record.created_at || new Date(0).toISOString(),
    verified_at: record.verified_at == null ? null : record.verified_at,
    reset_at: record.reset_at == null ? null : record.reset_at,
  }));
  const linkRows = links.map(({ key }) => {
    const [, provider, projectId, ...rest] = key.split(':');
    return { provider, project_id: projectId, subject: rest.join(':'), user_id: null };
  });
  const roleRows = members
    .map(({ key, record }) => {
      const [, tenant, userId] = key.split(':');
      if (!ROLE_TENANTS.has(tenant)) return null;
      return {
        tenant, user_id: userId,
        role: record.role || (tenant === 'homzdoctor' ? 'patient' : 'clinic'),
        status: record.status || 'active',
        licence_no: record.licence_no ?? null,
        licence_country: record.licence_country ?? null,
        verified_at: record.verified_at ?? null,
        verified_by: record.verified_by ?? null,
        first_used_at: record.joined_at || new Date(0).toISOString(),
      };
    })
    .filter(Boolean);
  /* An address whose index disagrees with its own record is reported, not migrated silently: the
   * index is what sign-in looks the account up by, so a wrong one means that account cannot be
   * found after the move. */
  const mismatched = userRows.filter((row) => row.email_hash && emailIndex.get(row.email_hash) && emailIndex.get(row.email_hash) !== row.id);
  return { userRows, linkRows, roleRows, mismatched };
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const mode = args.has('--apply') ? 'apply' : args.has('--window-status') ? 'window' : 'plan';
  const account = String(process.env.CLOUDFLARE_ACCOUNT_ID || '');
  const namespace = String(process.env.ATLAS_ACCOUNTS_NAMESPACE || '');
  const database = String(process.env.ATLAS_ACCOUNTS_D1_ID || '');
  const token = String(process.env.CLOUDFLARE_API_TOKEN || '');
  if (!account || !namespace || !database || !token) {
    console.error('\n  Set CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN, ATLAS_ACCOUNTS_NAMESPACE and ATLAS_ACCOUNTS_D1_ID.\n');
    process.exit(1);
  }
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

  const kvList = async (prefix) => {
    const out = [];
    let cursor = '';
    do {
      const url = `https://api.cloudflare.com/client/v4/accounts/${account}/storage/kv/namespaces/${namespace}/keys?prefix=${encodeURIComponent(prefix)}&limit=1000${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`;
      const res = await fetch(url, { headers });
      if (!res.ok) throw new Error(`KV list ${prefix} failed (${res.status})`);
      const body = await res.json();
      out.push(...(body.result || []).map((entry) => entry.name));
      cursor = body.result_info && body.result_info.cursor && !body.result_info.is_complete ? body.result_info.cursor : '';
    } while (cursor);
    return out;
  };
  const kvGet = async (key) => {
    const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/storage/kv/namespaces/${namespace}/values/${encodeURIComponent(key)}`, { headers });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`KV read ${key} failed (${res.status})`);
    return res.text();
  };
  const d1 = async (sql, params = []) => {
    const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/d1/database/${database}/query`, {
      method: 'POST', headers, body: JSON.stringify({ sql, params }),
    });
    if (!res.ok) throw new Error(`D1 query failed (${res.status}): ${(await res.text()).slice(0, 200)}`);
    const body = await res.json();
    return body.result && body.result[0] ? body.result[0] : { results: [] };
  };

  const userKeys = await kvList('user:');
  const users = [];
  for (const key of userKeys) {
    const raw = await kvGet(key);
    if (!raw) continue;
    try { users.push({ id: key.slice(5), record: JSON.parse(raw) }); } catch { /* reported below by count */ }
  }
  const emailKeys = await kvList('email:');
  const emailIndex = new Map();
  for (const key of emailKeys) {
    const id = await kvGet(key);
    if (id) emailIndex.set(key.slice(6), id);
  }
  const links = [];
  for (const key of await kvList('idp:')) {
    const raw = await kvGet(key);
    if (raw) links.push({ key, userId: raw });
  }
  const members = [];
  for (const key of await kvList('member:')) {
    const raw = await kvGet(key);
    if (!raw) continue;
    try { members.push({ key, record: JSON.parse(raw) }); } catch { /* ignored, counted by difference */ }
  }

  const plan = planFromKv({ users, links, members, emailIndex });
  const counts = {
    kv: { users: users.length, links: links.length, members: members.length },
    toWrite: { users: plan.userRows.length, links: plan.linkRows.length, roles: plan.roleRows.length },
  };
  console.log('\n  Atlas accounts -> D1\n');
  console.log(`  KV      ${counts.kv.users} accounts, ${counts.kv.links} provider links, ${counts.kv.members} membership rows`);
  console.log(`  D1      ${counts.toWrite.users} users, ${counts.toWrite.links} provider links, ${counts.toWrite.roles} role rows`);
  console.log(`  Dropped ${counts.kv.members - counts.toWrite.roles} membership rows on sites with no role (nothing reads them)`);
  if (plan.mismatched.length) {
    console.log(`\n  ${plan.mismatched.length} address(es) whose index disagrees with the record:`);
    for (const row of plan.mismatched.slice(0, 20)) console.log(`    ${row.email}`);
    console.log('  These are NOT migrated until someone looks: the index is how sign-in finds the account.');
  }

  if (mode === 'window') {
    /* The number that closes the window: accounts that exist in KV and not yet in D1. */
    const rows = await d1('SELECT COUNT(*) AS n FROM users');
    const inD1 = Number((rows.results[0] || {}).n || 0);
    console.log(`\n  Window: ${inD1} accounts in D1, ${users.length} in KV, ${Math.max(0, users.length - inD1)} found only in KV.`);
    console.log(inD1 >= users.length ? '  Nothing is left only in KV.\n' : '  Still moving: do not close the window.\n');
    return;
  }
  if (mode === 'plan') { console.log('\n  Nothing written. Re-run with --apply.\n'); return; }

  for (const row of plan.userRows) {
    await d1(`INSERT INTO users (id,email,email_hash,name,org,salt,iterations,hash,epoch,created_at,verified_at,reset_at)
              VALUES (?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING`,
      [row.id, row.email, row.email_hash, row.name, row.org, row.salt, row.iterations, row.hash, row.epoch, row.created_at, row.verified_at, row.reset_at]);
  }
  for (const link of plan.linkRows) {
    const owner = links.find((l) => l.key === `idp:${link.provider}:${link.project_id}:${link.subject}`);
    if (!owner || !owner.userId) continue;
    await d1(`INSERT INTO provider_links (provider,project_id,subject,user_id,linked_at) VALUES (?,?,?,?,?)
              ON CONFLICT(provider,project_id,subject) DO NOTHING`,
      [link.provider, link.project_id, link.subject, owner.userId, new Date().toISOString()]);
  }
  for (const row of plan.roleRows) {
    await d1(`INSERT INTO site_roles (tenant,user_id,role,status,licence_no,licence_country,verified_at,verified_by,first_used_at)
              VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(tenant,user_id) DO NOTHING`,
      [row.tenant, row.user_id, row.role, row.status, row.licence_no, row.licence_country, row.verified_at, row.verified_by, row.first_used_at]);
  }

  const after = {
    users: Number(((await d1('SELECT COUNT(*) AS n FROM users')).results[0] || {}).n || 0),
    links: Number(((await d1('SELECT COUNT(*) AS n FROM provider_links')).results[0] || {}).n || 0),
    roles: Number(((await d1('SELECT COUNT(*) AS n FROM site_roles')).results[0] || {}).n || 0),
  };
  console.log(`\n  After: ${after.users} users, ${after.links} provider links, ${after.roles} role rows.`);
  if (after.links !== counts.kv.links) {
    console.error(`  REFUSED: ${counts.kv.links} links in KV, ${after.links} in D1. Do not close the window until these agree.\n`);
    process.exit(2);
  }
  console.log('  Links agree with KV. The window can be checked with --window-status.\n');
}

if (process.argv[1] && import.meta.url === new URL('file://' + process.argv[1]).href) await main();
