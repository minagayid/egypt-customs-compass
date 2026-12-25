// What this account is here as, and what that role acts on.
//
// The server decides this on every request. The page does not hold a role, hide a section and
// call it a desk: it asks this route and renders what comes back. A signed-out visitor gets
// nothing, an account with no role on this site gets nothing, and a site with one kind of user
// gets nothing - so a URL typed by hand answers the same as the page.
//
// A read here writes nothing. The desk is derived from the membership row that already exists,
// and an account that has not chosen a side is left without one rather than being handed the
// site's default by a page load.
import { deskFor, DESK_LANGS } from '../../../lib/atlas-roles.mjs';
import { guard, json, sessionFor, tenantOf } from './_lib.mjs';

const nothing = (tenant, signedIn) => json({
  signed_in: signedIn, tenant, role: null, status: null, desk: null,
}, 200);

export async function onRequestGet({ request, env }) {
  try {
    const url = new URL(request.url);
    const tenant = tenantOf(url.searchParams.get('tenant'));
    if (!tenant) return json({ signed_in: false, tenant: null, role: null, status: null, desk: null }, 404);
    const asked = String(url.searchParams.get('lang') || 'en').toLowerCase();
    const lang = DESK_LANGS.includes(asked) ? asked : 'en';

    const who = await sessionFor(env, request, tenant.id);
    if (!who) return nothing(tenant.id, false);

    const membership = who.membership;
    const role = membership && membership.role ? String(membership.role) : null;
    if (!role) return nothing(tenant.id, true);

    const desk = deskFor(tenant.id, role, lang);
    if (!desk) {
      // The role is real and recorded; this site has no desk written for it yet. Saying so with
      // an empty desk is the truthful answer, and the page renders nothing.
      return json({ signed_in: true, tenant: tenant.id, role, status: membership.status || null, desk: null }, 200);
    }
    const pending = membership.status === 'invited' ? desk.pending : '';
    return json({
      signed_in: true,
      tenant: tenant.id,
      role,
      status: membership.status || null,
      desk: { ...desk, pending },
    }, 200);
  } catch (error) {
    return guard(error);
  }
}
