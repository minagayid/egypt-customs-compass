// The one place that would send a message, and the reason it does not yet.
//
// Mina's standing rule is that nothing leaves his mailbox before he has reviewed it, so the site
// has no sender. Everything around the sender exists: a challenge row, a one-use token, an expiry,
// a route that verifies it, and a page sentence that tells the truth about an unconfirmed address.
// When he says yes, this file gains a transport and the switch below turns on - no other file
// changes, and the tests already run against a fake.
//
// A sender is a function that takes { to, token, expiresAt } and returns { sent: true } or throws.
// It is never given anything about the person beyond the address the challenge was made for.

export const SENDER_UNCONFIGURED = 'no_sender';

/* Configured by binding ATLAS_MAIL_SENDER to a module-level transport at deploy time; until then
 * this returns a refusal rather than pretending to have sent something. */
export async function sendVerification(env, { to, token, expiresAt }) {
  const transport = env && env.ATLAS_MAIL_SENDER;
  if (!transport || typeof transport.send !== 'function') {
    return { sent: false, reason: SENDER_UNCONFIGURED };
  }
  const link = `${String(env.ATLAS_PUBLIC_ORIGIN || 'https://atlasworkbench.pages.dev')}/account/?verify=${encodeURIComponent(token)}`;
  await transport.send({
    to,
    subject: 'Confirm your Atlas address',
    text: `Open this link to confirm this address. It works once and expires at ${expiresAt}.\n\n${link}`,
  });
  return { sent: true };
}
