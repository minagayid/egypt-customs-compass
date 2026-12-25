// What this deployment allows, so a page never offers a door that is shut.
// Public on purpose: it says whether registration is open, whether the store is bound,
// whether the store holds an account at all, and whether Google sign-in is set up. None of
// that is about any one person. The Google client id is public by design: it is in every
// page that shows Google's own button, and it is not a secret to keep.
import { accountsExist, getKV, googleConfig, json, signupOpen, tenantOf } from './_lib.mjs';

export async function onRequestGet({ request, env }) {
  let storage = true;
  let accounts = null;
  try {
    getKV(env);
    accounts = await accountsExist(env);
  } catch { storage = false; }
  // The Google button is offered only when the deployment can actually finish the sign-in:
  // a client id for Google's own button, plus the Firebase project and key the exchange needs.
  // The names are resolved in one place, from the site-specific ones the project already holds.
  const tenant = request ? tenantOf(new URL(request.url).searchParams.get('tenant')) : null;
  const google = googleConfig(env, tenant ? tenant.id : '');
  const googleClientId = google.clientId;
  const googleReady = Boolean(google.clientId && google.projectId && google.webApiKey);
  return json({
    signup: storage && signupOpen(env, request ? new URL(request.url).searchParams.get('tenant') : null),
    storage, accounts,
    google: storage && googleReady,
    google_client_id: storage && googleReady ? googleClientId : null,
  });
}
