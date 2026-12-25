import { demoRefusal, fail, isDemo, json } from '../_lib.mjs';
import { resolveClinician } from './_access.mjs';

// Accounts are provisioned by an operator; the browser can never create a clinician.
//
// The answer also says who is asking. The landing page's clinician door reads it to choose its own
// label: the served page carries the sign-in wording, and only an answer naming the visitor as a
// signed-in reviewer turns that into the queue wording. A demonstration refuses the question
// entirely, so its door keeps the sign-in label and opens the sign-in surface.
//
// `signed_in` means the caller resolved to a person this deployment's clinic grants name, which is
// the same check every clinic route makes before it shows a case. Anything that cannot be checked
// answers as a stranger: a store that will not read is not a session, and a label is not worth
// claiming one for.
export async function onRequestGet({ env, request }) {
  if (isDemo(env)) return demoRefusal();
  let person = null;
  try {
    const access = await resolveClinician(env, request);
    person = access.ok ? access.person : null;
  } catch {
    person = null;
  }
  return json({ needs_setup: false, signed_in: Boolean(person) });
}
export async function onRequestPost({ env }) {
  return isDemo(env) ? demoRefusal() : fail(403, 'provisioning_disabled', 'Clinician accounts are provisioned by the clinic.');
}
