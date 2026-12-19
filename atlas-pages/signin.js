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
  read('/api/auth/verified/' + tenant).then(function (verified) {
    if (verified && verified.enabled === true && verified.tenant === tenant) {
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
