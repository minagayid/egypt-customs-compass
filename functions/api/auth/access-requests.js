// The owner's view of the access requests: who asked, for which site, and when.
//
// Owner only, with the same token the other owner routes compare, because the list carries
// addresses that belong to other people. A request that has been dealt with is deleted by the
// owner's own tooling; this route only reads.
import { TENANTS, fail, getKV, json, ownerOnly, tenantOf } from './_lib.mjs';

export async function onRequestGet({ request, env }) {
  if (!(await ownerOnly(env, request))) {
    return fail(403, 'owner_only', 'The list of access requests is the owner\'s to read.');
  }
  const only = new URL(request.url).searchParams.get('tenant');
  const tenants = only ? [tenantOf(only)].filter(Boolean) : Object.values(TENANTS);
  if (only && !tenants.length) return fail(400, 'bad_tenant', 'Choose a site.');
  const kv = getKV(env);
  const sites = [];
  for (const tenant of tenants) {
    const listed = await kv.list({ prefix: `access_request:${tenant.id}:` });
    const requests = [];
    for (const key of listed.keys) {
      const raw = await kv.get(key.name);
      if (!raw) continue;
      try {
        const record = JSON.parse(raw);
        requests.push({ email: record.email, at: record.at });
      } catch { /* a record that cannot be read is not shown as if it were a request */ }
    }
    requests.sort((a, b) => String(a.at).localeCompare(String(b.at)));
    sites.push({ tenant: tenant.id, name: tenant.name, pending: requests.length, requests });
  }
  return json({ sites, total: sites.reduce((sum, site) => sum + site.pending, 0) });
}
