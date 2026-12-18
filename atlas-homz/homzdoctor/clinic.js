// The clinician's page: sign in, read the queue, approve a case or write down
// what needs correcting. Every decision is stored on the server with the
// reviewer's name and time, and the person sees it on their own page.
import { renderCase, statusBanner, triageBanner, t, esc, when, lang } from './render.js';

const $ = (id) => document.getElementById(id);
const state = { clinician: null, cases: [], selected: null, corrections: [], mode: null };

const live = $('hd-live');
function say(message, bad) {
  live.textContent = message || '';
  live.dataset.state = bad ? 'bad' : message ? 'ok' : '';
}

// Sign-in problems belong beside the fields, not in the status line under the whole
// card: the person is looking at the password box when it fails.
function signInError(message) {
  const box = $('hd-signin-error');
  if (!box) return say(message, true);
  box.textContent = message || '';
  box.hidden = !message;
}

function clearSignInError() {
  signInError('');
}

// A blank panel while the queue loads reads as "nothing here" or as a broken
// page. It says which one it is.
function loading(where, message) {
  const box = $(where);
  if (box) box.innerHTML = `<p class="sub" role="status">${esc(message)}</p>`;
}

async function api(path, options = {}) {
  const response = await fetch(path, { credentials: 'same-origin', cache: 'no-store', ...options });
  let data = {};
  try { data = await response.json(); } catch {}
  return { ok: response.ok, status: response.status, data };
}

/* ---------------------------------------------------------------- views */
function panel(name) {
  for (const id of ['hd-signin-view', 'hd-setup-view', 'hd-reset-view', 'hd-queue-view', 'hd-detail-view']) $(id).hidden = id !== name;
  if (name === 'hd-queue-view') $('hd-detail-view').hidden = true;
}

function signedIn(name) {
  $('hd-who').textContent = name ? (lang === 'ar' ? `مسجّل باسم ${name}` : `Signed in as ${name}`) : '';
  $('hd-signout').hidden = !name;
}

/* ------------------------------------------------------------------ auth */
$('hd-signin-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const email = $('hd-email').value.trim();
  const password = $('hd-password').value;
  clearSignInError();
  if (!email || !password) return signInError(lang === 'ar' ? 'اكتب الإيميل والباسورد.' : 'Enter the email and the password.');
  say(lang === 'ar' ? 'بيدخل…' : 'Signing in…');
  const result = await api('/api/homz/clinic/login', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password }),
  });
  if (!result.ok) {
    let message = result.data.message || (lang === 'ar' ? 'الدخول مش نافع.' : 'That sign-in did not work.');
    // The server counts wrong passwords per connection and answers 429 when the count is
    // spent. A 401 is the moment to say the count exists, so the next failure is not a
    // surprise.
    if (result.status === 401) {
      message += lang === 'ar'
        ? ' المحاولات من الاتصال ده محدودة: ٨ محاولات، وبعدها الدخول بيتوقف عشر دقايق.'
        : ' Attempts from this connection are limited: eight, then sign-in pauses for ten minutes.';
    }
    return signInError(message);
  }
  $('hd-password').value = '';
  clearSignInError();
  say('');
  await loadQueue();
});

$('hd-setup-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const body = { name: $('hd-setup-name').value.trim(), email: $('hd-setup-email').value.trim(), password: $('hd-setup-password').value };
  if (body.password.length < 10) return say(lang === 'ar' ? 'الباسورد ١٠ حروف على الأقل.' : 'Use at least 10 characters for the password.', true);
  say(lang === 'ar' ? 'بيعمل الحساب…' : 'Creating the account…');
  const result = await api('/api/homz/clinic/setup', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  if (!result.ok) return say(result.data.message || (lang === 'ar' ? 'الحساب مش اتعمل.' : 'The account was not created.'), true);
  $('hd-setup-password').value = '';
  say('');
  await loadQueue();
});

// A reset link carries its token in the query string. It is read once, kept in memory, and
// removed from the address bar and the history entry immediately, so it does not sit in a
// log, a bookmark or a shared screen. The page never acts on the token by itself: only the
// submit below redeems it.
let resetToken = null;

$('hd-reset-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const box = $('hd-reset-error');
  const password = $('hd-reset-password').value;
  const bad = (message) => { box.textContent = message; box.hidden = !message; };
  bad('');
  if (!resetToken) return bad(lang === 'ar' ? 'الرابط مش كامل. اطلب رابط جديد.' : 'That link is incomplete. Ask for a new one.');
  if (password.length < 10) return bad(lang === 'ar' ? 'الباسورد ١٠ حروف على الأقل.' : 'Use at least 10 characters for the new password.');
  const result = await api('/api/homz/clinic/reset', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token: resetToken, password }),
  });
  if (!result.ok) return bad(result.data.message || (lang === 'ar' ? 'الباسورد مش اتغيّر.' : 'The password was not changed.'));
  resetToken = null;
  $('hd-reset-password').value = '';
  panel('hd-signin-view');
  say(lang === 'ar' ? 'الباسورد اتغيّر. سجّل الدخول بالباسورد الجديد.' : 'Password set. Sign in with the new one.');
});

$('hd-signout').addEventListener('click', async () => {
  await api('/api/homz/clinic/logout', { method: 'POST' });
  state.clinician = null;
  signedIn(null);
  panel('hd-signin-view');
  say('');
});

/* ----------------------------------------------------------------- queue */
async function loadQueue() {
  const result = await api('/api/homz/clinic/cases');
  if (result.status === 401) { panel('hd-signin-view'); signedIn(null); return; }
  if (!result.ok) { say(result.data.message || 'Could not read the queue.', true); return; }
  state.clinician = result.data.clinician;
  state.cases = result.data.cases;
  signedIn(result.data.clinician.name);
  drawQueue(result.data.counts);
  panel('hd-queue-view');
}

function drawQueue(counts) {
  $('hd-counts').innerHTML = [
    ['waiting', counts.waiting], ['corrections', counts.corrections], ['approved', counts.approved],
  ].map(([key, value]) => `<span class="pill" data-status="${key}"><b>${value}</b> ${esc(t('status' + key.charAt(0).toUpperCase() + key.slice(1)))}</span>`).join('');
  if (!state.cases.length) {
    $('hd-queue').innerHTML = `<li class="hd-empty">${esc(lang === 'ar' ? 'مفيش حالات في الطابور لسه.' : 'No cases in the queue yet.')}</li>`;
    return;
  }
  $('hd-queue').innerHTML = state.cases.map((c) => `<li>
    <button type="button" class="hd-queue-item" data-id="${esc(c.id)}" data-status="${esc(c.status)}">
      <span class="hd-queue-main"><b>${esc(c.main || '—')}</b>
        <small>${esc(t('age.' + c.age) || '')} · ${esc(t('dur.' + c.duration) || '')} · ${esc(t('lSeverity'))} <span dir="ltr">${esc(c.severity)}/10</span></small></span>
      <span class="hd-queue-meta">
        ${c.triage === 'emergency' ? `<span class="hd-flag" data-flag="high">${esc(t('triageEmergency'))}</span>` : c.triage === 'urgent' ? `<span class="hd-flag" data-flag="unknown">${esc(t('triageUrgent'))}</span>` : ''}
        ${c.prescription === 'draft' ? `<span class="hd-flag" data-flag="unknown">${esc(t('rxTitle'))}</span>` : ''}
        <span class="hd-flag" data-flag="${c.status === 'waiting' ? 'unknown' : c.status === 'approved' ? 'normal' : 'high'}">${esc(t(c.status === 'approved' ? 'approved' : c.status === 'corrections' ? 'corrections' : 'statusWaiting'))}</span>
        ${c.labs_flagged ? `<span class="tag sample">${c.labs_flagged} ${esc(t('secLabs'))}</span>` : ''}
        ${c.interactions ? `<span class="tag sample">${c.interactions} ${esc(t('interactionWarn'))}</span>` : ''}
        <span class="sub">${esc(when(c.created_at))}</span>
      </span>
    </button></li>`).join('');
  for (const button of document.querySelectorAll('.hd-queue-item')) {
    button.addEventListener('click', () => openCase(button.dataset.id));
  }
}

async function openCase(id) {
  say(lang === 'ar' ? 'بيحمّل الحالة…' : 'Loading the case…');
  const result = await api(`/api/homz/clinic/case?id=${encodeURIComponent(id)}`);
  if (!result.ok) return say(result.data.message || 'Could not open that case.', true);
  state.selected = result.data.case;
  state.corrections = [];
  state.mode = null;
  drawDetail();
  panel('hd-detail-view');
  say('');
}

function drawDetail() {
  const record = state.selected;
  const imageUrl = (i) => `/api/homz/clinic/image?id=${encodeURIComponent(record.id)}&n=${i}`;
  $('hd-banner').innerHTML = triageBanner(record) + statusBanner(record);
  $('hd-case').innerHTML = renderCase(record, { imageUrl, clinician: true });
  drawRx();
  $('hd-meta').textContent = `${t('caseRef')} ${record.id.slice(0, 8)} · ${when(record.created_at)}`;
  $('hd-review-note').value = '';
  drawCorrections();
  $('hd-review-actions').hidden = false;
  $('hd-review-note-wrap').hidden = true;
  $('hd-correction-wrap').hidden = true;
  // A pending prescription is this case's decision: approving the case above it
  // would leave the prescription unreleased, so that button steps aside and says
  // where the real approval is.
  const rxPending = Boolean(record.prescription && record.prescription.status === 'draft');
  $('hd-approve').hidden = rxPending;
  $('hd-approve').disabled = record.status === 'approved';
  $('hd-request').disabled = record.status === 'approved';
  $('hd-rx-note-line').hidden = !rxPending;
}

// The prescription draft, with every field editable. Approving here is the
// clinical decision the case was waiting for: it releases the prescription to the
// person and records who did it, in what version, and when.
function drawRx() {
  const record = state.selected;
  const rx = record && record.prescription;
  const box = $('hd-rx-panel');
  if (!box) return;
  if (!rx) { box.innerHTML = ''; return; }
  const ar = lang === 'ar';
  if (rx.status !== 'draft') {
    box.innerHTML = `<section class="hd-card hd-rx" data-status="${esc(rx.status)}"><div class="hd-card-head"><h2>${esc(t('rxTitle'))}</h2>
      <span class="hd-flag" data-flag="${rx.status === 'approved' ? 'normal' : 'high'}">${esc(rx.status === 'approved' ? t('rxApproved') : t('rxRejected'))}</span></div>
      <p class="sub">${esc(rx.reviewed_by ? rx.reviewed_by.name : '')} · ${esc(when(rx.reviewed_at))}${rx.note ? ' · ' + esc(rx.note) : ''}</p></section>`;
    return;
  }
  const fields = ['drug', 'dose', 'route', 'frequency', 'duration', 'notes'];
  box.innerHTML = `<section class="hd-card hd-rx" data-status="draft"><div class="hd-card-head"><h2>${esc(t('rxTitle'))}</h2>
  <span class="hd-flag" data-flag="unknown">${esc(ar ? 'مسودة' : 'draft')}</span></div>
  <p class="sub">${esc(rx.basis || '')}</p>
  <p class="sub">${esc(rx.prepared_by || '')}</p>
  <ul class="hd-rx-items">${(rx.items || []).map((row, i) => `<li>${fields.map((f) => `<label><span class="sub">${esc(f)}</span>
    <input data-rx="${i}" data-f="${f}" value="${esc(row[f] || '')}" aria-label="${esc(f)} ${i + 1}"></label>`).join('')}</li>`).join('')}</ul>
  <div class="field" style="margin-top:12px"><label for="hd-rx-note">${esc(ar ? 'ملاحظة للصيدلي أو للمريض' : 'Note for the person or the pharmacy')}</label>
    <textarea id="hd-rx-note" rows="2"></textarea></div>
  <div class="actions" style="margin-top:10px">
    <button class="btn small" type="button" data-rx-act="approved">${esc(ar ? 'اعتمد الروشتة' : 'Approve the prescription')}</button>
    <button class="btn ghost small" type="button" data-rx-act="rejected">${esc(ar ? 'ارفض' : 'Refuse')}</button>
  </div></section>`;

  for (const button of box.querySelectorAll('[data-rx-act]')) {
    button.addEventListener('click', async () => {
      const decision = button.dataset.rxAct;
      const note = ($('hd-rx-note') && $('hd-rx-note').value.trim()) || '';
      if (decision === 'rejected' && !note) return say(ar ? 'اكتب سبب الرفض.' : 'Say why it is being refused.', true);
      const items = [...box.querySelectorAll('[data-rx]')].reduce((acc, input) => {
        const index = Number(input.dataset.rx);
        acc[index] = acc[index] || {};
        acc[index][input.dataset.f] = input.value.trim();
        return acc;
      }, []).filter(Boolean);
      button.disabled = true;
      const result = await api('/api/homz/clinic/prescription', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: record.id, decision, note, items }),
      });
      button.disabled = false;
      if (!result.ok) return say(result.data.message || 'That decision was not saved.', true);
      state.selected = result.data.case;
      say(ar ? 'الروشتة اتسجلت.' : 'The prescription decision is saved.');
      drawDetail();
      await loadQueue();
    });
  }
}

function drawCorrections() {
  const box = $('hd-correction-list');
  box.innerHTML = state.corrections.map((c, i) => `<li><b>${esc(t('field.' + c.field) || c.field)}</b>: ${esc(c.text)}
    ${c.before ? `<br><span class="sub">${esc(t('lOriginal'))}: ${esc(c.before)}</span>` : ''}
    <button type="button" class="icon-btn" data-drop="${i}" aria-label="remove">×</button></li>`).join('');
  for (const button of box.querySelectorAll('[data-drop]')) {
    button.addEventListener('click', () => { state.corrections.splice(Number(button.dataset.drop), 1); drawCorrections(); });
  }
}

$('hd-add-correction').addEventListener('click', () => {
  const field = $('hd-field').value;
  const text = $('hd-correction-text').value.trim();
  if (!text) return say(lang === 'ar' ? 'اكتب المطلوب تصحيحه.' : 'Write what needs correcting.', true);
  const before = originalFor(field);
  state.corrections.push({ field, text, before });
  $('hd-correction-text').value = '';
  drawCorrections();
  say('');
});

function originalFor(field) {
  const intake = state.selected.intake || {};
  if (field === 'main') return intake.main || '';
  if (field === 'duration') return t('dur.' + intake.duration) || '';
  if (field === 'severity') return String(intake.severity);
  if (field === 'onset') return t('onset.' + intake.onset) || '';
  if (field === 'symptoms') return (intake.symptoms || []).map((s) => t('sym.' + s)).join(', ');
  if (field === 'meds') return (intake.meds || []).join('; ');
  if (field === 'allergies') return intake.allergies || '';
  if (field === 'history') return intake.history || '';
  if (field === 'labs') return ((state.selected.labs && state.selected.labs.rows) || []).map((r) => `${r.name} ${r.value} ${r.given_unit || ''}`).join('; ');
  if (field === 'images') return ((state.selected.images) || []).map((i) => i.name).join(', ');
  return '';
}

$('hd-approve').addEventListener('click', async () => {
  $('hd-review-note-wrap').hidden = false;
  $('hd-correction-wrap').hidden = true;
  state.mode = 'approved';
  $('hd-note-label').textContent = lang === 'ar' ? 'ملاحظة للمريض (اختياري)' : 'Note for the person (optional)';
  $('hd-submit-review').textContent = lang === 'ar' ? 'اعتمد الحالة' : 'Approve the case';
  $('hd-submit-review').dataset.mode = 'approved';
  $('hd-review-note').focus();
});

$('hd-request').addEventListener('click', () => {
  $('hd-review-note-wrap').hidden = false;
  $('hd-correction-wrap').hidden = false;
  state.mode = 'corrections';
  $('hd-note-label').textContent = lang === 'ar' ? 'ملاحظة للمريض (مطلوبة)' : 'Note for the person (required)';
  $('hd-submit-review').textContent = lang === 'ar' ? 'ابعت التصحيحات' : 'Send the corrections';
  $('hd-submit-review').dataset.mode = 'corrections';
  $('hd-review-note').focus();
});

$('hd-submit-review').addEventListener('click', async () => {
  const mode = $('hd-submit-review').dataset.mode;
  if (!mode) return;
  const note = $('hd-review-note').value.trim();
  if (mode === 'corrections' && !note) return say(lang === 'ar' ? 'اكتب ملاحظة.' : 'Write a note.', true);
  if (mode === 'corrections' && !state.corrections.length) return say(lang === 'ar' ? 'ضيف بند واحد على الأقل محتاج تصحيح.' : 'Add at least one item that needs correcting.', true);
  const button = $('hd-submit-review');
  button.disabled = true;
  say(lang === 'ar' ? 'بيسجّل القرار…' : 'Recording the decision…');
  const result = await api('/api/homz/clinic/review', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id: state.selected.id, decision: mode, note, corrections: state.corrections }),
  });
  button.disabled = false;
  if (!result.ok) return say(result.data.message || 'That review was not saved.', true);
  state.selected = result.data.case;
  say(lang === 'ar' ? 'القرار اتسجّل، والحالة ظاهرة للمريض دلوقتي.' : 'Saved. The person sees this on their case page now.');
  drawDetail();
  await loadQueue();
});

$('hd-back').addEventListener('click', async () => { await loadQueue(); });

/* ------------------------------------------------------------------ boot */
function takeResetToken() {
  const url = new URL(window.location.href);
  const token = url.searchParams.get('reset');
  if (!token) return null;
  url.searchParams.delete('reset');
  window.history.replaceState({}, '', url.pathname + (url.search ? url.search : '') + url.hash);
  return token;
}

async function boot() {
  resetToken = takeResetToken();
  if (resetToken) { panel('hd-reset-view'); signedIn(null); return; }
  loading('hd-queue', lang === 'ar' ? 'بنجيب الطابور…' : 'Loading the queue…');
  const setup = await api('/api/homz/clinic/setup');
  if (!setup.ok) {
    loading('hd-queue', (setup.data && setup.data.message) || (lang === 'ar' ? 'السيرفر ما ردش. جرّب تحديث الصفحة.' : 'The server did not answer. Reload the page.'));
    panel('hd-queue-view');
    return;
  }
  if (setup.data.needs_setup) { panel('hd-setup-view'); signedIn(null); return; }
  await loadQueue();
}
boot();
