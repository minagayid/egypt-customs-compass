'use strict';
/* The exporter's check: does the destination's published line give this origin a better rate?
 *
 * The page prints what the server answers and nothing it was not given. A preference is never
 * asserted here: the verdict, the rates and the coverage file's own words all come from the
 * answer, and an origin the line does not list comes back as a refusal with a reason.
 */
(function () {
  var form = document.getElementById('og-form');
  if (!form) return;
  var out = document.getElementById('og-out');
  var status = document.getElementById('og-status');
  var go = document.getElementById('og-go');
  var S = {};
  try { S = JSON.parse(document.getElementById('og-i18n').textContent); } catch (e) { S = {}; }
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
  function say(message) { status.textContent = message || ''; status.hidden = !message; }
  function listInto(id, items, render, emptyText) {
    var ul = document.getElementById(id);
    if (!ul) return;
    ul.innerHTML = '';
    (items || []).forEach(function (item) {
      var li = document.createElement('li');
      li.textContent = render(item);
      ul.appendChild(li);
    });
    if (!items || !items.length) {
      /* An empty list under a heading reads as data the page could not find. The answer
         carries the sentence that says what the coverage file holds instead. */
      var li = document.createElement('li');
      li.textContent = emptyText || S.coverage_none || '';
      ul.appendChild(li);
    }
  }

  // An origin result belongs to the submitted inputs, never a later edited form.
  var requestSequence = 0;
  function invalidateOrigin() {
    requestSequence += 1;
    out.hidden = true;
    go.disabled = false;
    say('');
  }
  form.addEventListener('input', invalidateOrigin);
  form.addEventListener('change', invalidateOrigin);

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    if (go.disabled) return;
    var goods = (document.getElementById('og-goods').value || '').trim();
    var origin = (document.getElementById('og-origin').value || '').trim();
    out.hidden = true;
    if (!goods || !origin) { say(S.err || 'The origin could not be checked.'); return; }
    var sequence = ++requestSequence;
    go.disabled = true;
    say(S.working || 'Reading the destination\u2019s published line\u2026');
    out.hidden = true;
    fetch('/api/customs/origin', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        input: goods, kind: 'text',
        jurisdiction: document.getElementById('og-market').value,
        origin: origin,
      }),
    }).then(function (r) { return r.json().then(function (data) { return data; }); })
      .then(function (data) {
        if (sequence !== requestSequence) return;
        say('');
        out.hidden = false;
        var verdict = data.verdict || 'cannot_say';
        text('og-verdict', verdict === 'qualifies' ? (S.verdict_qualifies || 'Qualifies')
          : verdict === 'does_not_qualify' ? (S.verdict_does_not || 'Does not qualify')
            : verdict === 'no_preference_printed' ? (S.verdict_none || 'No preferential rate')
              : (S.verdict_cannot || 'Could not be settled'));
        text('og-message', data.message || (data.error && data.error.message) || S.err || '');
        var line = data.line || {};
        text('og-line', line.code ? (line.code + ' \u00b7 ' + (line.description_ar || '') + (line.citation ? ' \u00b7 ' + line.citation : '')) : '\u2013');
        text('og-read-on', data.as_of ? ((S.read_on || 'Rate read on') + ' ' + data.as_of) : '');
        listInto('og-rates', data.rates, function (r) {
          return (r.rate_text || '') + (r.origin_scope ? ' \u00b7 ' + r.origin_scope : '');
        });
        listInto('og-agreements', data.agreements, function (a) {
          return (a.agreement || '') + (a.state ? ': ' + a.state : '') + (a.why ? ' \u2014 ' + a.why : '');
        }, data.coverage_sentence || S.coverage_none || '');
      })
      .catch(function () { if (sequence === requestSequence) say(S.err || 'The origin could not be checked.'); })
      .then(function () { if (sequence === requestSequence) go.disabled = false; });
  });
})();
