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
  /* A sign-up or a sign-in finishes on the account page and lands here, and this is the page
   * the person looks at for the answer: it used to say nothing at all, so a finished sign-up
   * and a form that had simply vanished looked the same. The account page leaves the reason in
   * the address; it is read once, shown in this page's language, and taken out of the address
   * so a bookmark or a refresh does not replay it. The sentence says what happened, not which
   * address it happened to: the chip beside it already names the account. */
  var WELCOME = {
    en: { created: 'Account created. You are signed in.', in: 'You are signed in.' },
    ar: { created: 'الحساب اتعمل. إنت داخل.', in: 'إنت داخل.' },
    es: { created: 'Cuenta creada. Has iniciado sesión.', in: 'Has iniciado sesión.' },
    de: { created: 'Konto erstellt. Sie sind angemeldet.', in: 'Sie sind angemeldet.' },
    fr: { created: 'Compte créé. Vous êtes connecté.', in: 'Vous êtes connecté.' },
    ru: { created: 'Аккаунт создан. Вы вошли.', in: 'Вы вошли.' },
    hi: { created: 'खाता बन गया। आप साइन इन हैं।', in: 'आप साइन इन हैं।' },
    'zh-hans': { created: '账户已创建。你已登录。', in: '你已登录。' },
  };
  (function welcome() {
    var url = new URL(window.location.href);
    var kind = url.searchParams.get('welcome');
    if (kind !== 'created' && kind !== 'in') return;
    url.searchParams.delete('welcome');
    window.history.replaceState({}, '', url.pathname + (url.search ? url.search : '') + url.hash);
    var main = document.getElementById('main');
    if (!main) return;
    var words = (WELCOME[code] || WELCOME.en)[kind];
    var line = document.createElement('p');
    line.className = 'acc-welcome';
    line.setAttribute('role', 'status');
    /* Inline, because this script runs on every project page and most of them do not load the
       account stylesheet: a confirmation that depends on a stylesheet one site forgot is a
       confirmation missing on that site. */
    line.setAttribute('style', 'margin:0;padding:10px 16px;border-bottom:1px solid rgba(128,128,128,.35);font:inherit');
    line.textContent = words;
    main.insertBefore(line, main.firstChild);
  })();

  read('/api/auth/me?tenant=' + encodeURIComponent(tenant)).then(function (me) {
    if (!me || me.signed_in !== true) return;
    chip.textContent = signedInLabel;
    chip.href = '/' + tenant + '/account/';
    chip.hidden = false;
    chip.setAttribute('data-signed-in', 'true');
  }).catch(function () {});

  /* The clinician door's label is the server's answer. The served page carries the sign-in
   * wording, so a stranger can never read the queue wording, not even for the moment before a
   * request comes back; only an answer that names the visitor as a signed-in reviewer turns it
   * into the queue. A demonstration deployment refuses the question, because it has no accounts,
   * and its door opens the sign-in surface - which says there is no sign-in here and offers the
   * demonstration queue by name. */
  (function clinicianDoor() {
    var link = document.getElementById('homz-clinic-link');
    if (!link) return;
    var gated = link.getAttribute('data-gated');
    var open = link.getAttribute('data-open');
    if (!gated || !open) return;
    fetch('/api/homz/clinic/setup', { credentials: 'same-origin', cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json().catch(function () { return null; }) : null; })
      .then(function (setup) {
        if (!setup || setup.signed_in !== true) return;
        link.textContent = open;
        link.setAttribute('data-surface', 'queue');
      })
      .catch(function () {});
  })();

  read('/api/auth/verified/' + tenant).then(function (verified) {
    if (verified && verified.enabled === true && verified.tenant === tenant) {
      // Two reads race; a signed-in chip must keep pointing at the account, not at a sign-up page.
      if (chip.getAttribute('data-signed-in') === 'true') return;
      chip.href = '/' + tenant + '/verified-register/';
      chip.hidden = false;
      return;
    }
    if (chip.getAttribute('data-signed-in') === 'true') return;
    return read('/api/auth/setup?tenant=' + encodeURIComponent(tenant) + '&view=entry').then(function (data) {
      if (!data || data.storage !== true) return;
      if (data.accounts === true || data.signup === true || data.accounts === null) chip.hidden = false;
    });
  });
})();
