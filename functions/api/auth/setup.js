// What this deployment allows, so a page never offers a door that is shut.
// Public on purpose: it says whether registration is open, whether the store is bound,
// whether the store holds an account at all, and whether Google sign-in is set up. None of
// that is about any one person. The Google client id is public by design: it is in every
// page that shows Google's own button, and it is not a secret to keep.
import { accountsExist, getKV, googleConfig, json, signupOpen, TENANTS, tenantOf } from './_lib.mjs';

export async function onRequestGet({ request, env }) {
  const params = request ? new URL(request.url).searchParams : null;
  const asked = params?.get('tenant');
  const tenant = tenantOf(asked);
  const view = params?.get('view');
  // Config probes need no account state. When signup is open, neither the
  // header nor the account form needs it either. Keep the full default API.
  const skipAccounts = tenant && (view === 'config' ||
    (view === 'entry' && signupOpen(env, tenant.id)));
  let storage = true;
  let accounts = null;
  try {
    getKV(env);
    if (!skipAccounts) accounts = await accountsExist(env);
  } catch { storage = false; }
  // The Google button is offered only when the deployment can actually finish the sign-in:
  // a client id for Google's own button, plus the Firebase project and key the exchange needs.
  // The names are resolved in one place, from the site-specific ones the project already holds.

  /* A read that names no site used to answer about a default that does not exist: the client id
   * is per site now, so a bare call reported google:false on a deployment where Google works.
   * Anything reading that surface - a gate, a person, another agent - was told the feature was
   * off. So a bare read answers for the deployment instead: every site it serves, and a top-level
   * flag that is true only when all of them can finish a Google sign-in. A named read answers for
   * that one site, as it always did. */
  if (!tenant) {
    const tenants = {};
    for (const id of Object.keys(TENANTS)) {
      const g = googleConfig(env, id);
      tenants[id] = {
        signup: storage && signupOpen(env, id),
        google: storage && Boolean(g.clientId && g.projectId && g.webApiKey),
      };
    }
    const ids = Object.keys(tenants);
    return json({
      tenant_required: true,
      signup: storage && ids.length > 0 && ids.every((id) => tenants[id].signup),
      storage, accounts,
      google: storage && ids.length > 0 && ids.every((id) => tenants[id].google),
      google_client_id: null,
      tenants,
    });
  }

  const google = googleConfig(env, tenant.id);
  const googleClientId = google.clientId;
  const googleReady = Boolean(google.clientId && google.projectId && google.webApiKey);
  return json({
    signup: storage && signupOpen(env, asked),
    storage, accounts,
    google: storage && googleReady,
    google_client_id: storage && googleReady ? googleClientId : null,
  });
}
