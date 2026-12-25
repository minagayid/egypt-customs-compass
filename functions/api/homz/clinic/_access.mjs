// Server-administered case grants. No clinic route can self-assign cases.
import { currentClinician, getCase, StoreMissing } from '../_lib.mjs';
import { currentUser, isReviewer, isVerifiedMember } from '../../auth/_lib.mjs';
const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const TENANT=/^[a-z][a-z0-9-]{0,47}$/;
const ID=/^[a-z][a-z0-9_-]{0,63}$/;
const EMAIL=/^[^\s@]{1,64}@[^\s@]{1,190}$/;
export function clinicGrants(raw) {
  if (typeof raw !== 'string' || raw.length > 32000) return null;
  try {
    const value=JSON.parse(raw);
    if (!value || !Array.isArray(value.grants) || value.version!==1 || value.grants.length>50) return null;
    const emailSeen=new Set(), idSeen=new Set(), tenantByCase=new Map(), grants=new Map();
    for (const g of value.grants) {
      const {email,clinicianId,tenant,cases}=g || {};
      if (typeof email!=='string'||!EMAIL.test(email)||email!==email.toLowerCase()||
          typeof clinicianId!=='string'||!(ID.test(clinicianId)||UUID.test(clinicianId))||
          typeof tenant!=='string'||!TENANT.test(tenant)||
          !Array.isArray(cases)||cases.length>25||
          emailSeen.has(email)||idSeen.has(clinicianId)) return null;
      const ids=new Set();
      for (const id of cases) {
        if(typeof id!=='string'||!UUID.test(id)||ids.has(id)||(tenantByCase.has(id)&&tenantByCase.get(id)!==tenant)) return null;
        ids.add(id);tenantByCase.set(id,tenant);
      }
      emailSeen.add(email);idSeen.add(clinicianId);
      grants.set(email,{clinicianId,tenant,ids});
    }
    return grants;
  } catch {return null;}
}
/* What a route needs to know about the caller, in a shape that can say "I could not check".
 *
 * The audit's rule: "I could not check" is not "you are not signed in". A signed cookie that names
 * a session the store cannot be asked about must produce a refusal a caller can distinguish from a
 * stranger's, because one is 503 and the other is 401 and the difference decides whether a person
 * is told to sign in again or told the service is broken.
 *
 * The three outcomes, and only three:
 *   { ok: true,  person }            a signed-in account with its tenant, role and granted case ids
 *   { ok: false, reason: 'no_session' }        no cookie, or one that does not resolve to an account
 *   { ok: false, reason: 'no_grant' }          signed in, but nothing in the grants names them
 * and a store that cannot be read throws StoreMissing rather than returning any of them.
 *
 * `person` is `{ email, name, clinicianId, tenant, ids: Set<string>, role }`.
 */
export async function resolveClinician(env, request) {
  const grants = clinicGrants(env && env.HOMZ_CLINIC_GRANTS);
  if (!grants) {
    /* No grant list at all is a deployment with no clinic users, which is not the same fact as a
       store that cannot be read: this is a configuration answer, and it is stable. */
    return { ok: false, reason: 'no_grant' };
  }
  const who = await currentUser(env, request, 'homzdoctor');
  if (who) {
    const grant = grants.get(String((who.user && who.user.email) || '').toLowerCase());
    if (!grant) return { ok: false, reason: 'no_grant' };
    const clinicianId = grant.clinicianId || (who.user && who.user.id) || '';
    return {
      ok: true,
      person: {
        email: who.user.email, name: who.user.name, clinicianId,
        tenant: grant.tenant, ids: grant.ids,
        role: (who.membership && who.membership.role) || 'member',
        /* Whether the owner has checked this account's licence. The page needs it to say why
           approval is shut: an invited doctor reading "not open on this pilot" would conclude the
           product is broken rather than that their own account is waiting. */
        verified: isVerifiedMember(who.membership),
        membershipStatus: (who.membership && who.membership.status) || null,
      },
    };
  }
  /* The older path: a clinic cookie written before accounts existed. It throws StoreMissing when
     the store cannot be read, and that is the point: it does not become "no session". */
  const person = await currentClinician(env, request, { readOnly: true });
  if (!person) return { ok: false, reason: 'no_session' };
  const grant = grants.get(person.email);
  if (!grant) return { ok: false, reason: 'no_grant' };
  return { ok: true, person: { ...person, ...grant, role: 'clinician' } };
}

/* Kept for callers outside this tree; there are none inside it.
 *
 * Every route asks `resolveClinician` for who is asking and `mayReview` for what that person may
 * do, which is the split that keeps identity and authority apart. This stays as one implementation
 * of that resolution rather than a second copy of it: it is the resolver's answer, or nothing.
 * The role check it used to carry on its account path is gone with the routes that relied on it -
 * `mayReview` is the check now, and it is asked by the route, where the answer belongs. */
export async function assignedClinician(env, request) {
  const out = await resolveClinician(env, request);
  return out.ok ? out.person : null;
}
/* Who may review, once the resolver has said who is asking.
 *
 * The resolver answers "who is this and what are they granted"; it deliberately does not answer
 * "may they review", because that is the page's question and not every page asks it the same way.
 * Two kinds of person may, and the second arm is a compatibility path, not a role:
 *
 *   - an account whose membership says reviewer, which the owner grants and nobody chooses at
 *     signup;
 *   - the older clinic cookie, which resolves with role 'clinician'. Those accounts were written
 *     before accounts existed and carry no membership role at all, so a strict "reviewer" test
 *     locks every one of them out of the queue the moment their route asks. It is here because
 *     they still work, and it can go the day they do not.
 *
 * An account that is a plain member with a case grant is neither, and a grant alone never made a
 * reviewer.
 *
 * This stays here and does not move into resolveClinician. The resolver answers who is asking;
 * a route answers what that person may do, and the two questions are separate on purpose. If the
 * role check moves into the resolver, a caller that wants the person's identity for something
 * other than reviewing starts failing for a reason that has nothing to do with it. */
/* `doctor` is the role the account model gives the person who reads cases and releases them; it
   arrived after this list was written, and without it the clinic page refused the very account the
   role exists for. `reviewer` keeps its access because a reviewer's job is to read what was
   released, and `clinician` is the cookie written before accounts existed. */
export const mayReview = (person) => Boolean(person)
  && (person.role === 'doctor' || person.role === 'reviewer' || person.role === 'clinician');

export async function assignedCase(env,person,id) {
  if(typeof id!=='string'||!person?.ids.has(id)) return null;
  const item=await getCase(env,id);
  return item?.id===id && item.clinic_tenant===person.tenant && item.fixture_class==='operator_seeded_synthetic' ? item : null;
}
export async function assignedCases(env,person) {
  return (await Promise.all([...person.ids].map(id=>assignedCase(env,person,id)))).filter(Boolean);
}
// Who decided, in the shape a case keeps.
//
// The display name is for the person reading the case; the account id is what makes the decision
// attributable to one reviewer, and what a later assignment can be built on without a migration.
// The email is deliberately not here: it is the reviewer's own address, the person's page never
// needs it, and a record that carries it can leak it into a page that shows the whole review.
export function reviewerFrom(person){
  if(!person||typeof person.clinicianId!=='string'||!person.clinicianId) return null;
  return { id: person.clinicianId, role: 'clinician', name: person.name || '' };
}
/* The account's own state, as far as the page may know it. A clinic cookie written before accounts
   existed carries no membership, so it answers verified:true - those accounts were made by the
   owner in person, and locking them out of a page they can already use is not this change. */
export const clinicianView=(person)=>({
  name: person.name,
  role: person.role || null,
  verified: person.verified !== false,
});

export function clinicianCaseView(record) {
  const { id, revision, created_at, updated_at, status, intake, triage, story_read, labs, images, completeness, review } = record;
  return { id, revision, created_at, updated_at, status, intake, triage, story_read, labs, completeness, review,
    images: Array.isArray(images) ? images.map(({data,...image})=>image) : [] };
}


/* `clinicianId` is the account id of the person the grant is for, because that is the id a
 * review records: a reviewer signs in as an account, and the decision carries that account's id.
 * An account id is a UUID, so the shape check accepts one; a shorter slug is still accepted for
 * entries written before accounts existed. Getting this wrong does not fail narrowly: the whole
 * value is rejected, and every clinic and reviewer grant in it stops working.
 *
 * ---------------------------------------------------------------- reviewer */

/* A reviewer is two things at once, and both are required:
 *
 *   - an account on HomzDoctor whose membership says `reviewer`, which is granted by the owner
 *     and never chosen at signup, because the role decides who can make an output count;
 *   - an entry in the same server-side grant list the clinic uses, naming the cases that person
 *     may look at. The role alone sees nothing, and a grant alone cannot sign in as a reviewer.
 *
 * That is how "cannot see another reviewer's queue" is true rather than promised: the list of
 * cases comes from the grant, not from the store. */
export async function reviewerPerson(env, request) {
  let who = null;
  /* A store that cannot be read is not "this person is not a reviewer". It is rethrown, so the
     route answers 503 instead of telling a signed-in reviewer to sign in again. */
  try { who = await currentUser(env, request, 'homzdoctor'); } catch (error) {
    if (error instanceof StoreMissing) throw error;
    who = null;
  }
  if (!who || !isReviewer(who.membership)) return null;
  const grants = clinicGrants(env.HOMZ_CLINIC_GRANTS);
  const grant = grants && grants.get(String((who.user && who.user.email) || '').toLowerCase());
  if (!grant) return null;
  return { user: who.user, name: who.user.name, tenant: grant.tenant, ids: grant.ids };
}

/* Who the request is signed in as, for the pages that have to tell two signed-in people apart.
 * It decides nothing: the queue's own gate still refuses whoever is not the reviewing doctor. It
 * only lets a refusal say the true thing, because "sign in" said to somebody who is signed in is a
 * loop: they sign in again and land back on the same form. */
export async function sessionRole(env, request) {
  const cookie = request.headers.get('cookie') || '';
  if (!cookie.includes('atlas_homzdoctor=')) return { signedIn: false, role: null };
  try {
    const who = await currentUser(env, request, 'homzdoctor');
    if (!who) return { signedIn: false, role: null };
    return { signedIn: true, role: (who.membership && who.membership.role) || 'member' };
  } catch { return { signedIn: false, role: null }; }
}

/* The account that filed a case, if the request carries one. Cheap: it reads nothing unless
 * the request already has a HomzDoctor session cookie. */
export async function caseOwner(env, request) {
  const cookie = request.headers.get('cookie') || '';
  if (!cookie.includes('atlas_homzdoctor=')) return null;
  try {
    const who = await currentUser(env, request, 'homzdoctor');
    return who ? who.user : null;
  } catch { return null; }
}

/* Cheap check for the routes a reviewer must not use: it reads nothing unless the request
 * already carries a HomzDoctor session cookie. */
export async function reviewerSignedIn(env, request) {
  const cookie = request.headers.get('cookie') || '';
  if (!cookie.includes('atlas_homzdoctor=')) return false;
  return Boolean(await reviewerPerson(env, request));
}

export const reviewerCase = (env, person, id) => assignedCase(env, person, id);
export const reviewerCases = (env, person) => assignedCases(env, person);
