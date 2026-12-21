import { demoRefusal, fail, isDemo, json } from '../_lib.mjs';

// Accounts are provisioned by an operator; the browser can never create a clinician.
export async function onRequestGet({ env }) {
  return isDemo(env) ? demoRefusal() : json({ needs_setup: false });
}
export async function onRequestPost({ env }) {
  return isDemo(env) ? demoRefusal() : fail(403, 'provisioning_disabled', 'Clinician accounts are provisioned by the clinic.');
}
