/* The credential screens.
 *
 * Two forms in one card: sign in and create an account. The tabs are real tabs for a
 * keyboard, the error region is announced, and the page never says whether an address
 * exists: the server's own sentence is shown, and it is the same sentence either way.
 */
(function () {
  var cfg;
  try { cfg = JSON.parse(document.getElementById('acc-config').dataset.config); }
  catch (_) { return; }
  var S = cfg.strings || {};
  /* The page's own words arrive with the page, in a JSON blob the build writes. If they did not
   * arrive, this page has nothing to say in the reader's language - and the fallbacks below would
   * quietly say it in English to someone reading the Arabic page. So it stops and says so, in both
   * languages, rather than pretending. */
  if (!S.err_generic) { copyMissing(); return; }
  // The floor the page asked for, written into the page by the same code that writes the label and
  // the sentence. It used to be a 10 typed into this file, so a label promising more was a label
  // this script contradicted.
  var minPass = Number(cfg.pass_min) || 12;
  var tenant = cfg.tenant || '';

  function $(id) { return document.getElementById(id); }

  /* The only words on this site that are not in a copy table, because a page that cannot read its
   * copy table is the one case where there is no copy to read. */
  function copyMissing() {
    var note = document.createElement('p');
    note.className = 'copy-missing';
    note.setAttribute('role', 'alert');
    note.textContent = 'This page could not load its own text, so it is not showing the form. Reload it. ' +
      'الصفحة مش قادرة تحمّل نصوصها، فمش هتعرض الاستمارة. اعمل تحديث.';
    var panel = $('acc-in');
    if (panel && panel.parentNode) panel.parentNode.insertBefore(note, panel);
    else document.body.insertBefore(note, document.body.firstChild);
    /* Both panels go: the note above them is the whole page. */
    if ($('acc-in')) $('acc-in').hidden = true;
    if ($('acc-up')) $('acc-up').hidden = true;
  }

  function showTab(name) {
    var isIn = name === 'in';
    $('acc-in').hidden = !isIn;
    $('acc-up').hidden = isIn;
    $('acc-tab-in').setAttribute('aria-selected', String(isIn));
    $('acc-tab-up').setAttribute('aria-selected', String(!isIn));
    var first = $(isIn ? 'in-email' : 'up-name');
    if (first) first.focus();
  }

  function say(message) {
    var box = $('acc-error');
    if (!box) return;
    box.textContent = message || '';
    box.hidden = !message;
  }

  /* A response that is not JSON is still an answer: a proxy, a captive portal or an error
   * page between the person and the service. Reading it with .json() rejected the promise
   * with a TypeError, and on the two chains below nothing caught it, so the page sat there
   * with no sentence on it. This reads the body once and says whether it could be read. */
  function readAnswer(response) {
    if (!response) return Promise.resolve({ ok: false, status: 0, data: null, unreadable: false });
    return response.json().then(
      function (data) { return { ok: response.ok, status: response.status, data: data, unreadable: false }; },
      function () { return { ok: false, status: response.status, data: null, unreadable: true }; }
    );
  }

  /* The sentence for that case, in the language the page is in. It says what happened and
   * what to do, and it does not blame the person's input. */
  function unreadableAnswer() {
    return cfg.lang === 'ar'
      ? 'السيرفر رد بحاجة الصفحة مش عارفة تقراها. جرّب تاني بعد شوية، ولو فضلت كده قولنا.'
      : 'The server answered with something this page could not read. Try again in a moment, and tell us if it keeps happening.';
  }

  /* A confirmation is not an error. "You are signed out" in the alert region is read
   * out as a failure, so the page has a status line of its own for the words that say
   * something finished. */
  function status(message) {
    var box = $('acc-status');
    if (!box) return;
    box.textContent = message || '';
    box.hidden = !message;
  }

  /* One page, two states, and the markup says which state each part belongs to.
   * Anything marked data-when="out" is a sentence about signing in, and it is hidden
   * the moment the page is signed in: the heading that read "Sign in to your project
   * account" was still there, above "You are signed in to this project". The rule is
   * the attribute, not the sentence, so a part added later is covered by marking it. */
  function applyState(kind) {
    var marked = document.querySelectorAll('[data-when]');
    for (var i = 0; i < marked.length; i++) {
      marked[i].hidden = marked[i].getAttribute('data-when') !== kind;
    }
  }

  // A reset link carries its token in the query string. It is read once, kept in memory and
  // removed from the address bar and the history entry straight away.
  var resetToken = null;
  var currentSession = false;
  /* Whether the session answer has arrived. Until it has, nothing that the answer might take back
   * is drawn - not the sign-in form, and not the Google button, which offers to sign someone in
   * who may already be signed in. */
  var sessionKnown = false;
  var googleDeferred = null;
  (function takeReset() {
    var url = new URL(window.location.href);
    var token = url.searchParams.get('reset');
    if (!token) return;
    resetToken = token;
    url.searchParams.delete('reset');
    window.history.replaceState({}, '', url.pathname + (url.search ? url.search : '') + url.hash);
    var card = $('acc-reset-card');
    if (card) {
      card.hidden = false;
      var form = $('acc-in');
      if (form) form.hidden = true;
      var tabs = document.querySelector('.acc-tabs');
      if (tabs) tabs.hidden = true;
      var first = $('reset-pass');
      if (first) first.focus();
    }
  })();

  /* A sign-out is confirmed where it happened. The reload that puts the form back is also
   * what would throw a message away, so the reason travels in the address and is read here,
   * then taken out of it: a refreshed page does not repeat yesterday's confirmation. */
  (function takeOutcome() {
    var url = new URL(window.location.href);
    if (url.searchParams.get('signedout') !== '1') return;
    url.searchParams.delete('signedout');
    window.history.replaceState({}, '', url.pathname + (url.search ? url.search : '') + url.hash);
    status(S.signed_out);
  })();

  if ($('acc-reset')) {
    $('acc-reset').addEventListener('submit', async function (event) {
      event.preventDefault();
      var box = $('acc-reset-error');
      var password = $('reset-pass').value;
      var bad = function (message) { box.textContent = message || ''; box.hidden = !message; };
      bad('');
      if (!resetToken) return bad(S.err_generic);
      if (password.length < minPass) return bad(S.err_password);
      var button = this.querySelector('button[type=submit]');
      if (button.disabled) return;
      button.disabled = true;
      try {
        var result = await post('/api/auth/reset', { token: resetToken, password: password });
        if (result.ok) {
          resetToken = null;
          $('acc-reset-card').hidden = true;
          var tabs = document.querySelector('.acc-tabs');
          if (tabs) tabs.hidden = false;
          var form = $('acc-in');
          if (form) form.hidden = false;
          showTab('in');
          say(S.reset_done || 'Password set.');
          return;
        }
        bad(result.data.message || S.err_generic);
      } catch (e) {
        bad(S.err_generic);
      } finally {
        button.disabled = false;
      }
    });
  }

  /* Registration is closed unless the deployment says otherwise. The markup ships with the
   * create-account tab hidden, and only the setup answer opens it, so a visitor with no
   * JavaScript sees a sign-in form and nothing else. The server refuses regardless. */
  var wantsCreate = new URLSearchParams(window.location.search).get('tab') === 'up';
  // Share only public configuration inside this page. Session reads stay fresh.
  var setupRequest;
  setupInfo()
    .then(function (data) {
      // No store, no form: a page that cannot sign anyone in should say so rather than
      // offer a button that answers 503.
      if (data && data.storage === false) {
        var card = $('acc-signin-card');
        if (card) {
          card.innerHTML = '<p class="acc-alert">' + (cfg.lang === 'ar'
            ? 'الحسابات مش متاحة على النسخة دي لسه.'
            : 'Accounts are not available on this deployment yet.') + '</p>';
        }
        var side = document.querySelector('.acc-side');
        if (side) side.hidden = true;
        return;
      }
      /* The store is bound and holds no account, and registration is closed: nobody can
       sign in because no account has been made, not because they mistyped. Say that
       where the person is looking, and leave the form and the chip alone. */
      if (data && data.storage !== false && data.signup !== true && data.accounts === false) {
        var note = $('acc-noaccounts');
        if (note) { note.textContent = S.no_accounts || ''; note.hidden = !S.no_accounts; }
      }
      var open = Boolean(!currentSession && data && data.signup === true);
      var tabs = document.querySelector('.acc-tabs');
      var tab = $('acc-tab-up');
      var link = $('acc-switch-up');
      // One tab is not a tab row: with registration closed the page is a sign-in form, and
      // the row only exists when there is a second thing to switch to.
      if (tabs) tabs.hidden = !open;
      if (tab) tab.hidden = !open;
      if (link) link.hidden = !open;
      if (open && wantsCreate && !resetToken && !$('acc-in').hidden) showTab('up');
    })
    .catch(function () {});

  document.querySelectorAll('[data-tab]').forEach(function (button) {
    button.addEventListener('click', function () { say(''); showTab(button.getAttribute('data-tab')); });
  });

  async function post(path, body) {
    var response = await fetch(path, {
      method: 'POST', credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    var data = {};
    try { data = await response.json(); } catch (e) { data = {}; }
    return { ok: response.ok, status: response.status, data: data };
  }

  // The licence fields belong to the doctor option and to nothing else: a patient never sees them.
  (function syncRole() {
    var select = $('up-role');
    var box = $('up-licence');
    if (!select || !box) return;
    function sync() {
      var doctor = select.value === 'doctor';
      box.hidden = !doctor;
      var no = $('up-licence-no');
      if (no) no.required = doctor;
    }
    select.addEventListener('change', sync);
    sync();
  })();

  function after(kind) {
    /* Back to the site the account belongs to, now signed in, and it says so when the
     * person gets there. Landing on the project page with no word at all is what made
     * a finished sign-up look like a form that had simply vanished. */
    var back = cfg.back || '/';
    var mark = kind === 'created' ? 'welcome=created' : 'welcome=in';
    window.location.assign(back + (back.indexOf('?') === -1 ? '?' : '&') + mark);
  }

  $('acc-in').addEventListener('submit', async function (event) {
    event.preventDefault();
    say('');
    var email = $('in-email').value.trim();
    var password = $('in-pass').value;
    if (!email) return say(S.err_email);
    var button = this.querySelector('button[type=submit]');
    if (button.disabled) return;
    button.disabled = true; button.textContent = S.working || 'Working...';
    var rejected = false;
    try {
      var result = await post('/api/auth/signin', { tenant: tenant, email: email, password: password });
      if (result.ok) {
        /* A Google attempt refused for a password account left its credential here. The person
         * has now proved the account with its password, so the connection they were offered is
         * made before the page leaves - one press of Google, one password, both done. */
        if (pendingLinkOffer) {
          var offer = pendingLinkOffer;
          pendingLinkOffer = null;
          try {
            var joined = await post('/api/auth/google-link-confirm', { tenant: tenant, pending: offer });
            if (joined.ok) say((S.connect_done || 'Google is connected: {email}.').replace('{email}', joined.data.google_email || ''));
          } catch (e) { /* the sign-in itself succeeded; a failed connection says nothing about it */ }
        }
        return after('in');
      }
      pendingLinkOffer = null;
      rejected = result.status === 401;
      /* A refusal names the cause; this names the way out. There is no public forgot-password form
       * on purpose - the owner issues one link, once - so the next step says who to ask and what
       * they will send, in the reader's language. The string lives in the account page's copy
       * table (scripts/account_pages.py) and the literal here is the fallback for a page built
       * before that table carried it. */
      var recovery = S.in_recovery || (cfg.lang === 'ar'
        ? 'لو كلمة السر مش هي اللي في دماغك، صاحب الموقع يقدر يعمل لك رابط استرجاع لمرة واحدة للإيميل ده: اطلبه منه، وبعد كده حدّد كلمة سر جديدة هنا.'
        : 'If the password is not what you think, the site owner can issue a one-time recovery link for this address: ask for it, then set a new password here.');
      /* The way out belongs to a refused credential, and to nothing else. A server fault used to
       * get the recovery sentence bolted onto it, which offered a link for an address that may not
       * even have an account and read as if the password had been the problem. */
      say(result.data.error === 'no_accounts'
        ? S.no_accounts
        : rejected ? (result.data.message || S.err_generic) + ' ' + recovery
          : (result.data.message || S.err_generic));
    } catch (e) {
      // A service failure says nothing was lost, so nothing is: the field keeps what was typed.
      say(S.unavailable || S.err_generic);
    } finally {
      // Only a wrong password clears the field. Any other failure leaves the form as it was,
      // because the sentence beside it promises exactly that.
      if (rejected) $('in-pass').value = '';
      button.disabled = false; button.textContent = S.in_go;
    }
  });

  $('acc-up').addEventListener('submit', async function (event) {
    event.preventDefault();
    say('');
    var body = {
      tenant: tenant,
      name: $('up-name').value.trim(),
      email: $('up-email').value.trim(),
      org: $('up-org').value.trim(),
      password: $('up-pass').value,
    };
    // Only the sites with two sides ask this, and only they send it.
    if ($('up-role')) body.role = $('up-role').value;
    // A doctor's licence is a claim for the owner to check, sent only when a doctor is chosen.
    if (body.role === 'doctor' && $('up-licence-no')) {
      body.licence_no = $('up-licence-no').value.trim();
      body.licence_country = $('up-licence-country').value.trim();
      if (!body.licence_no) return say(S.licence_required || S.err_generic);
    }
    if (!body.email) return say(S.err_email);
    if (body.password.length < minPass) return say(S.err_password);
    var button = this.querySelector('button[type=submit]');
    button.disabled = true; button.textContent = S.working || 'Working...';
    try {
      var result = await post('/api/auth/signup', body);
      // A doctor lands unverified, and the screen says so instead of walking away from it.
      if (result.ok) {
        if (result.data.status === 'invited') return say(S.up_invited);
        return after('created');
      }
      say(result.data.message || S.err_generic);
      if (result.data.error === 'account_exists') showTab('in');
    } catch (e) {
      say(S.err_generic);
    } finally {
      button.disabled = false; button.textContent = (cfg.lang === 'ar' ? 'اعمل الحساب' : 'Create the account');
    }
  });

  /* Google sign-in.
   *
   * The slot is in the page and stays hidden. Google's own script is fetched only when the
   * deployment reports a working configuration, so a missing client id leaves no button at
   * all rather than a button that fails when pressed. Google renders the button itself, which
   * is also the only way to show its mark within its own rules. */
  var pendingLinkOffer = null;

  async function sendGoogle(credential) {
    if (!credential) return say(S.err_generic);
    say('');
    var slot = $('acc-google');
    if (slot) slot.setAttribute('aria-busy', 'true');
    try {
      /* The kind of account chosen on the form travels with the credential. Without it a site that
         offers two sides refuses the sign-in rather than picking one for the person. */
      var roleField = $('up-role');
      var chosen = roleField && roleField.value ? roleField.value : null;
      var result = await post('/api/auth/google', { tenant: tenant, credential: credential, role: chosen });
      if (result.ok) return after('in');
      /* A refusal that names a way out is worth as much as a flow that works. This one used to
         state a fact and stop: "an account with this address already exists, sign in with its
         password" - to a person who came here because they do not remember passwords. So the
         address the credential proved is put in the email field, the cursor goes to the password
         field, and the sentence says what to do next, including what to do if the password is
         gone. */
      if (result.data && result.data.error === 'account_has_password') {
        var proved = emailInCredential(credential);
        var emailField = $('in-email');
        var passField = $('in-pass');
        if (proved && emailField) emailField.value = proved;
        /* What is kept is the offer's id, not the credential: the server has already written down
         * which Google identity this was, and the session that follows the password sign-in is
         * what authorises joining it. The credential is not held, not re-sent, and not stored. */
        if (result.data.can_connect && result.data.link_offer) pendingLinkOffer = result.data.link_offer;
        say(result.data.message || S.err_generic);
        if (passField) { try { passField.focus(); } catch (e) {} }
        return;
      }
      say(result.data.message || S.err_generic);
    } catch (e) {
      say(S.unavailable || S.err_generic);
    } finally {
      if (slot) slot.removeAttribute('aria-busy');
    }
  }

  function googleLang() { return cfg.lang === 'ar' ? 'ar' : 'en'; }

  /* Google draws its button at a width we choose, and a fixed 320 was wider than the card on a
   360px phone: the card grew to fit it and the page scrolled sideways. The width comes from the
   room the button actually has, kept inside the range Google accepts (200 to 400). */
  function googleWidth(host, cap) {
    var room = host && host.clientWidth ? host.clientWidth : cap;
    return Math.max(200, Math.min(cap, Math.round(room)));
  }

  /* Google draws the button, and the frame it draws can speak the language of the browser's
   * Google account instead of this page's: an English credential screen was serving a button
   * whose frame read "تسجيل الدخول باستخدام Google". The script is asked for this page's
   * language above, and the frame is then read: when its accessible name is in a script this
   * page is not written in - or it has none - the page's own words are put on it. Google's
   * visible button is left exactly as drawn. */
  function nameGoogle(host, label) {
    if (!host || !label || !host.querySelectorAll) return;
    var wantArabic = cfg.lang === 'ar';
    var parts = host.querySelectorAll('iframe, button, [role="button"]');
    for (var i = 0; i < parts.length; i++) {
      var el = parts[i];
      var now = String(el.getAttribute('title') || el.getAttribute('aria-label') || '').trim();
      if (now && (/[\u0600-\u06ff]/.test(now) === wantArabic)) continue;
      if (el.tagName === 'IFRAME') el.setAttribute('title', label);
      el.setAttribute('aria-label', label);
    }
  }

  // One loader for Google's script, so the page never fetches it twice and never loads it
  // when the deployment has no working configuration.
  var googleLoading = null;
  function loadGoogle() {
    if (window.google && window.google.accounts && window.google.accounts.id) return Promise.resolve(window.google);
    if (googleLoading) return googleLoading;
    googleLoading = new Promise(function (resolve) {
      var script = document.createElement('script');
      /* The language is asked for in the address. Without it Google's script speaks the
       * browser's language, and its button frame came back Arabic on an English page. */
      script.src = 'https://accounts.google.com/gsi/client?hl=' + googleLang();
      script.async = true;
      script.defer = true;
      script.onload = function () { resolve(window.google || null); };
      script.onerror = function () { resolve(null); };
      document.head.appendChild(script);
    });
    return googleLoading;
  }

  function setupInfo() {
    if (!setupRequest) {
      setupRequest = fetch('/api/auth/setup' + '?tenant=' + encodeURIComponent(tenant) + '&view=entry',
        { credentials: 'same-origin', cache: 'no-store' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .catch(function () { return null; })
        .then(function (data) {
          if (!data) setupRequest = null;
          return data;
        });
    }
    return setupRequest;
  }

  /* The Google credential is a signed token. Its payload is read here for one purpose only:
   * to show the person which address is about to be connected before it is. It is never the
   * basis of a decision - the server verifies the token itself and refuses on its own. */
  function emailInCredential(credential) {
    try {
      var part = String(credential).split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      var claim = JSON.parse(decodeURIComponent(escape(atob(part + '==='.slice((part.length + 3) % 4)))));
      return typeof claim.email === 'string' ? claim.email : '';
    } catch (e) { return ''; }
  }

  /* Two ways in, and the second one exists because the first one can fail without saying so.
   *
   * Google's popup closes itself and hands the credential back to this page. On a phone, and in
   * any browser that blocks popups, the window closes and nothing comes back: the page sits
   * there signed out, looking as if the press did nothing. So a popup that closes empty, or one
   * the browser refuses to open, switches this page to Google's redirect mode: the credential is
   * posted to a route on this site instead, and the person arrives back here signed in. The
   * press has to be made again, and the page says so rather than leaving them to guess. */
  var googleSetup = null;
  var googleSeen = false;
  var googleRedirect = false;
  var popupWatch = null;
  var popupFallback = null;

  function chosenRole() {
    var field = $('up-role');
    return field && field.value ? field.value : null;
  }

  function buttonOptions() {
    return {
      type: 'standard', theme: 'outline', size: 'large', text: 'signin_with',
      shape: 'rectangular', logo_alignment: 'left',
      locale: cfg.lang === 'ar' ? 'ar' : 'en',
      width: 320,
    };
  }

  /* One intent per attempt: it says which site, which kind of account, and - when the person is
   * signed in - whose account a connect is for. It expires in ten minutes and is spent the
   * moment it is used. */
  function askIntent(done, extra) {
    var body = { tenant: tenant };
    if (extra && extra.role) body.role = extra.role;
    fetch('/api/auth/google-intent', {
      method: 'POST', credentials: 'same-origin', cache: 'no-store',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
      .then(function (r) { return r.ok; })
      .then(function (ok) { done(ok); })
      .catch(function () { done(false); });
  }

  /* The Google button is drawn only once the session answer is in, and only when the answer says
   * the person is not signed in. Before that it is held with the rest of the card. */
  function drawGoogleNow(g) {
    var slot = $('acc-google');
    if (!slot) return;
    if (currentSession) { slot.hidden = true; return; }
    if (!sessionKnown) { googleDeferred = g; return; }
    popupFallback = function () { useRedirect(); };
    renderGoogle(g, 'popup');
  }

  function renderGoogle(g, mode) {
    var host = $('acc-google-button');
    var slot = $('acc-google');
    if (!host || !googleSetup) return;
    var init = {
      client_id: googleSetup.google_client_id,
      ux_mode: mode,
      auto_select: false,
      locale: googleLang(),
      callback: function (response) {
        googleSeen = true;
        sendGoogle(response && response.credential);
      },
    };
    if (mode === 'redirect') {
      /* Google matches the redirect address as a whole string, so nothing variable can live in
       * it: the site and the chosen kind of account travel in a short-lived cookie the site sets
       * just before the button is drawn. The address itself is fixed and registered. */
      init.login_uri = null;
      askIntent(function (ready) {
        if (!ready) { say(S.google_failed ? S.google_failed.replace('{reason}', '') : S.err_generic); return; }
        // No query string: Google matches the redirect address as a whole string, so the site
        // travels in the intent cookie and the address is exactly the registered one.
        init.login_uri = location.origin + '/api/auth/google-callback';
        g.accounts.id.initialize(init);
        host.innerHTML = '';
        g.accounts.id.renderButton(host, Object.assign(buttonOptions(), { width: googleWidth(host, 320) }));
        nameGoogle(host, S.google_btn);
        if (slot) slot.hidden = false;
      }, { role: chosenRole() });
      return;
    }
    g.accounts.id.initialize(init);
    host.innerHTML = '';
    g.accounts.id.renderButton(host, Object.assign(buttonOptions(), { width: googleWidth(host, 320) }));
    nameGoogle(host, S.google_btn);
    if (slot) slot.hidden = false;
  }

  function useRedirect(why) {
    if (googleRedirect || googleSeen) return;
    googleRedirect = true;
    say(S.google_retry || 'Google closed before the sign-in finished. Press the button once more and this page will come back to you signed in.');
    var g = window.google;
    if (g && g.accounts && g.accounts.id) renderGoogle(g, 'redirect');
  }

  /* The popup is opened by Google's own script, so the only place this page can see it is
   * window.open. Watching it there catches both failures: a window the browser refuses to open,
   * and a window that closes without a credential having arrived. */
  (function watchPopups() {
    var open = window.open;
    if (typeof open !== 'function') return;
    window.open = function () {
      var win = open.apply(window, arguments);
      if (!win) { if (popupFallback) popupFallback('blocked'); return win; }
      if (popupWatch) clearInterval(popupWatch);
      popupWatch = setInterval(function () {
        if (!win.closed) return;
        clearInterval(popupWatch); popupWatch = null;
        // A short grace period: the credential is handed back as the window closes, so a
        // callback that is going to arrive arrives within this.
        setTimeout(function () { if (popupFallback) popupFallback('closed'); }, 1500);
      }, 400);
      return win;
    };
  })();

  (function googleButton() {
    var slot = $('acc-google');
    if (!slot || currentSession || resetToken) return;
    setupInfo()
      .then(function (data) {
        if (!data || data.google !== true || !data.google_client_id) return;
        googleSetup = data;
        // Through the one loader. Building the script here by hand is what left this button
        // dead once: the element was created, appended and given an onload, but never a src.
        return loadGoogle().then(function (g) {
          if (!g || !g.accounts || !g.accounts.id) return;
          /* The session answer usually arrives before Google's script does. Checking only at the
           * top of this function misses that: the button is drawn after the answer, so it comes
           * back. The guard has to be here, where the drawing happens. */
          drawGoogleNow(g);
        });
      })
      .catch(function () {});
  })();

  /* A sign-in finished by redirect comes back here with the reason in the address, because the
   * route cannot speak the reader's language and this page can. A finished one needs no line:
   * the session card below says it. */
  (function redirectOutcome() {
    var code = new URLSearchParams(location.search).get('google');
    if (!code || code === 'signedin') return;
    /* The reasons a person can act on, in their language. Anything else gets one plain line
       rather than a code: a code in a sentence tells them nothing they can do. */
    var REASON = {
      account_has_password: {
        en: 'an account with this address already exists here, so sign in with its password',
        ar: 'في حساب بالإيميل ده هنا، فادخل بكلمة السر بتاعته',
      },
      no_membership: {
        en: 'this account is signed in but has not added this site yet, so sign in on this site to add it',
        ar: 'الحساب ده متسجل بس لسه مضافش الموقع ده، فادخل على الموقع ده عشان تضيفه',
      },
      signup_closed: {
        en: 'accounts on this site are opened by its owner, so ask for one',
        ar: 'الحسابات هنا بيفتحها صاحب الموقع، فاطلب منه حساب',
      },
      google_not_configured: {
        en: 'Google sign-in is not set up on this site',
        ar: 'الدخول بجوجل مش متظبط على الموقع ده',
      },
    };
    var lang = cfg.lang === 'ar' ? 'ar' : 'en';
    var known = REASON[code];
    var reason = known ? known[lang] : (lang === 'ar'
      ? 'جرّب تاني، أو ادخل بالإيميل بتاعك'
      : 'try again, or sign in with your email');
    say((S.google_failed || 'Google sent you back, but the sign-in did not finish: {reason}').replace('{reason}', reason));
  })();

  // Show the current project's session without touching other projects or the reset form.
  if (tenant && !resetToken) {
    var suffix = '?tenant=' + encodeURIComponent(tenant);
    /* Until the answer to this question arrives, neither form is the truth. The card used to paint
     * the signed-out form and swap it a moment later, so a person who was already signed in saw a
     * password field first - and a slow connection made that moment four seconds long. A held card
     * is honest; a form that is about to be contradicted is not. Nothing is drawn here that the
     * answer might take back, and the answer always releases the card one way or the other. */
    var signInCard = $('acc-signin-card');
    var heldForm = $('acc-in');
    /* The divider that says "or use your email" is static markup, not part of the form, so hiding
     * the form alone left a rule with nothing under it - a card that reads as a page which failed
     * to finish loading. It is held and released with the form. */
    var heldDivider = signInCard ? signInCard.querySelector('.acc-or') : null;
    function releaseCard() {
      sessionKnown = true;
      if (signInCard) signInCard.removeAttribute('aria-busy');
      if (heldForm) heldForm.hidden = false;
      if (heldDivider) heldDivider.hidden = false;
      if (googleDeferred) { var ready = googleDeferred; googleDeferred = null; drawGoogleNow(ready); }
    }
    if (signInCard) signInCard.setAttribute('aria-busy', 'true');
    if (heldForm) heldForm.hidden = true;
    if (heldDivider) heldDivider.hidden = true;
    /* And if the answer never comes - a dropped connection, a route that hangs - the card is
     * released anyway. A held card must not become a page with no way in. */
    setTimeout(releaseCard, 8000);
    var meAnswer = fetch('/api/auth/me' + suffix, { credentials: 'same-origin', cache: 'no-store' });
    /* "We could not ask" is not "you are signed in". A failed check releases the card. */
    meAnswer.catch(releaseCard);
    meAnswer
      .then(readAnswer)
      .then(function (answer) {
        /* A body the page cannot read is an answer too, and the card must still be released -
         * "we could not read the reply" is not "you are signed in" either. */
        if (answer.unreadable) { releaseCard(); say(unreadableAnswer()); return; }
        var data = answer.data;
        if (!data || !data.signed_in) { releaseCard(); return; }
        currentSession = true;
        applyState('in');
        /* Signed in: the card stops saying it is busy, the form stays away, and the Google button
         * is never drawn - it would offer to sign in someone who already is. */
        sessionKnown = true;
        googleDeferred = null;
        var heldGoogle = $('acc-google');
        if (heldGoogle) heldGoogle.hidden = true;
        if (signInCard) signInCard.removeAttribute('aria-busy');
        // The confirmation names the account it is about; that name is this page's own answer.
        cfg.email = data.email || '';
        var card = $('acc-signin-card');
        if (!card) return;
        var formIn = $('acc-in');
        var formUp = $('acc-up');
        var tabs = card.querySelector('.acc-tabs');
        var line = document.createElement('p');
        // A status, not a field: the same box as an input reads as something to click and edit.
        line.className = 'acc-status';
        line.setAttribute('role', 'status');
        line.textContent = S.signed_in;
        card.insertBefore(line, formIn);
        // The sign-in Google button is rendered before this fetch resolves, so on a signed-in
        // page it is already there. Left alone it offers to sign someone in who already is.
        var googleSlot = $('acc-google');
        if (googleSlot) googleSlot.hidden = true;
        /* Signed in, and this site has not added the account. The card used to say nothing, so a
         * person read "signed in" on five sites and could not see the one thing that differs
         * between them.
         *
         * Joining is not a Google-only move, and saying it was would have been worse than saying
         * nothing: password sign-in signs you in here, and the side you choose on this card is
         * what adds the account to the site. So the sentence names the choice, and the choice is
         * the control under it. A site with one kind of account has no side to choose and keeps no
         * row for it, so nothing is said there. */
        if (data.member === false && cfg.roles && cfg.roles.length) {
          var notMember = document.createElement('p');
          notMember.className = 'acc-fine';
          notMember.setAttribute('data-not-member', 'true');
          notMember.textContent = S.not_member
            || 'You are signed in, but this site has not added your account yet. Choose which side it is below and it is added to this site.';
          card.insertBefore(notMember, formIn);
        }
        /* An address that is not confirmed is said so plainly, with what it means and who can fix
         * it - not a promise of a message the site cannot send. */
        if (data.verified === false && S.unverified_note) {
          var unverified = document.createElement('p');
          unverified.className = 'acc-fine';
          unverified.textContent = S.unverified_note;
          card.insertBefore(unverified, formIn);
        }
        var signout = document.createElement('button');
        signout.type = 'button';
        signout.className = 'btn';
        signout.textContent = S.out_go;
        card.insertBefore(signout, formIn);

        /* Deleting the account. Two steps and a typed word, because this cannot be undone: the
         * first press only opens the box, and the box names what goes and what stays before it
         * offers the button. The password proves the person; an account with no password proves
         * itself with its own address instead, which the route enforces too. */
        var delOpen = document.createElement('button');
        delOpen.type = 'button';
        delOpen.className = 'acc-link-btn';
        delOpen.textContent = S.del_open || 'Delete this account';
        var delBox = document.createElement('div');
        delBox.className = 'acc-delete';
        delBox.hidden = true;
        var delHead = document.createElement('p');
        delHead.className = 'acc-fine';
        delHead.textContent = S.del_h || 'Delete this account?';
        var delWhat = document.createElement('p');
        delWhat.className = 'acc-fine';
        delWhat.textContent = S.del_what || '';
        var delWord = document.createElement('input');
        delWord.type = 'text';
        delWord.autocomplete = 'off';
        delWord.placeholder = S.del_word || 'Type delete to confirm';
        delWord.setAttribute('aria-label', S.del_word || 'Type delete to confirm');
        var delProof = document.createElement('input');
        delProof.autocomplete = 'current-password';
        if (data.password === false) {
          delProof.type = 'email';
          delProof.placeholder = S.del_email || 'The account address';
          delProof.setAttribute('aria-label', S.del_email || 'The account address');
        } else {
          delProof.type = 'password';
          delProof.placeholder = S.del_pass || 'Your password';
          delProof.setAttribute('aria-label', S.del_pass || 'Your password');
        }
        var delGo = document.createElement('button');
        delGo.type = 'button';
        delGo.className = 'btn';
        delGo.textContent = S.del_go || 'Delete the account';
        var delCancel = document.createElement('button');
        delCancel.type = 'button';
        delCancel.className = 'acc-link-btn';
        delCancel.textContent = S.del_cancel || 'Keep the account';
        var delSaid = document.createElement('p');
        delSaid.className = 'acc-alert';
        delSaid.setAttribute('role', 'alert');
        delSaid.hidden = true;
        delBox.appendChild(delHead);
        delBox.appendChild(delWhat);
        delBox.appendChild(delWord);
        delBox.appendChild(delProof);
        delBox.appendChild(delGo);
        delBox.appendChild(delCancel);
        delBox.appendChild(delSaid);
        card.insertBefore(delOpen, formIn);
        card.insertBefore(delBox, formIn);
        delOpen.addEventListener('click', function () {
          delBox.hidden = false;
          delOpen.hidden = true;
          delWord.focus();
        });
        delCancel.addEventListener('click', function () {
          delBox.hidden = true;
          delOpen.hidden = false;
          delSaid.hidden = true;
          delWord.value = '';
          delProof.value = '';
        });
        delGo.addEventListener('click', async function () {
          if (delGo.disabled) return;
          delGo.disabled = true;
          delSaid.hidden = true;
          var body = { tenant: tenant, confirm: delWord.value.trim() };
          if (data.password === false) body.email = delProof.value.trim();
          else body.password = delProof.value;
          try {
            var answer = await post('/api/auth/delete', body);
            if (answer.ok) {
              delSaid.textContent = S.del_done || 'The account is deleted.';
              delSaid.hidden = false;
              delGo.hidden = true;
              delCancel.hidden = true;
              delWord.disabled = true;
              delProof.disabled = true;
              window.setTimeout(function () { window.location.assign(cfg.back); }, 1500);
              return;
            }
            delSaid.textContent = answer.data.message || S.err_generic;
            delSaid.hidden = false;
          } catch (e) {
            delSaid.textContent = S.unavailable || S.err_generic;
            delSaid.hidden = false;
          } finally {
            delGo.disabled = false;
          }
        });

        /* Which side of this site this account is. DentaLoop has a clinic and a lab, HomzDoctor a
         * patient and a doctor; the choice is the person's and it takes effect here, with no owner
         * in the loop. A doctor still needs a licence, and the account stays unverified until the
         * owner has checked it, so the sentence says that rather than pretending otherwise. */
        /* A choice is offered only where the person may take it. An appointed role - a reviewer,
         * or a side the owner set - gets a sentence instead: a control that answers with a refusal
         * is worse than a sentence that explains why there is no control. */
        /* An account with no side at all is offered the choice: that is how it joins. An account
         * with a side the person may take keeps the control; one with a side the owner appointed
         * gets a sentence instead. */
        var roleChoosable = Boolean(cfg.roles && cfg.roles.length)
          && (data.role ? cfg.roles.some(function (o) { return o.value === data.role; }) : true);
        if (cfg.roles && cfg.roles.length && !roleChoosable && data.role) {
          var appointedLine = document.createElement('p');
          appointedLine.className = 'acc-fine';
          appointedLine.textContent = (S.role_set || 'This account is {role} here, which the site owner set.')
            .replace('{role}', data.role);
          card.insertBefore(appointedLine, formIn);
        }
        if (roleChoosable) {
          var roleBox = document.createElement('div');
          roleBox.className = 'acc-role';
          var roleLabel = document.createElement('label');
          roleLabel.className = 'acc-fine';
          roleLabel.setAttribute('for', 'acc-role');
          roleLabel.textContent = S.role_h || 'This account is for';
          var roleSelect = document.createElement('select');
          roleSelect.id = 'acc-role';
          /* Nothing is chosen until the store says it is. The control used to show its first
           * option on an account with no role, so a person read "An importer" on a page where the
           * account had no side at all and the site showed no desk: the page and the store
           * disagreeing in the one place a person makes the choice. The empty option is what an
           * unsaved account looks like, and the line under it says so. */
          var stored = data.role || '';
          var blank = document.createElement('option');
          blank.value = '';
          blank.textContent = S.role_pick || 'Not chosen yet';
          if (!stored) blank.selected = true;
          roleSelect.appendChild(blank);
          cfg.roles.forEach(function (option) {
            var el = document.createElement('option');
            el.value = option.value;
            el.textContent = option.label;
            if (stored === option.value) el.selected = true;
            roleSelect.appendChild(el);
          });
          var licence = document.createElement('div');
          licence.className = 'acc-licence';
          licence.hidden = roleSelect.value !== 'doctor';
          var licenceNo = document.createElement('input');
          licenceNo.type = 'text';
          licenceNo.id = 'acc-licence-no';
          licenceNo.autocomplete = 'off';
          var licenceCountry = document.createElement('input');
          licenceCountry.type = 'text';
          licenceCountry.id = 'acc-licence-country';
          licenceCountry.autocomplete = 'country-name';
          var licenceLabel = document.createElement('label');
          licenceLabel.className = 'acc-fine';
          licenceLabel.setAttribute('for', 'acc-licence-no');
          licenceLabel.textContent = S.up_licence || 'Licence number';
          licence.appendChild(licenceLabel);
          licence.appendChild(licenceNo);
          licence.appendChild(licenceCountry);
          var roleSave = document.createElement('button');
          roleSave.type = 'button';
          roleSave.className = 'btn';
          roleSave.textContent = S.role_go || 'Save';
          var roleSaid = document.createElement('p');
          roleSaid.className = 'acc-fine';
          roleSaid.setAttribute('role', 'status');
          /* One line for the state of the choice itself, separate from the answer to a save. */
          var roleState = document.createElement('p');
          roleState.className = 'acc-fine';
          roleState.id = 'acc-role-state';
          roleState.textContent = stored ? '' : (S.role_none || 'No side is chosen yet. Nothing on this site is decided by this account until you save one.');
          roleBox.appendChild(roleLabel);
          roleBox.appendChild(roleSelect);
          roleBox.appendChild(licence);
          roleBox.appendChild(roleSave);
          roleBox.appendChild(roleState);
          roleBox.appendChild(roleSaid);
          card.insertBefore(roleBox, formIn);
          roleSelect.addEventListener('change', function () {
            licence.hidden = roleSelect.value !== 'doctor';
            /* A selection that has not been saved is not a side. Saying so is the difference
             * between a control that is honest and one that looks decided. */
            if (roleSelect.value !== stored) {
              roleState.textContent = S.role_unsaved || 'Not saved yet. Press Save for this to take effect.';
            } else {
              roleState.textContent = stored ? '' : (S.role_none || 'No side is chosen yet. Nothing on this site is decided by this account until you save one.');
            }
          });
          roleSave.addEventListener('click', async function () {
            var body = { tenant: tenant, role: roleSelect.value };
            if (roleSelect.value === 'doctor') {
              body.licence_no = licenceNo.value.trim();
              body.licence_country = licenceCountry.value.trim();
            }
            if (roleSave.disabled) return;
            roleSave.disabled = true;
            roleSaid.textContent = '';
            try {
              var answer = await post('/api/auth/role', body);
              if (answer.ok) {
                stored = answer.data.role;
                roleState.textContent = '';
                var chosen = cfg.roles.filter(function (o) { return o.value === answer.data.role; })[0];
                roleSaid.textContent = (S.role_done || 'Saved. This account is now {role}.')
                  .replace('{role}', chosen ? chosen.label : answer.data.role);
                if (answer.data.status === 'invited') roleSaid.textContent += ' ' + (S.role_note || '');
              } else {
                roleSaid.textContent = answer.data.message || S.err_generic;
              }
            } catch (e) {
              roleSaid.textContent = S.unavailable || S.err_generic;
            } finally {
              roleSave.disabled = false;
            }
          });
        }
        formIn.hidden = true;
        formUp.hidden = true;
        if (tabs) tabs.hidden = true;
        /* Connecting a Google account. It lives only in the signed-in state, it shows the
         * Google address and this account's address before anything is written, and the
         * server refuses the same three things the sign-in route refuses. */
        var connect = document.createElement('div');
        connect.className = 'acc-connect';
        connect.hidden = true;
        var connectHost = document.createElement('div');
        connectHost.id = 'acc-connect-google';
        var confirm = document.createElement('div');
        confirm.className = 'acc-confirm';
        confirm.hidden = true;
        var ask = document.createElement('p');
        ask.className = 'acc-ask';
        var yes = document.createElement('button');
        yes.type = 'button'; yes.className = 'btn'; yes.textContent = S.connect_yes || 'Link it';
        var no = document.createElement('button');
        no.type = 'button'; no.className = 'acc-link-btn'; no.textContent = S.connect_no || 'Cancel';
        var done = document.createElement('p');
        done.className = 'acc-fine'; done.hidden = true;
        confirm.appendChild(ask); confirm.appendChild(yes); confirm.appendChild(no); confirm.appendChild(done);
        connect.appendChild(connectHost); connect.appendChild(confirm);
        card.insertBefore(connect, formIn);

        var pendingCredential = null;
        var connectSetup = null;

        function showConfirm(shown) {
          // Rule 2: both addresses, before anything is written.
          ask.hidden = false;
          ask.textContent = (S.connect_ask || 'Link {email} to this account?')
            .replace('{email}', shown || 'that Google account')
            .replace('{account}', cfg.email || 'this account');
          confirm.hidden = false;
          connectHost.hidden = true;
          done.hidden = true;
          yes.hidden = false; no.hidden = false;
        }

        /* A connect finished by redirect comes back here with a pending id, not a credential: the
         * Google address is fetched and shown, and nothing is written until the button is pressed.
         * The same confirmation as the popup path, on the path where the page never saw the
         * credential itself. */
        var pendingId = new URLSearchParams(location.search).get('google_link') || '';
        if (pendingId && pendingId.length > 24) {
          connect.hidden = false;
          fetch('/api/auth/google-link-pending?tenant=' + encodeURIComponent(tenant) + '&pending=' + encodeURIComponent(pendingId), { credentials: 'same-origin', cache: 'no-store' })
            .then(readAnswer)
            .then(function (answer) {
              if (answer.unreadable) {
                ask.textContent = unreadableAnswer();
                confirm.hidden = false; yes.hidden = true;
                return;
              }
              var data = answer.data;
              if (!data || !data.google_email) {
                ask.textContent = S.err_generic;
                confirm.hidden = false; yes.hidden = true;
                return;
              }
              pendingCredential = null;
              ask.dataset.pending = pendingId;
              showConfirm(data.google_email);
            })
            .catch(function () {});
        }

        function renderConnect(g, mode) {
          if (!connectSetup) return;
          connect.hidden = false;
          var init = {
            client_id: connectSetup.google_client_id,
            ux_mode: mode,
            auto_select: false,
            locale: googleLang(),
            callback: function (response) {
              var credential = response && response.credential;
              if (!credential) return;
              pendingCredential = credential;
              showConfirm(emailInCredential(credential));
            },
          };
          if (mode === 'redirect') {
            /* Google posts the credential to the site, not to this page, and a cross-site post
             * carries no session cookie. So the page asks for an intent first: it names this
             * account, travels in a cookie, and is spent the moment the callback reads it. */
            init.login_uri = null;
            askIntent(function (ready) {
              if (!ready) { ask.textContent = S.err_generic; confirm.hidden = false; yes.hidden = true; return; }
              // Exactly the registered address, no query string; the intent cookie says the rest.
              init.login_uri = location.origin + '/api/auth/google-link-callback';
              g.accounts.id.initialize(init);
              connectHost.innerHTML = '';
              g.accounts.id.renderButton(connectHost, {
                type: 'standard', theme: 'outline', size: 'medium', text: 'continue_with',
                shape: 'rectangular', logo_alignment: 'left',
                locale: googleLang(), width: googleWidth(connectHost, 280),
              });
              nameGoogle(connectHost, S.google_connect_btn);
              connectHost.hidden = false;
              connect.hidden = false;
            }, null);
            return;
          }
          g.accounts.id.initialize(init);
          connectHost.innerHTML = '';
          g.accounts.id.renderButton(connectHost, {
            type: 'standard', theme: 'outline', size: 'medium', text: 'continue_with',
            shape: 'rectangular', logo_alignment: 'left',
            locale: googleLang(), width: googleWidth(connectHost, 280),
          });
          nameGoogle(connectHost, S.google_connect_btn);
          connectHost.hidden = false;
        }

        var connectRedirect = false;
        function connectUseRedirect() {
          if (connectRedirect || pendingCredential) return;
          connectRedirect = true;
          // The sentence goes in this card's own line, not the sign-in card's: that card is
          // hidden while someone is signed in, and a message written into a hidden card is a
          // message nobody reads.
          ask.hidden = true;
          yes.hidden = true; no.hidden = true;
          done.hidden = false;
          done.textContent = S.connect_retry || 'Google closed before the connect finished. Press the button once more and this page will come back to you.';
          confirm.hidden = false;
          var g = window.google;
          if (g && g.accounts && g.accounts.id) renderConnect(g, 'redirect');
        }

        setupInfo().then(function (data) {
          if (!data || data.google !== true || !data.google_client_id) return;
          connectSetup = data;
          return loadGoogle().then(function (g) {
            if (!g || !g.accounts || !g.accounts.id) return;
            popupFallback = function () { connectUseRedirect(); };
            renderConnect(g, 'popup');
          });
        }).catch(function () {});

        no.addEventListener('click', function () {
          pendingCredential = null;
          confirm.hidden = true;
          connectHost.hidden = false;
        });
        yes.addEventListener('click', async function () {
          var pending = ask.dataset.pending || '';
          if (!pendingCredential && !pending) return;
          yes.disabled = true;
          var was = yes.textContent;
          yes.textContent = S.working || 'Working...';
          try {
            var result = pending
              ? await post('/api/auth/google-link-confirm', { tenant: tenant, pending: pending })
              : await post('/api/auth/google-link', { tenant: tenant, credential: pendingCredential });
            if (result.ok) {
              done.textContent = (S.connect_done || 'Google is connected: {email}.').replace('{email}', result.data.google_email || '');
              done.hidden = false;
              ask.hidden = true;
              yes.hidden = true; no.hidden = true;
              connectHost.hidden = true;
            } else {
              ask.textContent = result.data.message || S.err_generic;
            }
          } catch (e) {
            ask.textContent = S.unavailable || S.err_generic;
          } finally {
            yes.disabled = false; yes.textContent = was;
          }
        });

        signout.addEventListener('click', async function () {
          if (signout.disabled) return;
          signout.disabled = true;
          say('');
          try {
            var out = await post('/api/auth/signout' + suffix, {});
            if (!out.ok || out.data.signed_out !== true) { say(S.err_generic); return; }
            /* Reloaded with the reason in the address, because the reload is what puts the
             * form back and a message written before it would not survive. The page reads
             * the reason on the way in and takes it out of the address bar. */
            window.location.assign(window.location.pathname + '?signedout=1');
          } catch (_) {
            say(S.err_generic);
          } finally {
            signout.disabled = false;
          }
        });
      })
      .catch(function () {});
  }
})();
