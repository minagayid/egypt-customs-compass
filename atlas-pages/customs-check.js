'use strict';
/* The inspector's check: a declaration compared with the published rate.
 *
 * The page asks the server and prints what comes back. It does not decide a verdict, does not
 * round one, and does not show a pass it was not given: every word about the outcome comes from
 * the answer, and a check that could not be made says so with the reason the server gave.
 */
(function () {
  var form = document.getElementById('ck-form');
  if (!form) return;
  var out = document.getElementById('ck-out');
  var status = document.getElementById('ck-status');
  var go = document.getElementById('ck-go');
  var S = {};
  try { S = JSON.parse(document.getElementById('ck-i18n').textContent); } catch (e) { S = {}; }
  /* No copy, no form: the words below are the only ones this site writes outside a copy table,
   * because a page that cannot read its copy table has none to read. */
  if (!S.err) {
    var note = document.createElement('p');
    note.className = 'copy-missing';
    note.setAttribute('role', 'alert');
    note.textContent = 'This page could not load its own text, so it is not showing the form. Reload it. ' +
      'الصفحة مش قادرة تحمّل نصوصها، فمش هتعرض الاستمارة. اعمل تحديث.';
    form.parentNode.insertBefore(note, form);
    form.hidden = true;
    return;
  }

  function text(id, value) {
    var el = document.getElementById(id);
    if (el) el.textContent = value == null ? '' : String(value);
  }
  /* Latin digits in both languages. The site prints one numeral system everywhere, including its
   * Arabic prose, so an amount in Arabic-Indic digits on this page would be the one control that
   * argues with the rest of the site. */
  function money(amount, currency) {
    if (amount == null || amount === '') return '–';
    var n = Number(amount);
    if (!isFinite(n)) return '–';
    try {
      return n.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ' + (currency || '');
    } catch (e) { return n.toFixed(2) + ' ' + (currency || ''); }
  }
  /* The verdict sentence is built here, in the page's own language, from the numbers the server
   * sent. It used to print the server's English sentence on the Arabic page, which the walk found:
   * the heading was Arabic and the reason under it was not. A reason the page cannot say in its own
   * language (a refusal from the tariff engine) is printed as the engine wrote it, because inventing
   * a translation of a refusal is worse than showing it in the language it was written in. */
  function sentence(check) {
    if (!check || check.verdict === 'cannot_check' || check.verdict == null) return check && check.message ? check.message : '';
    var tol = money(check.tolerance && check.tolerance.amount, (check.tolerance && check.tolerance.currency) || check.currency);
    var diff = money(Math.abs(Number(check.difference) || 0), check.currency);
    var tpl = check.verdict === 'match' ? S.say_match
      : (Number(check.difference) > 0 ? S.say_over : S.say_under);
    if (!tpl) return check.message || '';
    return tpl.replace('{tol}', tol).replace('{diff}', diff);
  }
  function say(message) {
    status.textContent = message || '';
    status.hidden = !message;
  }

  // A verdict belongs to the inputs submitted, never a later edited declaration.
  var requestSequence = 0;
  function invalidateComparison() {
    requestSequence += 1;
    out.hidden = true;
    go.disabled = false;
    say('');
  }
  form.addEventListener('input', invalidateComparison);
  form.addEventListener('change', invalidateComparison);

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    if (go.disabled) return;
    var body = {
      input: (document.getElementById('ck-line').value || '').trim(),
      kind: 'text',
      jurisdiction: document.getElementById('ck-market').value,
      value: {
        invoice: document.getElementById('ck-inv').value,
        freight: document.getElementById('ck-frt').value,
        insurance: document.getElementById('ck-ins').value,
        currency: document.getElementById('ck-cur').value,
      },
      declared: { duty: document.getElementById('ck-duty').value },
    };
    out.hidden = true;
    if (!body.input) { say(S.err || 'The check could not be made.'); return; }
    var sequence = ++requestSequence;
    go.disabled = true;
    say(S.working || 'Reading the published line…');
    out.hidden = true;
    fetch('/api/customs/check', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }).then(function (r) { return r.json().then(function (data) { return { ok: r.ok, data: data }; }); })
      .then(function (answer) {
        if (sequence !== requestSequence) return;
        var data = answer.data || {};
        var check = data.check || {};
        var verdict = data.verdict || 'cannot_check';
        say('');
        out.hidden = false;
        text('ck-verdict', verdict === 'match' ? (S.verdict_match || 'Matches')
          : verdict === 'differs' ? (S.verdict_differs || 'Differs')
            : (S.verdict_cannot || 'Could not be checked'));
        text('ck-message', sentence(check) || (data.error && data.error.message) || data.message || S.err || '');
        var currency = (check.tolerance && check.tolerance.currency) || (check.currency) || '';
        text('ck-expected', money(check.expected, currency));
        text('ck-declared', money(check.declared, currency));
        text('ck-difference', check.difference == null ? '–' : money(check.difference, currency));
        text('ck-tolerance', check.tolerance
          ? money(check.tolerance.amount, check.tolerance.currency) + ' (' + check.tolerance.percent + '%, ' + check.tolerance.absolute + ')'
          : '–');
        var line = data.line || {};
        text('ck-line-read', line.code ? (line.code + ' · ' + (line.description_ar || '') + (line.citation ? ' · ' + line.citation : '')) : '–');
        /* The date the rate was read travels with the rate. Without it a verdict is a number
           from nowhere, which is the one thing a customs check cannot be. */
        text('ck-read-on', data.as_of ? ((S.read_on || 'Rate read on') + ' ' + data.as_of) : '');
        var parts = document.getElementById('ck-parts');
        if (parts) {
          parts.innerHTML = '';
          (check.expected_parts || []).forEach(function (part) {
            var li = document.createElement('li');
            li.textContent = (part.name || 'duty') + ': ' + (part.rate_text || '') + ' = ' + money(part.amount, currency);
            parts.appendChild(li);
          });
          if (check.customs_value != null) {
            var li2 = document.createElement('li');
            li2.textContent = (S.customs_value || 'Customs value') + ': ' + money(check.customs_value, currency);
            parts.appendChild(li2);
          }
        }
      })
      .catch(function () { if (sequence === requestSequence) say(S.err || 'The check could not be made.'); })
      .then(function () { if (sequence === requestSequence) go.disabled = false; });
  });
})();
