/* The header's Sign in chip.
 *
 * It ships hidden. It is revealed only when the deployment reports a store it can actually
 * sign someone in to: a bound store, and either an account that exists or a door that is
 * open to create one. A sign-in page whose button cannot work is worse than no sign-in
 * page: a stranger trying the tools would click it first and conclude the site is broken.
 *
 * The store being bound was the whole test until the empty store learned to say so. A
 * bound store with no account and registration closed is a door that opens onto a notice,
 * so the chip stays hidden and the notice is what someone finds if they reach the page.
 *
 * If the request fails, or the answer is neither of those, the chip stays hidden.
 */
(function () {
  var chip = document.getElementById('nav-signin');
  if (!chip) return;
  var tenant = new URL(chip.href).pathname.split('/').filter(Boolean).slice(-2, -1)[0] || '';
  fetch('/api/auth/setup' + '?tenant=' + encodeURIComponent(tenant), { credentials: 'same-origin', cache: 'no-store' })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (data) {
      if (!data || data.storage !== true) return;
      if (data.accounts === true || data.signup === true) chip.hidden = false;
    })
    .catch(function () {});
})();
