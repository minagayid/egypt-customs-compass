// One answer to one question: may this request read this case?
//
// Two ways in, and the link is still one of them.
//
//   - the link: a case is opened by its id plus the token that came with it. That is how the
//     public demonstration works, because a demonstration has no accounts, and an old link keeps
//     working exactly as it did;
//   - the account: when the deployment has HOMZ_CASE_OWNERSHIP on and the case was filed by a
//     signed-in account, that account opens it without the link. Turning the flag on ADDS this
//     way in; it does not take the link away from anyone.
//
// Every route that reads a case asks this, including the photograph route. The rule is written
// once on purpose: a second copy of it in another route is how the two come to disagree, and the
// one that disagrees will be the one nobody looked at.
import { getCase, ownershipOn, sha256Hex, timingSafeEqualHex } from './_lib.mjs';
import { caseOwner } from './clinic/_access.mjs';

export async function readableCase(env, request, id, token) {
  if (typeof id !== 'string' || !id) return null;
  const record = await getCase(env, id);
  if (!record) return null;
  if (token && record.token_hash && timingSafeEqualHex(await sha256Hex(String(token)), record.token_hash)) return record;
  if (ownershipOn(env) && request && record.by_user) {
    const owner = await caseOwner(env, request);
    if (owner && owner.id === record.by_user) return record;
  }
  return null;
}
