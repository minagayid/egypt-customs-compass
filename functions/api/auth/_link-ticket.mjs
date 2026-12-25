// The one-use ticket that lets Google's redirect post find the account a connect was made for.
//
// A cross-site POST does not carry the session cookie, so the redirect route cannot read the
// session for itself. The page, while it still has the session, exchanges it here for a ticket
// that names the account and nothing else. It expires in ten minutes and is deleted the moment
// it is used, so a ticket left in a browser history is worth nothing later.
import { getKV, randomId } from './_lib.mjs';

export const TICKET_SECONDS = 600;

export async function createTicket(env, tenantId, userId) {
  const ticket = randomId();
  await getKV(env).put('linkticket:' + tenantId + ':' + ticket, JSON.stringify({
    user_id: userId, created_at: new Date().toISOString(),
  }), { expirationTtl: TICKET_SECONDS });
  return ticket;
}

export async function readTicket(env, tenantId, ticket) {
  if (!ticket) return null;
  const raw = await getKV(env).get('linkticket:' + tenantId + ':' + String(ticket));
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

export async function dropTicket(env, tenantId, ticket) {
  if (!ticket) return;
  await getKV(env).delete('linkticket:' + tenantId + ':' + String(ticket));
}
