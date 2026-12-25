/* The one status line under the HomzDoctor card, for both pages that carry one.
 *
 * The case page and the clinic page had the same function twice: text, state, and on
 * the case page a busy pin. The pin exists because a message below the fold during a
 * long wait looks like a frozen page, and the clinic page never wanted it. That is a
 * decision about the page, not about the function, so the page states it in its own
 * markup (`data-pin="busy"` on the status element) and there is one body to fix.
 */
export function statusLine(live) {
  return function say(message, bad) {
    live.textContent = message || '';
    live.dataset.state = bad ? 'bad' : message ? 'ok' : '';
    if (live.dataset.pin === 'busy') live.dataset.busy = message && !bad ? '1' : '';
  };
}
