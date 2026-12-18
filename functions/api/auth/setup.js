// What this deployment allows, so a page never offers a door that is shut.
// Public on purpose: it says whether registration is open and whether the store is bound.
import { getKV, json, signupOpen } from './_lib.mjs';

export async function onRequestGet({ env }) {
  let storage = true;
  try { getKV(env); } catch { storage = false; }
  return json({ signup: signupOpen(env), storage });
}
