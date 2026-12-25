// Assigned clinicians can inspect fictional fixtures and confirm transcription.
// No clinical assessment, prescription, or patient delivery happens here.
import { renderCase, screenedFromTriage, statusBanner, triageBanner, t, esc, when, lang, queueRefusal, closedCopy, severityValue } from './render.js';
import { statusLine } from './status.mjs';

const $ = (id) => document.getElementById(id);
const state = { clinician: null, cases: [], selected: null, corrections: [], mode: null, demo: false };

/* The demonstration reviewer, mirrored from functions/api/homz/clinic/demo-queue.mjs so a review
   built in this page carries the same identity the server would have put on it. A test holds the
   two copies to the same id. */
const DEMO_REVIEWER = Object.freeze({ id: 'demo-reviewer', role: 'clinician', name: 'Demonstration reviewer' });

const live = $('hd-live');
/* One status line, one body, shared with the case page (./status.mjs); this page does not
   pin it, and its markup says so by not asking for the pin. */
const say = statusLine(live);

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
  if (!box) return;
  // A status message dropped into the queue has to arrive as a list item, and the live
  // region has to sit inside it: an <li role="status"> stops being a list item, which is
  // its own violation.
  box.innerHTML = /^(UL|OL)$/.test(box.tagName)
    ? `<li class="sub"><span role="status">${esc(message)}</span></li>`
    : `<p class="sub" role="status">${esc(message)}</p>`;
}

/* What a demonstration deployment says about the case it shows. It is one sentence, it is built
   by the pipeline on every load, and the review of it is kept nowhere: a page that showed a case
   without saying that would be showing a doctor a patient who does not exist and a decision that
   was never recorded. */
function demoCopy(where) {
  const ar = lang === 'ar';
  if (where === 'queue') return ar
    ? 'ده عرض توضيحي، ومش تابع لحد: مفيش مريض وراه ولا حساب اتبعتت له. الحالة دي بتتبني من جديد من جملة خيالية واحدة كل مرة الصفحة تفتح، ومفيش حاجة بتتخزن. اختار الحالة واقراها، ولو طلبت تصحيحات هتظهر على الصفحة دي وبس.'
    : 'This is a demonstration, and it belongs to nobody: there is no patient behind it and no account it was sent to. The case is built fresh by the pipeline from one fictional sentence every time the page loads, and nothing is stored. Open it and read it; a correction you ask for is shown on this page and kept nowhere.';
  if (where === 'case') return ar
    ? 'دي حالة العرض التوضيحي، بتبنيها المنظومة من جملة خيالية واحدة. مفيش حاجة بتتخزن: التصحيحات اللي بتطلبها بتظهر على الصفحة دي وبس.'
    : 'This is the demonstration case, built by the pipeline from one fictional sentence. Nothing is stored: a correction you ask for is shown on this page and kept nowhere.';
  return ar
    ? 'مراجعتك بتظهر على الصفحة دي وبس. العرض التوضيحي مش بيخزن حاجة، فلو عملت تحديث للصفحة الحالة بترجع مستنية تاني.'
    : 'Your review is shown on this page only. The demonstration stores nothing, so reloading the page puts the case back to waiting.';
}

function demoNotice(text) {
  const box = $('hd-demo-notice');
  if (!box) return;
  box.textContent = text || '';
  box.hidden = !text;
}

/* What a demonstration deployment offers instead of a sign-in. It has no clinic store, so it has
   no account and nothing to sign in to; the door that led here says sign-in, and this says why
   there is none rather than opening a queue under a sign-in label. The purpose paragraph above
   already says what the deployment is and links the case page, so it stays as it is; the form and
   the sentence about who reviews here go, and the queue this deployment does have arrives as a
   link that names it. */
function showNoAccountHere() {
  $('hd-signin-form').hidden = true;
  $('hd-owner-note').hidden = true;
  $('hd-demo-door').hidden = false;
  panel('hd-signin-view');
  signedIn(null);
}

function clearClinicalView() {
  state.clinician=null;state.cases=[];state.selected=null;state.corrections=[];state.mode=null;state.demo=false;
  demoNotice('');
  for(const id of ['hd-banner','hd-case','hd-rx-panel','hd-meta','hd-queue','hd-counts']) $(id)?.replaceChildren();
  if($('hd-review-note')) $('hd-review-note').value='';
}
/* The demonstration case is built in the language of the page that asks for it, so the Arabic
   page shows an Arabic case rather than an English one under Arabic chrome. */
function withLang(path) {
  return path + (path.includes('?') ? '&' : '?') + 'lang=' + (lang === 'ar' ? 'ar' : 'en');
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

function signedIn(name, known = Boolean(name)) {
  $('hd-who').textContent = name
    ? (lang === 'ar' ? `مسجّل باسم ${name}` : `Signed in as ${name}`)
    : known ? (lang === 'ar' ? 'مسجّل' : 'Signed in') : '';
  $('hd-signout').hidden = !name && !known;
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
        ? ' المحاولات من الاتصال ده محدودة: 8 محاولات، وبعدها الدخول بيتوقف عشر دقايق.'
        : ' Attempts from this connection are limited: eight, then sign-in pauses for ten minutes.';
    }
    return signInError(message);
  }
  $('hd-password').value = '';
  clearSignInError();
  say('');
  await loadQueue((result.data && result.data.name) || null);
});

$('hd-setup-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const body = { name: $('hd-setup-name').value.trim(), email: $('hd-setup-email').value.trim(), password: $('hd-setup-password').value };
  // The floor is written on the form by the page, not here: a number in this script and a label in
  // the markup are two numbers, and they have disagreed before.
  const floor = Number($('hd-setup-form').dataset.passMin) || 12;
  if (body.password.length < floor) return say(lang === 'ar' ? `الباسورد ${floor} حروف على الأقل.` : `Use at least ${floor} characters for the password.`, true);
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
  const resetFloor = Number($('hd-reset-form').dataset.passMin) || 12;
  if (password.length < resetFloor) return bad(lang === 'ar' ? `الباسورد ${resetFloor} حروف على الأقل.` : `Use at least ${resetFloor} characters for the new password.`);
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
  clearClinicalView();
  try { if(!(await api('/api/homz/clinic/logout', { method: 'POST' })).ok) throw Error('logout'); } catch {
    say(lang === 'ar' ? 'الجلسة لم تُغلق على الخادم. أعد المحاولة.' : 'Could not close the server session. Try again.', true);
    return;
  }
  signedIn(null);
  panel('hd-signin-view');
  say('');
});

/* ----------------------------------------------------------------- queue */
async function loadQueue(name = null) {
  const result = await api(withLang('/api/homz/clinic/cases'));
  const refusal = queueRefusal(result);
  if (refusal === 'signed-out') { clearClinicalView(); panel('hd-signin-view'); signedIn(null); return; }
  if (refusal === 'closed') { showReleaseClosed(name); return; }
  if (refusal === 'not-reviewer') { showNotReviewer(name); return; }
  if (refusal === 'error') { say((result.data && result.data.message) || 'Could not read the queue.', true); return; }
  state.clinician = result.data.clinician;
  state.cases = result.data.cases;
  state.demo = Boolean(result.data.demo);
  // A demonstration has no account behind it, so it does not claim one is signed in.
  signedIn(state.demo ? null : result.data.clinician.name);
  demoNotice(state.demo ? demoCopy('queue') : '');
  drawQueue(result.data.counts);
  panel('hd-queue-view');
  // The decisions a clinician answers about the tool's own behaviour sit above the cases: they are
  // questions waiting for one person's judgement, and a queue of cases is not where they belong.
  loadDecisions();
}

/* ------------------------------------------------------------- decisions */
/* The questions waiting for a clinical answer, rendered where they are answered. Each one is a
   sentence and two or three buttons: a doctor should not have to read a document to settle one. */
async function loadDecisions() {
  const box = $('hd-decisions');
  if (!box) return;
  const result = await api(withLang('/api/homz/clinic/decisions'));
  if (!result.ok || !Array.isArray(result.data.decisions) || !result.data.decisions.length) {
    box.hidden = true;
    box.replaceChildren();
    return;
  }
  const ar = lang === 'ar';
  const items = result.data.decisions.map((row) => {
    const question = ar ? row.question_ar : row.question_en;
    const decided = row.decided;
    const options = row.options.map((option) => `<button class="btn ghost small" type="button" data-decide="${esc(row.id)}" data-value="${esc(option.value)}"${decided ? ' disabled' : ''}>${esc(ar ? option.label_ar : option.label_en)}</button>`).join(' ');
    const answer = decided
      ? `<p class="sub" data-decided="${esc(decided.value)}"><b>${esc(t('decisionsAnswered'))}:</b> ${esc(decided.value)} · ${esc(decided.by ? decided.by.name : '')} · ${esc(when(decided.at))}</p>`
      : `<div class="actions">${options}</div>
         <div class="field" style="margin-top:8px"><label for="hd-dec-note-${esc(row.id)}">${esc(t('decisionsNote'))}</label>
         <input id="hd-dec-note-${esc(row.id)}" type="text" maxlength="300" autocomplete="off"></div>`;
    return `<section class="hd-card hd-decision" data-decision="${esc(row.id)}">
      <div class="hd-card-head"><h3>${esc(row.ref || '')}</h3></div>
      <p>${esc(question)}</p>
      ${answer}
    </section>`;
  }).join('');
  box.innerHTML = `<h2 class="hd-sub">${esc(t('decisionsTitle'))}</h2>
    <p class="sub">${esc(t('decisionsLead'))}</p>${items}`;
  box.hidden = false;
  box.querySelectorAll('[data-decide]').forEach((button) => {
    button.addEventListener('click', async () => {
      const id = button.getAttribute('data-decide');
      const value = button.getAttribute('data-value');
      const note = ($('hd-dec-note-' + id) && $('hd-dec-note-' + id).value) || '';
      button.disabled = true;
      const saved = await api(withLang('/api/homz/clinic/decisions'), {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, value, note }),
      });
      if (!saved.ok) { button.disabled = false; return say((saved.data && saved.data.message) || 'Could not record that.', true); }
      say(t('decisionsSaved'));
      loadDecisions();
    });
  });
}

/* Signed in, and not this page's person. The clinic page is the reviewing doctor's, so a member who
   signs in here is told that once and sent to their own page, rather than to the sign-in form they
   have already passed. The link is the point of the sentence, so it is a link, not a status line. */
function showNotReviewer(name) {
  // The sentence goes where the page's own purpose paragraph is, and the queue stays empty: an
  // empty list under a heading that promises cases is the same wrong answer in a quieter voice.
  // The counts row is removed rather than emptied: zeroes say "no cases waiting" about a queue this
  // person was never allowed to read. The sentence takes the list's place, so nothing above it
  // promises a queue.
  $('hd-counts').replaceChildren();
  $('hd-counts').hidden = true;
  $('hd-demo-notice').hidden = true;
  const href = (lang === 'ar' ? '/ar' : '') + '/homzdoctor/app/';
  const line = `<span role="status">${esc(t('notReviewer'))}</span> <a class="textlink" href="${href}">${esc(t('notReviewerLink'))}</a>`;
  $('hd-queue').innerHTML = `<li class="sub">${line}</li>`;
  panel('hd-queue-view');
  signedIn(name);
}

/* A clinic deployment whose release layer is shut answers the queue with a refusal. The person
   who just signed in is owed the reason and a way on: the counts would all read zero, which says
   "no cases waiting" about a queue that cannot be read at all, so none are drawn. */
function showReleaseClosed(name) {
  // The refusal runs before the session check in the queue handler, so a visitor who never signed
  // in reaches it too. For them the line replaces the purpose paragraph above the form: the first
  // thing read is why the surface is closed, and the card stays because signing in still works.
  if (!name) {
    const purpose = $('hd-clinic-purpose');
    if (purpose) purpose.textContent = closedCopy(lang);
    panel('hd-signin-view');
    return;
  }
  // A reviewer this page signed in gets the line where the queue would be, and no counts: zeroes
  // would say "no cases waiting" about a queue that cannot be read at all.
  $('hd-counts').replaceChildren();
  $('hd-demo-notice').hidden = true;
  loading('hd-queue', closedCopy(lang));
  panel('hd-queue-view');
  signedIn(name);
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
        <small>${c.age ? esc(t('age.' + c.age)) : ''} · ${c.duration ? esc(t('dur.' + c.duration)) : ''}${severityValue(c.severity) === null ? '' : ' · ' + esc(t('lSeverity')) + ' <span dir="ltr">' + esc(severityValue(c.severity)) + '/10</span>'}</small></span>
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
  const result = await api(withLang(`/api/homz/clinic/case?id=${encodeURIComponent(id)}`));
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
  $('hd-banner').innerHTML = triageBanner(record) + statusBanner(record, { clinician: true })
    + (state.demo ? `<p class="hd-alert" role="note">${esc(demoCopy(record.review ? 'saved' : 'case'))}</p>` : '');
  $('hd-case').innerHTML = renderCase(record, { imageUrl, clinician: true, screened: screenedFromTriage(record.triage) });
  $('hd-rx-panel').replaceChildren();
  showSourceButton(record.id);
  $('hd-meta').textContent = `${t('caseRef')} ${record.id.slice(0, 8)} · ${when(record.created_at)}`;
  $('hd-review-note').value = '';
  drawCorrections();
  $('hd-review-actions').hidden = true;
  $('hd-review-note-wrap').hidden = true;
  $('hd-correction-wrap').hidden = true;
  /* Approval is closed, and the page says why next to the button rather than hiding it: a disabled
     control with no explanation is what made a clinician think the system was broken on 25
     December. There are two reasons now, and they are different facts. An account the owner has
     not verified cannot release a case whatever the pilot policy is, and telling that doctor
     "approval is not open on this pilot" would send them to ask about the wrong thing. */
  $('hd-approve').disabled = true;
  if ($('hd-approve-why')) {
    const unverified = state.clinician && state.clinician.verified === false;
    $('hd-approve-why').textContent = unverified
      ? (lang === 'ar'
        ? 'حسابك لسه مش موثّق: صاحب الموقع بيراجع الترخيص قبل ما أي حساب يقدر يعتمد حالة. تقدر تقرا الحالة وتطلب تصحيح.'
        : 'Your account has not been verified yet: the owner checks the licence before an account can release a case. You can read the case and ask for corrections meanwhile.')
      : $('hd-approve-why').textContent;
  }
  $('hd-request').disabled = true;
  $('hd-rx-note-line').hidden = true;
  // The demonstration case is there to be acted on, so its review form is open. Approval stays
  // hidden on both deployments: the pilot records corrections only, and a button that always
  // comes back refused is worse than no button.
  // A case nobody has reviewed can be reviewed here, on the demonstration and on a clinic
  // deployment alike: this page is where a clinician says what needs correcting, and gating the
  // form on the demonstration left a real deployment with a case to read and no way to answer it.
  if (!record.review) {
    $('hd-review-actions').hidden = false;
    $('hd-request').disabled = false;
  }
}

// Review is a transcription check for fictional inputs, not a prescription
// decision. Values and full original JSON remain only in this assigned view.
function showSourceButton(id) {
  const box=$('hd-rx-panel');
  const ar=lang==='ar';
  const button=document.createElement('button');
  button.type='button';button.className='btn small';
  button.textContent=ar?'قارن بالقيم في الملف الأصلي':'Compare to the original source';
  box.append(button);
  button.addEventListener('click',async()=>{
    button.disabled=true;
    const url='/api/homz/clinic/source-review?id='+encodeURIComponent(id);
    const r=await api(url);
    if(state.selected?.id!==id||!box.contains(button))return;
    if(!r.ok){button.disabled=false;return say(r.data.message||'Source comparison unavailable.',true);}
    const {rows,digest,original_json}=r.data;
    const keys=['code','operator','value','unit'];
    const labels=ar?['الرمز','علامة المقارنة','القيمة','الوحدة']:['Code','Comparator','Value','Unit'];
    const field=(x)=>esc(x===''?'—':x);
    box.innerHTML=`<section class="hd-card"><h2>${ar?'مراجعة قراءة بيانات خيالية فقط':'Fictional source comparison only'}</h2>
      <p>${ar?'قارن كل خانة بالمصدر. التأكيد ليس تشخيصًا أو وصفة.':'Check each field against the source. This does not diagnose or prescribe.'}</p>
      <details><summary>${ar?'عرض ملف FHIR الأصلي':'Show original FHIR file'}</summary><pre dir="ltr" style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(original_json)}</pre></details>
      ${rows.map(row=>`<fieldset><legend>${ar?'السجل':'Observation'} ${row.index}</legend>
        ${keys.map((k,i)=>`<label style="display:block"><input type="checkbox" data-i="${row.index}" data-field="${k}">
          ${labels[i]} · ${ar?'الأصل':'Source'}: <bdi dir="ltr">${field(row.source[k])}</bdi> · ${ar?'المستخرج':'Extracted'}: <bdi dir="ltr">${field(row.extracted[k])}</bdi></label>`).join('')}</fieldset>`).join('')}
      <button type="button" class="btn small" id="hd-source-confirm" disabled>${ar?'حفظ مراجعة المصدر':'Save source comparison'}</button></section>`;
    const inputs=[...box.querySelectorAll('[data-field]')];
    const save=box.querySelector('#hd-source-confirm');
    const matches=rows.every(row=>keys.every(k=>Object.is(row.source[k],row.extracted[k])));
    if(!matches){
      inputs.forEach(i=>i.disabled=true);
      say(ar?'في فرق بين القيمة المستخرجة والأصل. المراجعة لن تُعتمد.':'Source and extraction disagree. Confirmation is blocked.',true);
    }
    for(const input of inputs) input.addEventListener('change',()=>{save.disabled=!matches||!inputs.every(i=>i.checked);});
    save.addEventListener('click',async()=>{
      save.disabled=true;
      const confirmed=rows.map(row=>Object.fromEntries([['index',row.index],...keys.map(k=>[k,inputs.some(i=>Number(i.dataset.i)===row.index&&i.dataset.field===k&&i.checked)])]));
      const saved=await api(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({digest,confirmed})});
      if(state.selected?.id!==id||!box.contains(save))return;
      if(!saved.ok){save.disabled=!matches||!inputs.every(i=>i.checked);return say(saved.data.message||'Not saved.',true);}
      inputs.forEach(i=>i.disabled=true);
      say(ar?'مراجعة المصدر اتسجلت. مفيش قرار طبي صادر.':'Source comparison saved. No clinical decision was issued.');
    });
  });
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

/* The clinical check button is drawn by the shared case card. The person's page wires it; this
   page did not, so on 25 December it was a control that did nothing and said nothing, and the
   clinician read that as a broken system. The check runs when the case is written, on the
   person's page, and it cannot be started from here - so the button says that instead of
   pretending. */
document.addEventListener('click', (event) => {
  const button = event.target && event.target.closest ? event.target.closest('[data-act="assess"]') : null;
  if (!button) return;
  say(lang === 'ar'
    ? 'الفحص السريري بيشتغل وقت ما الحالة بتتكتب، مش من الصفحة دي. لو الموديل رد، قراءته موجودة في الحالة فوق؛ وعلى النسخة دي الحصة اليومية بتتشارك وبتخلص، فممكن الحالة توصلك بالفحص الثابت بس.'
    : 'The clinical check runs when the case is written, not from this page. If the model answered, its reading is in the case above; on this deployment the daily allowance is shared and often spent, so a case can reach you with the warning-pattern screen alone.', false);
});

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
  // A demonstration never sends the note anywhere. The page builds the review it shows, because
  // "shown on this page only" has to be true: a note about a person's health leaving the browser
  // for a server that keeps it is still a note leaving the browser, and the page promised it would
  // not. The server refuses a demonstration review outright, so this is not the only guard.
  if (state.demo) {
    const at = new Date().toISOString();
    state.selected = {
      ...state.selected,
      status: mode,
      updated_at: at,
      review: { decision: mode, note, corrections: state.corrections.slice(), reviewer: { ...DEMO_REVIEWER }, at },
    };
    state.corrections = [];
    drawDetail();
    say(demoCopy('saved'));
    return;
  }
  const button = $('hd-submit-review');
  button.disabled = true;
  say(lang === 'ar' ? 'بيسجّل القرار…' : 'Recording the decision…');
  const result = await api('/api/homz/clinic/review', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id: state.selected.id, decision: mode, note, corrections: state.corrections, lang: lang === 'ar' ? 'ar' : 'en' }),
  });
  button.disabled = false;
  if (!result.ok) return say(result.data.message || 'That review was not saved.', true);
  state.selected = result.data.case;
  // A demonstration answers with the reviewed case and stores nothing, so there is nothing to
  // re-read: the page keeps what the server sent back and says where it went.
  if (result.data.demo) {
    drawDetail();
    say(demoCopy('saved'));
    return;
  }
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
  /* The demonstration queue is opened by a link that says it is a demonstration, not by arriving:
     the clinician door on the landing page says sign-in, so the page it opens is the sign-in
     surface. ?demo=1 is that link, and it is the only way into the demonstration queue. */
  const wantsDemo = new URL(window.location.href).searchParams.get('demo') === '1';
  loading('hd-queue', lang === 'ar' ? 'بنجيب الطابور…' : 'Loading the queue…');
  const setup = await api('/api/homz/clinic/setup');
  // A demonstration deployment has no accounts to set up and no sign-in to offer. Anything else
  // the setup route refuses is still an error worth showing.
  if (!setup.ok && setup.data && setup.data.error === 'demo_read_only') {
    if (wantsDemo) { await loadQueue(); return; }
    showNoAccountHere();
    return;
  }
  if (!setup.ok) {
    loading('hd-queue', (setup.data && setup.data.message) || (lang === 'ar' ? 'السيرفر ما ردش. جرّب تحديث الصفحة.' : 'The server did not answer. Reload the page.'));
    panel('hd-queue-view');
    return;
  }
  if (setup.data.needs_setup) { panel('hd-setup-view'); signedIn(null); return; }
  await loadQueue();
}
boot();
