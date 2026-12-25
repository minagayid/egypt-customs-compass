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
  /* The label is read from the page's own language. It was Arabic or English and nothing else, so
     a French reader signed in to a French page was offered "Your account" beside a French nav. */
  var ACCOUNT_LABEL = {
    en: 'Your account', ar: 'حسابك', es: 'Tu cuenta', de: 'Ihr Konto',
    fr: 'Votre compte', ru: 'Ваш аккаунт', hi: 'आपका खाता', 'zh-hans': '你的账户',
  };
  var code = lang.indexOf('zh') === 0 ? 'zh-hans' : lang.split('-')[0];
  var signedInLabel = ACCOUNT_LABEL[code] || ACCOUNT_LABEL.en;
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
