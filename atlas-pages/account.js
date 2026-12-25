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
  var tenant = cfg.tenant || '';

  function $(id) { return document.getElementById(id); }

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

  // A reset link carries its token in the query string. It is read once, kept in memory and
  // removed from the address bar and the history entry straight away.
  var resetToken = null;
  var currentSession = false;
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

  if ($('acc-reset')) {
    $('acc-reset').addEventListener('submit', async function (event) {
      event.preventDefault();
      var box = $('acc-reset-error');
      var password = $('reset-pass').value;
      var bad = function (message) { box.textContent = message || ''; box.hidden = !message; };
      bad('');
      if (!resetToken) return bad(S.err_generic);
      if (password.length < 10) return bad(S.err_password);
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
  fetch('/api/auth/setup' + '?tenant=' + encodeURIComponent(tenant), { credentials: 'same-origin', cache: 'no-store' })
    .then(function (r) { return r.ok ? r.json() : null; })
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

  function after() {
    // Back to the site the account belongs to, now signed in.
    window.location.assign(cfg.back);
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
      if (result.ok) return after();
      rejected = result.status === 401;
      say(result.data.error === 'no_accounts' ? S.no_accounts : (result.data.message || S.err_generic));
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
    if (body.password.length < 10) return say(S.err_password);
    var button = this.querySelector('button[type=submit]');
    button.disabled = true; button.textContent = S.working || 'Working...';
    try {
      var result = await post('/api/auth/signup', body);
      // A doctor lands unverified, and the screen says so instead of walking away from it.
      if (result.ok) {
        if (result.data.status === 'invited') return say(S.up_invited);
        return after();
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
      if (result.ok) return after();
      say(result.data.message || S.err_generic);
    } catch (e) {
      say(S.unavailable || S.err_generic);
    } finally {
      if (slot) slot.removeAttribute('aria-busy');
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
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = function () { resolve(window.google || null); };
      script.onerror = function () { resolve(null); };
      document.head.appendChild(script);
    });
    return googleLoading;
  }

  function setupInfo() {
    return fetch('/api/auth/setup?tenant=' + encodeURIComponent(tenant), { credentials: 'same-origin', cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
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

  (function googleButton() {
    var slot = $('acc-google');
    if (!slot || currentSession || resetToken) return;
    setupInfo()
      .then(function (data) {
        if (!data || data.google !== true || !data.google_client_id) return;
        // Through the one loader. Building the script here by hand is what left this button
        // dead once: the element was created, appended and given an onload, but never a src.
        return loadGoogle().then(function (g) {
          if (!g || !g.accounts || !g.accounts.id) return;
          g.accounts.id.initialize({
            client_id: data.google_client_id,
            ux_mode: 'popup',
            auto_select: false,
            callback: function (response) { sendGoogle(response && response.credential); },
          });
          var host = $('acc-google-button');
          if (!host) return;
          g.accounts.id.renderButton(host, {
            type: 'standard', theme: 'outline', size: 'large', text: 'signin_with',
            shape: 'rectangular', logo_alignment: 'left',
            locale: cfg.lang === 'ar' ? 'ar' : 'en',
            width: 320,
          });
          slot.hidden = false;
        });
      })
      .catch(function () {});
  })();

  // Show the current project's session without touching other projects or the reset form.
  if (tenant && !resetToken) {
    var suffix = '?tenant=' + encodeURIComponent(tenant);
    fetch('/api/auth/me' + suffix, { credentials: 'same-origin', cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        if (!data || !data.signed_in) return;
        currentSession = true;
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
        var signout = document.createElement('button');
        signout.type = 'button';
        signout.className = 'btn';
        signout.textContent = S.out_go;
        card.insertBefore(signout, formIn);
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
        setupInfo().then(function (data) {
          if (!data || data.google !== true || !data.google_client_id) return;
          return loadGoogle().then(function (g) {
            if (!g || !g.accounts || !g.accounts.id) return;
            connect.hidden = false;
            g.accounts.id.initialize({
              client_id: data.google_client_id,
              ux_mode: 'popup',
              auto_select: false,
              callback: function (response) {
                var credential = response && response.credential;
                if (!credential) return;
                pendingCredential = credential;
                var shown = emailInCredential(credential);
                // Rule 2: both addresses, before anything is written.
                ask.textContent = (S.connect_ask || 'Link {email} to this account?')
                  .replace('{email}', shown || 'that Google account')
                  .replace('{account}', cfg.email || 'this account');
                confirm.hidden = false;
                connectHost.hidden = true;
                done.hidden = true;
              },
            });
            g.accounts.id.renderButton(connectHost, {
              type: 'standard', theme: 'outline', size: 'medium', text: 'continue_with',
              shape: 'rectangular', logo_alignment: 'left',
              locale: cfg.lang === 'ar' ? 'ar' : 'en', width: 280,
            });
          });
        }).catch(function () {});

        no.addEventListener('click', function () {
          pendingCredential = null;
          confirm.hidden = true;
          connectHost.hidden = false;
        });
        yes.addEventListener('click', async function () {
          if (!pendingCredential) return;
          yes.disabled = true;
          var was = yes.textContent;
          yes.textContent = S.working || 'Working...';
          try {
            var result = await post('/api/auth/google-link', { tenant: tenant, credential: pendingCredential });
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
            window.location.reload();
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
