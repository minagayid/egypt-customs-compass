/* The header's Sign in chip.
 *
 * It ships hidden. It is revealed only when the deployment reports that the account store
 * is bound, because a sign-in page whose button cannot work is worse than no sign-in page:
 * a stranger trying the tools tonight would click it first and conclude the site is broken.
 *
 * If the request fails, or the answer is anything but storage: true, the chip stays hidden.
 */
(function () {
  var chip = document.getElementById('nav-signin');
  if (!chip) return;
  fetch('/api/auth/setup', { credentials: 'same-origin', cache: 'no-store' })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (data) {
      if (data && data.storage === true) chip.hidden = false;
    })
    .catch(function () {});
})();
