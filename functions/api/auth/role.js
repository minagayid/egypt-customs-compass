// Choose your side, from the account page.
//
// DentaLoop has a clinic and a lab; HomzDoctor has a patient and a doctor. Which one this account
// is decides what it sees, so it is the person's to say - and only among the roles a person may
// take. A reviewer is appointed by the owner, and this route refuses to overwrite an appointment.
import {
  SELF_SERVICE_ROLES, currentSession, fail, getSiteRole, guard, json, readJson, sameOrigin, setSiteRole, tenantOf,
} from './_lib.mjs';

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return fail(403, 'bad_origin', 'Cross-origin changes are not accepted.');
  try {
    const body = await readJson(request, 4000);
    const tenant = tenantOf(body?.tenant);
    if (!tenant) return fail(404, 'not_found', 'No such site.');
    if (!SELF_SERVICE_ROLES[tenant.id]) {
      return fail(404, 'one_role', 'This site has one kind of account, so there is nothing to choose.');
    }
    const who = await currentSession(env, request, tenant.id);
    if (!who) return fail(401, 'not_signed_in', 'Sign in to this site first.');

    const existing = await getSiteRole(env, tenant.id, who.user.id);
    if (existing && !SELF_SERVICE_ROLES[tenant.id].includes(existing.role)) {
      return fail(403, 'role_appointed',
        'This account\'s role was set by the site owner. Ask them to change it.');
    }
    /* The list this route validates against is the account page's list, not sign-up's: the two are
       the same on DentaLoop and HomzDoctor and differ everywhere a side is chosen after the account
       exists. Validating against sign-up's list is how a customs importer came to be refused by the
       route that was supposed to record them. */
    const asked = String(body?.role || '').trim().toLowerCase();
    const role = SELF_SERVICE_ROLES[tenant.id].includes(asked) ? asked : null;
    if (!role) return fail(400, 'role_required', 'Choose the kind of account this site offers.');

    const licence = {};
    if (role === 'doctor') {
      licence.licence_no = String(body?.licence_no || '').trim().slice(0, 40);
      licence.licence_country = String(body?.licence_country || '').trim().slice(0, 40);
      if (licence.licence_no.length < 4) {
        return fail(400, 'licence_required',
          'Enter your licence number. The owner checks it before the account can release a case.');
      }
    }
    const updated = await setSiteRole(env, tenant.id, who.user.id, role, licence);
    if (!updated) return fail(400, 'role_required', 'Choose the kind of account this site offers.');
    return json({ tenant: tenant.id, role: updated.role, status: updated.status });
  } catch (error) {
    return guard(error);
  }
}
