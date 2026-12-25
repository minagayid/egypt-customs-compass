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
    try {
      var result = await post('/api/auth/signin', { tenant: tenant, email: email, password: password });
      if (result.ok) return after();
      say(result.data.error === 'no_accounts' ? S.no_accounts : (result.data.message || S.err_generic));
    } catch (e) {
      say(S.err_generic);
    } finally {
      $('in-pass').value = '';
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
    // Only DentaLoop asks this, and only it sends it: everywhere else the account has one kind.
    if ($('up-role')) body.role = $('up-role').value;
    if (!body.email) return say(S.err_email);
    if (body.password.length < 10) return say(S.err_password);
    var button = this.querySelector('button[type=submit]');
    button.disabled = true; button.textContent = S.working || 'Working...';
    try {
      var result = await post('/api/auth/signup', body);
      if (result.ok) return after();
      say(result.data.message || S.err_generic);
      if (result.data.error === 'account_exists') showTab('in');
    } catch (e) {
      say(S.err_generic);
    } finally {
      button.disabled = false; button.textContent = (cfg.lang === 'ar' ? 'اعمل الحساب' : 'Create the account');
    }
  });

  // Show the current project's session without touching other projects or the reset form.
  if (tenant && !resetToken) {
    var suffix = '?tenant=' + encodeURIComponent(tenant);
    fetch('/api/auth/me' + suffix, { credentials: 'same-origin', cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        if (!data || !data.signed_in) return;
        currentSession = true;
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
