// What this deployment allows, so a page never offers a door that is shut.
// Public on purpose: it says whether registration is open, whether the store is bound,
// and whether the store holds an account at all. None of that is about any one person.
import { accountsExist, getKV, json, signupOpen } from './_lib.mjs';

export async function onRequestGet({ env }) {
  let storage = true;
  let accounts = null;
  try {
    getKV(env);
    accounts = await accountsExist(env);
  } catch { storage = false; }
  return json({ signup: signupOpen(env), storage, accounts });
}
