/* Prefer a working verified account page; keep legacy sign-in as a fallback. */
(function () {
  var chip = document.getElementById('nav-signin');
  if (!chip) return;
  var tenant = new URL(chip.href, window.location.origin).pathname.split('/').filter(Boolean).slice(-2, -1)[0] || '';
  if (['innovator','genopedia','customs','procad','homzdoctor','dentaloop'].indexOf(tenant) === -1) return;
  var options = { credentials: 'same-origin', cache: 'no-store' };
  function read(path) {
    return fetch(path, options).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  }
  /* The header follows the state. A page that says "signed in as ..." while the header still
   * offers "Sign in" tells a person two different things, and the header is what they read
   * first. Signed in, the chip is the way back to the account, not an invitation to sign in. */
  var lang = (document.documentElement.lang || 'en').toLowerCase();
  var signedInLabel = lang.indexOf('ar') === 0 ? 'حسابك' : 'Your account';
  read('/api/auth/me?tenant=' + encodeURIComponent(tenant)).then(function (me) {
    if (!me || me.signed_in !== true) return;
    chip.textContent = signedInLabel;
    chip.href = '/' + tenant + '/account/';
    chip.hidden = false;
    chip.setAttribute('data-signed-in', 'true');
  }).catch(function () {});

  read('/api/auth/verified/' + tenant).then(function (verified) {
    if (verified && verified.enabled === true && verified.tenant === tenant) {
      // Two reads race; a signed-in chip must keep pointing at the account, not at a sign-up page.
      if (chip.getAttribute('data-signed-in') === 'true') return;
      chip.href = '/' + tenant + '/verified-register/';
      chip.hidden = false;
      return;
    }
    return read('/api/auth/setup?tenant=' + encodeURIComponent(tenant)).then(function (data) {
      if (!data || data.storage !== true) return;
      if (data.accounts === true || data.signup === true) chip.hidden = false;
    });
  });
})();
