// Pure release policy for the first, nonmedical account cohort. Easy to test without readers or credentials.
import {isAtlasTenant} from './tenants.mjs';
const PUBLIC_REFERENCE_TOOLS = new Set(['genopedia', 'innovator']);
export function eligibility(env, tenant) {
  if (!PUBLIC_REFERENCE_TOOLS.has(tenant) &&
      !(isAtlasTenant(tenant) && env?.ATLAS_VERIFIED_PAGES_TENANT===tenant)) return false;
  return env?.ATLAS_VERIFIED_LOGIN_STAGE === 'isolated-preview' &&
    typeof env.ATLAS_VERIFIED_LOGIN_TENANT === 'string' && env.ATLAS_VERIFIED_LOGIN_TENANT === tenant;
}

export async function verifiedAccountKey(identity, tenant) {
  if (!isAtlasTenant(tenant) ||
      identity?.provider !== 'firebase' || !identity.projectId || !identity.subject) return null;
  const data = new TextEncoder().encode(JSON.stringify(['atlas-verified-account-v1', tenant, identity.provider, identity.projectId, identity.subject]));
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  return 'verified:' + Array.from(bytes, b => b.toString(16).padStart(2,'0')).join('');
}
