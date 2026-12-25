// The landing's one door: read the session, send the person to their own page.
//
// A store that cannot be read means "signed out" here, and signed out lands on the public case
// page. The failure that matters is sending somebody to a queue they cannot open, and every
// failure of this route has to fall the same way.
import { currentUser } from '../api/auth/_lib.mjs';
import { entryFor } from '../../lib/homz/entry.mjs';

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  let signedIn = false;
  let role = null;
  try {
    const who = await currentUser(env, request, 'homzdoctor');
    if (who) {
      signedIn = true;
      role = (who.membership && who.membership.role) || 'member';
    }
  } catch {
    signedIn = false;
    role = null;
  }
  const to = entryFor({ signedIn, role, lang: url.searchParams.get('lang') });
  return new Response(null, {
    status: 302,
    headers: { location: to.href, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' },
  });
}
