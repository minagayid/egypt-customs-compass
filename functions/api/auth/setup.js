// What this deployment allows, so a page never offers a door that is shut.
// Public on purpose: it says whether registration is open, whether the store is bound,
// and whether the store holds an account at all. None of that is about any one person.
import { accountsExist, getKV, json, signupOpen } from './_lib.mjs';

export async function onRequestGet({ request, env }) {
  let storage = true;
  let accounts = null;
  try {
    getKV(env);
    accounts = await accountsExist(env);
  } catch { storage = false; }
  return json({ signup: storage && signupOpen(env, request ? new URL(request.url).searchParams.get('tenant') : null), storage, accounts });
}
