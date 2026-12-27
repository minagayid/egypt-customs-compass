// The HomzDoctor case page: one form in, one prepared case out, then the
// clinician's review comes back to the same page.
import { emergencyActions, labFieldsForEdit, renderCase, screenedFromTriage, statusBanner, triageBanner, t, esc, when, lang } from './render.js';
import { HEADINGS, labelsHtml } from './topic-cards.mjs';
// The warning list and its matcher, shipped to the browser so screening a sentence
// costs no request. The same file runs on the server; a test fails if the two copies
// differ.
import { caveat, screen, triageLine } from './redflags.mjs';
import { namesSymptom } from './symptoms.mjs';
// The sentence reader, shipped to the browser for the same reason the warning list
// is: the page says the age, the duration and the severity are read out of the
// sentence, so they are read as the person types, with no request. It is the same
// file the server runs; a test fails if the two copies differ.
import { readStory } from './story-parse.mjs';
import { readCaseResponse, readAssessmentResponse } from './response.mjs';
import { failureLine, failureLineFor, serverMessage } from './failure.mjs';
import {
  CASES_KEY, CURRENT_KEY, DRAFT_KEY, MAX_CASES, addCase, bootPlan, casesPanelState, clearLocalState, deleteDecision,
  draftOffer, findCase, makeEntry, removeCase, rowFor, updateStatus,
} from './cases-list.mjs';
import { createDraftSaver, medsText, staleCaseAction, staleCaseMessage } from './form-draft.mjs';
import { statusLine } from './status.mjs';
import { noticeFor } from './notice-lang.mjs';
import { mountLabImport } from './lab-import.mjs';
import { askLocation, locationMessage, nearbyPanelHtml, nearbyView, placeQuery } from './nearby-ui.mjs';
import {
  ASSESS_TIMEOUT_MS, CASE_TIMEOUT_MS, CREATE_TIMEOUT_MS, MEDICINES_TIMEOUT_MS, NEARBY_TIMEOUT_MS,
  WaitTimeout, createTimedOutMessage, medicinesIncompleteMessage, withTimeout,
} from './waits.mjs';

const ar = lang === 'ar';

// The case this page is showing. The list of cases lives under CASES_KEY, so
// starting a new case no longer forgets the last one.
const KEY = CURRENT_KEY;
const $ = (id) => document.getElementById(id);
// casesOpen is memory only: the list is closed on every load, which is what a
// shared device needs.
const state = { id: null, token: null, record: null, photos: [], timer: null, polls: 0, editing: false, screen: null, aiConfigured: null, assessTried: new Set(), assessing: false, casesOpen: false };

const live = $('hd-live');
/* One status line, one body, shared with the clinic page (./status.mjs). Whether the
   line pins to the bottom of the screen while a wait runs is this page's own decision
   and lives in its markup, not in a second copy of the function. */
const say = statusLine(live);

/* ----------------------------------------------------------- case list */
function loadCases() {
  try { return JSON.parse(localStorage.getItem(CASES_KEY) || '[]'); } catch { return []; }
}
function saveCases(list) {
  try { localStorage.setItem(CASES_KEY, JSON.stringify(list)); } catch {}
  drawCases();
}
function remember(record, token) {
  saveCases(addCase(loadCases(), makeEntry({
    id: record.id,
    token,
    headline: (record.intake && (record.intake.story || record.intake.main)) || '',
    status: record.status || 'waiting',
    created_at: record.created_at,
  })));
}
function forget(id) {
  saveCases(removeCase(loadCases(), id));
}

// Drawn from the list, so a case can be reopened or deleted after a reload, a
// new case, or a second visit.
/* False until the deployment says it keeps cases. A device that used an earlier build
   can hold cases this one will never add to, and the count line has to say whose they
   are rather than sit next to "this demonstration keeps no cases" as if nothing happened. */
let deploymentKeepsCases = false;

function drawCases() {
  const wrap = $('hd-cases-wrap');
  const list = $('hd-cases');
  if (!wrap || !list) return;
  const entries = loadCases();
  const hasDraft = hasSavedDraft();
  const panel = casesPanelState({ count: entries.length, open: state.casesOpen, hasDraft, lang, earlierBuild: !deploymentKeepsCases });
  wrap.hidden = !panel.visible;
  if ($('hd-cases-title')) $('hd-cases-title').textContent = t('cases.title');
  // The first paint says how many, never which: on a shared tablet the next person
  // must not read the last person's words before pressing anything.
  if ($('hd-cases-summary')) $('hd-cases-summary').textContent = panel.summary;
  if ($('hd-cases-body')) $('hd-cases-body').hidden = !panel.listVisible;
  if ($('hd-cases-toggle')) {
    const toggle = $('hd-cases-toggle');
    toggle.textContent = panel.listVisible ? t('cases.hide') : t('cases.show');
    toggle.setAttribute('aria-expanded', String(panel.listVisible));
    toggle.hidden = !panel.visible;
  }
  // One numeral system on the page, Latin digits, so the limit reads the same in
  // both languages.
  const maxShown = String(MAX_CASES);
  if ($('hd-cases-note')) $('hd-cases-note').textContent = t('cases.note', { max: maxShown });
  if ($('hd-cases-clear')) {
    const clear = $('hd-cases-clear');
    clear.textContent = t('cases.clear');
    clear.dataset.armed = '';
    clear.disabled = false;
  }
  if ($('hd-cases-clear-note')) $('hd-cases-clear-note').textContent = '';
  // The saved draft is visible even while the list is closed, and it is never
  // applied to the form unless someone presses the control.
  const offer = draftOffer({ hasDraft, lang });
  if ($('hd-draft-line')) {
    $('hd-draft-line').hidden = !offer.show;
    $('hd-draft-line').textContent = offer.line;
  }
  if ($('hd-draft-open')) {
    $('hd-draft-open').hidden = !offer.show;
    $('hd-draft-open').textContent = offer.action;
  }
  list.textContent = '';
  if (!panel.listVisible) return;
  for (const entry of entries) {
    const row = rowFor(entry, { lang, currentId: state.id });
    const li = document.createElement('li');
    li.className = 'hd-case-row' + (row.isCurrent ? ' is-current' : '');
    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'btn ghost small';
    open.textContent = t('cases.open');
    open.addEventListener('click', () => openCase(entry.id));
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'btn ghost small';
    del.textContent = t('cases.delete');
    del.dataset.id = entry.id;
    del.addEventListener('click', () => armDelete(del, entry.id));
    const text = document.createElement('div');
    text.className = 'hd-case-text';
    const head = document.createElement('b');
    head.textContent = row.headline;
    const meta = document.createElement('span');
    meta.className = 'sub';
    meta.textContent = `${row.when} · ${row.statusLabel}`;
    text.append(head, meta);
    li.append(text, open, del);
    list.append(li);
  }
}

// Whether this device holds a usable draft. Read from storage each time, because the
// draft is written on every keystroke.
function hasSavedDraft() {
  try {
    const draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
    return Boolean(draft && draft.intake && (draft.intake.story || draft.intake.age));
  } catch {
    return false;
  }
}

// The only path from a saved draft into the form. It fills what it can, keeps the
// draft in storage, and says what happened; if the draft cannot be read the person is
// told rather than left with an empty box and no explanation.
if ($('hd-draft-open')) {
  $('hd-draft-open').addEventListener('click', () => {
    showForm(false);
    const restored = restoreDraft();
    drawCases();
    say(restored ? t('cases.draftOpened') : t('cases.draftUnreadable'), !restored);
  });
}

async function openCase(id) {
  const entry = findCase(loadCases(), id);
  if (!entry) return;
  state.id = entry.id;
  state.token = entry.token;
  state.record = null;
  try { localStorage.setItem(KEY, JSON.stringify({ id: entry.id, token: entry.token })); } catch {}
  await refresh(false);
  drawCases();
}

// Two taps, in the row itself: a dialog that some embedded browsers swallow is
// worse than a label that asks again.
function armDelete(button, id) {
  if (button.dataset.armed === '1') {
    button.dataset.armed = '';
    button.disabled = true;
    button.textContent = t('cases.deleting');
    deleteCase(id)
      .then((outcome) => {
        if (outcome === 'removed' || outcome === 'already_gone' || outcome === 'device_only') {
          forget(id);
          if (state.id === id) {
            state.id = state.token = state.record = null;
            try { localStorage.removeItem(KEY); } catch {}
            showForm(false);
          }
          say(outcome === 'removed' ? t('cases.deleted') : outcome === 'device_only' ? t('cases.cleared') : t('cases.gone'));
        } else {
          say(t('cases.kept'), true);
        }
      })
      .catch(() => say(t('cases.kept'), true))
      .finally(() => { button.disabled = false; button.textContent = t('cases.delete'); });
    return;
  }
  button.dataset.armed = '1';
  button.textContent = t('cases.deleteArmed');
  setTimeout(() => {
    if (button.dataset.armed === '1') {
      button.dataset.armed = '';
      button.textContent = t('cases.delete');
    }
  }, 5000);
}

// The server's answer decides, not the click.
//
// One answer is not a failure: a demonstration refuses every write at the storage choke
// point, so a case saved by an earlier build cannot be deleted there at all. The person
// pressed Delete on their own case, so it leaves this device, and the line says plainly
// that nothing was deleted on the server. Without this the button was a dead end: the
// row stayed, the case stayed, and the only way out was a control further down the panel.
async function deleteCase(id) {
  const entry = findCase(loadCases(), id) || (state.id === id ? { id, token: state.token } : null);
  if (!entry) return 'kept';
  try {
    const response = await fetch(`/api/homz/case?id=${encodeURIComponent(entry.id)}&token=${encodeURIComponent(entry.token)}`, { method: 'DELETE' });
    if (response.status === 403) {
      let code = '';
      try { code = (await response.clone().json()).error || ''; } catch { code = ''; }
      if (code === 'demo_read_only') return 'device_only';
    }
    return deleteDecision(response);
  } catch {
    return 'kept';
  }
}

/* ---------------------------------------------------------------- chips */
for (const group of document.querySelectorAll('[data-chips]')) {
  group.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-v]');
    if (!button) return;
    const single = group.dataset.chips === 'single';
    if (single) {
      for (const other of group.querySelectorAll('button[data-v]')) other.setAttribute('aria-pressed', String(other === button));
    } else {
      button.setAttribute('aria-pressed', button.getAttribute('aria-pressed') === 'true' ? 'false' : 'true');
    }
  });
}
const pressed = (group) => {
  if (!group) return '';
  const on = group.querySelector('button[aria-pressed="true"]');
  return on ? on.dataset.v : '';
};
const pressedAll = (group) => group ? [...group.querySelectorAll('button[aria-pressed="true"]')].map((b) => b.dataset.v) : [];

// A long description is never cut silently: the field counts what it holds and
// says when the case will keep only the first 4,000 characters.
const STORY_MAX = 4000;
if ($('hd-story')) {
  const note = $('hd-story-note');
  const updateStoryNote = () => {
    if (!note) return;
    const n = $('hd-story').value.length;
    if (n > STORY_MAX) {
      note.hidden = false;
      note.textContent = t('storyTruncated');
    } else if (n > STORY_MAX * 0.8) {
      note.hidden = false;
      note.textContent = t('storyCount', { n, max: STORY_MAX });
    } else {
      note.hidden = true;
      note.textContent = '';
    }
  };
  $('hd-story').addEventListener('input', updateStoryNote);
  updateStoryNote();
}

// Every field keeps the draft, so the language switch and a reload both land on
// the same words. The save happens on the keystroke, not only on a timer: a
// debounce that has not fired is text that does not exist yet, and a reload two
// seconds after typing is exactly what a person does.
const draftSaver = createDraftSaver({ save: saveDraft });
for (const id of ['hd-story', 'hd-worse', 'hd-better', 'hd-meds', 'hd-allergy', 'hd-history', 'hd-appt']) {
  if ($(id)) $(id).addEventListener('input', () => draftSaver.touch());
}
for (const id of ['hd-dur', 'hd-sev']) {
  if ($(id)) $(id).addEventListener('change', () => draftSaver.touch());
}
// The last keystrokes before the page goes away: a reload, a tab closed, a phone
// switching apps. Nothing pending may be left to a timer that will not run.
for (const event of ['pagehide', 'beforeunload']) window.addEventListener(event, () => draftSaver.flush());
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') draftSaver.flush(); });
document.addEventListener('click', (event) => {
  const link = event.target.closest('a.chip-link[hreflang]');
  if (link) saveDraft();
});

// An example, so the form is not the first thing a person has to invent words for.
if ($('hd-example')) {
  $('hd-example').addEventListener('click', () => {
    const sample = ar
      ? { story: 'وجع في الركبة اليمين وقت طلوع السلالم، بقاله أسبوعين، عندي 45 سنة، شدته 4 من 10', age: '18-64', dur: 'd3', sev: '4' }
      : { story: 'Pain in my right knee when I climb stairs, for two weeks now, I am 45, about 4 out of 10', age: '18-64', dur: 'd3', sev: '4' };
    if (STORY) STORY.value = sample.story;
    chipSet($('hd-age'), sample.age);
    if ($('hd-dur')) $('hd-dur').value = sample.dur;
    /* The example is a filled form, not a suggestion. Setting the slider's position
       without marking where the number came from left payload() sending severity null,
       so Prepare answered "I need how bad it is from 0 to 10" while the slider under it
       read 4. The same mark the sentence reader uses says this number is an answer. */
    if ($('hd-sev')) {
      $('hd-sev').value = sample.sev;
      $('hd-sev').dataset.auto = '1';
      if ($('hd-sev-val')) $('hd-sev-val').textContent = sample.sev;
    }
    if (!document.querySelector('#hd-labs .hd-lab-row')) addLabRow('CRP', '12', 'mg/L');
    screenStory();
    saveDraft();
    say(t('exampleNote'));
  });
}

// The severity slider shows its own number as it moves.
if ($('hd-sev')) {
  $('hd-sev').addEventListener('input', (event) => {
    $('hd-sev').dataset.touched = '1';
    if ($('hd-sev-val')) $('hd-sev-val').textContent = event.target.value;
  });
}

/* ----------------------------------------------------------------- labs */

// "abc" in a value box is not a value. The server refuses it, but a round trip to
// find out is the wrong way round: the row is marked as the person types, and the
// form will not send while a row is marked.
function labNumber(text) {
  const raw = String(text == null ? '' : text)
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/٫/g, '.')
    .replace(/\s+/g, '');
  if (!raw) return { ok: true, value: null };
  if (!/^[+-]?\d*\.?\d+$/.test(raw)) return { ok: false, value: null };
  return { ok: true, value: Number(raw) };
}

function markLabRow(row) {
  const field = row.querySelector('[data-f="value"]');
  if (!field) return true;
  const result = labNumber(field.value);
  const bad = !result.ok;
  field.setAttribute('aria-invalid', bad ? 'true' : 'false');
  if (bad) field.title = t('labValueBad');
  return !bad;
}

const LAB_HINTS = ['Hemoglobin', 'WBC', 'Platelets', 'CRP', 'Glucose', 'HbA1c', 'Creatinine', 'TSH', 'Ferritin', 'Sodium', 'Potassium', 'ALT'];
/* The case route takes twelve lab rows; the form used to stop at six, so half of
   what a report can carry had nowhere to go. */
const LAB_MAX = 12;
function addLabRow(name = '', value = '', unit = '', refLow = '', refHigh = '', marker = '', refUnit = '') {
  const wrap = $('hd-labs');
  /* A button that does nothing is the same failure as a line dropped without a word. At the limit
     the page says it is at the limit, in the same place it reports everything else about the form. */
  if (wrap.children.length >= LAB_MAX) {
    if (labImport && labImport.say) labImport.say(t('labFormFull', { max: LAB_MAX }), true);
    return;
  }
  const row = document.createElement('div');
  row.className = 'hd-lab-row';
  row.innerHTML = `<input type="text" list="hd-lab-names" placeholder="${esc(t('labName'))}" aria-label="${esc(t('labName'))}" value="${esc(name)}" data-f="name">
    <input type="text" inputmode="decimal" placeholder="${esc(t('labValue'))}" aria-label="${esc(t('labValue'))}" value="${esc(value)}" data-f="value">
    <input type="text" placeholder="${esc(t('unit'))}" aria-label="${esc(t('unit'))}" value="${esc(unit)}" data-f="unit">
    <button type="button" class="icon-btn" aria-label="remove">×</button>
    <button type="button" class="hd-lab-ref-toggle" aria-expanded="false">${esc(t('labRefToggle'))}</button>
    <div class="hd-lab-ref" hidden title="${esc(t('labRefHint'))}">
      <input type="text" inputmode="decimal" placeholder="${esc(t('labRef'))}" aria-label="${esc(t('labRef'))}" value="${esc(refLow)}" data-f="ref_low">
      <input type="text" inputmode="decimal" placeholder="${esc(t('labRefHigh'))}" aria-label="${esc(t('labRefHigh'))}" value="${esc(refHigh)}" data-f="ref_high">
      <input type="text" placeholder="${esc(t('labRefUnit'))}" aria-label="${esc(t('labRefUnit'))}" value="${esc(refUnit)}" data-f="ref_unit">
      <select data-f="marker" aria-label="${esc(t('labMarker'))}">
        <option value="">${esc(t('labMarker'))}</option>
        <option value="H">H</option>
        <option value="L">L</option>
      </select>
    </div>`;
  row.querySelector('.icon-btn').addEventListener('click', () => row.remove());
  const valueField = row.querySelector('[data-f="value"]');
  if (valueField) valueField.addEventListener('input', () => markLabRow(row));
  const more = row.querySelector('.hd-lab-ref');
  const toggle = row.querySelector('.hd-lab-ref-toggle');
  const open = () => {
    more.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    toggle.hidden = true;
  };
  toggle.addEventListener('click', open);
  const markerSelect = more.querySelector('[data-f="marker"]');
  if (marker) markerSelect.value = marker;
  // A row restored from a case that carries a printed range or a marker opens
  // the range line by itself, so nothing the report said is dropped on edit.
  if (refLow || refHigh || refUnit || marker) open();
  wrap.appendChild(row);
}
$('hd-add-lab').addEventListener('click', () => addLabRow());

/* ------------------------------------------------- reading a lab report */
// A report arrives as a PDF, a text export or a paste. It is read on this device
// by /lib/homz/lab-report.mjs: no upload, and no third party sees a lab value.
// The box itself lives in ./lab-import.mjs so it can be tested without the page.
const labImport = mountLabImport({
  host: $('hd-add-lab') && $('hd-add-lab').parentNode,
  addLabRow, t, esc, max: LAB_MAX, save: saveDraft,
});
for (const row of document.querySelectorAll('#hd-labs .hd-lab-row')) {
  row.querySelector('button').addEventListener('click', () => row.remove());
}
function readLabs() {
  return [...document.querySelectorAll('#hd-labs .hd-lab-row')].map((row) => {
    const get = (f) => {
      const field = row.querySelector(`[data-f="${f}"]`);
      return field ? field.value.trim() : '';
    };
    const lab = { name: get('name'), value: get('value'), unit: get('unit') };
    // The report's own interval and its H or L, when the person typed them.
    // Absent fields are left off entirely, so a plain row looks as it did before.
    const low = get('ref_low');
    const high = get('ref_high');
    const marker = get('marker');
    const refUnit = get('ref_unit');
    if (refUnit) lab.ref_unit = refUnit;
    if (low) lab.ref_low = low;
    if (high) lab.ref_high = high;
    if (marker) lab.marker = marker;
    return lab;
  }).filter((row) => row.name && row.value);
}

/* --------------------------------------------------------------- photos */
let photoGeneration = 0;
function canAttachPhotos() {
  return deploymentKeepsCases && !state.editing;
}
function syncPhotoPicker() {
  const allowed = canAttachPhotos();
  $('hd-photo-controls').hidden = !allowed;
  $('hd-photos').disabled = !allowed;
  if (!allowed) $('hd-photos').value = '';
}
function clearPhotoSelection() {
  photoGeneration++;
  state.photos = [];
  $('hd-photos').value = '';
}

function readPhoto(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const max = 1000;
      const scale = Math.min(1, max / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(image.width * scale);
      canvas.height = Math.round(image.height * scale);
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve({ name: file.name, data: canvas.toDataURL('image/jpeg', 0.72), width: canvas.width, height: canvas.height });
    };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('unreadable')); };
    image.src = url;
  });
}

function drawPhotos() {
  const box = $('hd-photo-list');
  box.innerHTML = state.photos.map((p, i) => `<li><img src="${p.data}" alt="${esc(p.name)}" width="${p.width}" height="${p.height}">
    ${p.existing ? `<span class="sub">${esc(ar ? 'متخزنة' : 'stored')}</span>` : `<button type="button" class="icon-btn" data-remove="${i}" aria-label="remove">×</button>`}</li>`).join('');
  for (const button of box.querySelectorAll('[data-remove]')) {
    button.addEventListener('click', () => { state.photos.splice(Number(button.dataset.remove), 1); drawPhotos(); });
  }
}

$('hd-photos').addEventListener('change', async (event) => {
  if (!canAttachPhotos()) { event.target.value = ''; return; }
  const generation = ++photoGeneration;
  const files = [...event.target.files].slice(0, 2 - state.photos.length);
  event.target.value = '';
  for (const file of files) {
    if (!/^image\/(png|jpeg|jpg|webp)$/.test(file.type)) { say(lang === 'ar' ? 'الصور تكون PNG أو JPEG أو WebP.' : 'Photographs have to be PNG, JPEG or WebP.', true); continue; }
    try {
      const photo = await readPhoto(file);
      if (generation !== photoGeneration || !canAttachPhotos()) return;
      state.photos.push(photo);
    } catch {
      if (generation !== photoGeneration || !canAttachPhotos()) return;
      say(lang === 'ar' ? 'الصورة دي مش اتقرت.' : 'That photograph could not be read.', true);
    }
  }
  drawPhotos();
});

/* ------------------------------------------------------------- the sentence */
// One field is the interface, so the page has to show what it understood from
// that field before the person sends it. Two things come back from the server
// while they type: the red-flag verdict, which is a fixed pattern list and not a
// model, and the fields that were read out of the sentence. Both are shown, and
// everything read is written into the details block where it can be corrected.
const STORY = $('hd-story');

// A draft belongs to the person, not to the language they are reading it in. The
// language control is a link to the other tree, so the form is written down
// before the page leaves and read back on arrival.
function saveDraft() {
  try {
    const { intake, labs } = payload();
    // A browser draft preserves form fields, never photo bytes or filenames.
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ intake, labs, saved_at: new Date().toISOString() }));
  } catch { /* a draft is a convenience, never a requirement */ }
}
function clearDraft() {
  // The saver is stopped first: it still has a timer armed from the last
  // keystroke, and it flushes on pagehide, so removing the key alone let the
  // sent form be written back as a draft.
  draftSaver.cancel();
  try { localStorage.removeItem(DRAFT_KEY); } catch {}
}
function scrubLegacyDraftPhotos() {
  try {
    const draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
    if (!draft || !Object.hasOwn(draft, 'images')) return;
    delete draft.images;
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); }
    catch { localStorage.removeItem(DRAFT_KEY); }
  } catch { /* unreadable storage is not needed to use the demo */ }
}
function restoreDraft() {
  let draft = null;
  try { draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); } catch { draft = null; }
  if (!draft || !draft.intake) return false;
  const intake = draft.intake;
  if (!intake.story && !intake.age) return false;
  if (STORY && !STORY.value) STORY.value = intake.story || '';
  if (intake.age) chipSet($('hd-age'), intake.age);
  if (intake.sex) chipSet($('hd-sex'), intake.sex);
  if (intake.onset) chipSet($('hd-onset'), intake.onset);
  if (intake.symptoms && intake.symptoms.length) chipPick($('hd-sym'), intake.symptoms);
  if ($('hd-dur') && intake.duration) $('hd-dur').value = intake.duration;
  if ($('hd-sev') && intake.severity != null) {
    $('hd-sev').value = String(intake.severity);
    // A severity in a draft was saved because it was an answer; restoring it must not
    // put the page back in the state where it prints a number and then asks for one.
    $('hd-sev').dataset.auto = '1';
    if ($('hd-sev-val')) $('hd-sev-val').textContent = String(intake.severity);
  }
  for (const [id, key] of [['hd-worse', 'worse'], ['hd-better', 'better'], ['hd-allergy', 'allergies'], ['hd-history', 'history']]) {
    if ($(id) && intake[key]) $(id).value = intake[key];
  }
  // The payload stores the medicines box as the string that was typed; an older
  // draft or another code path may hold an array. Both are the same thing, and
  // accepting only one of them is why this field came back empty.
  const meds = medsText(intake.meds);
  if ($('hd-meds') && meds) $('hd-meds').value = meds;
  if ($('hd-appt') && intake.appointment) $('hd-appt').value = intake.appointment;
  for (const lab of draft.labs || []) addLabRow(lab.name, lab.value, lab.unit, lab.ref_low, lab.ref_high, lab.marker, lab.ref_unit);
  if (STORY && STORY.value) screenStory();
  return true;
}

let screenTimer = null;

const chipSet = (group, value) => {
  if (!group) return;
  for (const button of group.querySelectorAll('button[data-v]')) {
    button.setAttribute('aria-pressed', String(button.dataset.v === value));
    button.dataset.auto = value ? '1' : '';
  }
};
const chipPick = (group, values) => {
  if (!group) return;
  for (const button of group.querySelectorAll('button[data-v]')) {
    button.setAttribute('aria-pressed', String(values.includes(button.dataset.v)));
    button.dataset.auto = '1';
  }
};

/* The banner said how urgent the case was and never said where that level came from, so a page
   that ran only the fixed check looked like it had done more. The sentence goes after the urgency
   and after the call button, in that order and in the reader's language: a person in an emergency
   reads "call now" first and this second, and nothing here is phrased as a hedge. For an emergency
   the floor answers on its own, so no model is asked at all; for an urgent case a model may still
   read it later, and can only raise the level, never lower it. */
function floorNote(emergency) {
  if (ar) {
    return emergency
      ? 'المستوى اللي فوق جاي من فحص الكلمات الثابت، وده بيشتغل في الصفحة دي قبل أي حاجة. الفحص هو اللي بيحدد الاستعجال، والموديل ما يقدرش ينزّله، ففي وصف زي ده الموديل ما بيتسألش خالص.'
      : 'المستوى اللي فوق جاي من فحص الكلمات الثابت اللي بيشتغل في الصفحة دي. لو الموديل قرا الحالة بعدين، يقدر يرفع المستوى بس، وعمره ما ينزّله.';
  }
  return emergency
    ? 'The level above comes from the fixed warning-pattern check, which runs in this page before anything else. That check decides how urgent a case is and a model can never lower it, so for a presentation like this one no model is asked at all.'
    : 'The level above comes from the fixed warning-pattern check that runs in this page. If a model reads the case later it can only raise that level, never lower it.';
}

function renderFlag(data) {
  const box = $('hd-flag');
  if (!box) return;
  /* A sentence the list cannot read has no level at all. This used to fall through to the urgent
     banner - null is not "routine" - so a French sentence showed "This may need care today" with an
     empty line under it, which is the same false claim in a louder voice. It says what happened
     instead, and says nothing about urgency. */
  if (data && data.screened === false) {
    /* Two reasons for no level, and they need different sentences. A sentence in neither language
       is one the list cannot read; a sentence with no symptom in it is one the list read and found
       nothing clinical in. The second asks for the symptom - what hurts, since when, how bad - and
       does not tell the person their words are not clinical, because the list is closed and a miss
       has to cost one more exchange. */
    const noSymptom = data.reason === 'no_symptom';
    box.innerHTML = `<div class="hd-emergency" data-level="unscreened">
  <p class="hd-emergency-head">${esc(noSymptom
    ? (ar ? 'لسه محتاجين نعرف إيه اللي تعبان فيه' : 'Tell us what is wrong')
    : t('triageNotScreened'))}</p>
  <p class="sub">${esc(noSymptom
    ? (ar
      ? 'اكتب إيه اللي بيوجعك، ومن امتى، وشدته قد إيه - مثلا «زوري بيوجعني من يومين». مفيش حاجة اتبعتت ولا اتخزنت لسه.'
      : 'Say what hurts, since when, and how bad it is - for example "my throat has hurt for two days". Nothing has been sent or stored yet.')
    : (ar
      ? 'الكلام ده مش بالعربي ولا بالإنجليزي، فالقايمة الثابتة مش قادرة تقراه. لو قلقان، روح اطمن.'
      : 'This is not in English or Arabic, so the fixed list cannot read it. If you are worried, seek care anyway.'))}</p>
</div>`;
    return;
  }
  if (!data || data.level === 'routine') { box.innerHTML = ''; return; }
  const emergency = data.level === 'emergency';
  box.innerHTML = `<div class="hd-emergency" data-level="${emergency ? 'emergency' : 'urgent'}">
  <p class="hd-emergency-head">${esc(emergency ? t('triageEmergencyHeader') : t('triageUrgent'))}</p>
  <p>${esc(data.line || '')}</p>
  <p class="sub">${esc(data.caveat || '')}</p>
  ${emergency ? emergencyActions() : ''}
  <p class="sub" data-floor-note>${esc(floorNote(emergency))}</p>
</div>`;
  paintNearby();
}


// The warning line, computed here in the page.
//
// It used to POST the sentence to the screening endpoint on a 450 ms debounce, which
// meant the words a person was still typing left their browser before they pressed
// anything. The list is fixed, so the match runs locally: same table, same rules,
// same banner, and nothing on the wire until the button.
// The page promises the sentence is read for the age, the duration, the severity and
// the symptoms. It was read for the warning signs only, so the form then asked for
// three fields the person had already said out loud. What the reader fills is marked
// auto, and the first touch of a field by hand ends it for good.
function fillFromSentence(text) {
  const read = readStory(text);
  const ageGroup = $('hd-age');
  if (ageGroup && !ageGroup.dataset.hand && read.age && read.age.band) chipSet(ageGroup, read.age.band);
  const dur = $('hd-dur');
  if (dur && !dur.dataset.hand && read.duration && read.duration.band) dur.value = read.duration.band;
  const sev = $('hd-sev');
  if (sev && !sev.dataset.hand && read.severity && Number.isFinite(read.severity.value)) {
    sev.value = String(read.severity.value);
    sev.dataset.auto = '1';
    if ($('hd-sev-val')) $('hd-sev-val').textContent = String(read.severity.value);
  }
  const symGroup = $('hd-sym');
  if (symGroup && !symGroup.dataset.hand && read.symptoms && read.symptoms.ids && read.symptoms.ids.length) {
    chipPick(symGroup, read.symptoms.ids);
  }
  return read;
}

function screenStory() {
  const text = (STORY && STORY.value || '').trim();
  if (!text) { state.screen = null; renderFlag(null); if ($('hd-read')) $('hd-read').hidden = true; return; }
  fillFromSentence(text);
  const result = screen(text, { age: pressed($('hd-age')) });
  /* A sentence the list reads but finds nothing clinical in is not a case yet, and the page asks
     for the symptom rather than showing a clean routine banner over it. Decided here, not in the
     pattern screen: the screen's own levels stay as they are, because a sentence with no symptom
     in it still has to be screened for the language question and for its matches. */
  const noSymptom = !namesSymptom(text);
  /* A sentence the list cannot read has no level and no stamp: the screen says so rather than
     reporting "no warning pattern matched" about a check that did not happen. */
  const screened = result.screened !== false && !noSymptom;
  state.screen = {
    level: screened ? result.level : null,
    matches: screened ? result.matches : [],
    line: screened ? triageLine(result.level, lang) : '',
    caveat: caveat(lang),
    screened,
    reason: noSymptom ? 'no_symptom' : (result.reason || null),
    languages: result.languages || [],
    checked_at: screened ? result.screened_at : null,
  };
  renderFlag(state.screen);
  if ($('hd-read')) $('hd-read').hidden = true;
}

/* ------------------------------------------- the two public-domain files */
// The page had nothing behind "what this might be" and its medicine line said the lookup was
// skipped. Two files close both: MedlinePlus topics and openFDA drug labels, both public
// domain, one fetch each from /data/homzdoctor/, no key and no server.
//
// What they are allowed to say is narrow, and the copy says it: a topic is MedlinePlus's own
// prose for a title that starts with the person's words, a label is the manufacturer's own
// text for a name that starts with what they typed, and neither is a diagnosis or advice for
// them. The dosage-directions field in the label file is never read - see data-lookup.mjs.
//
// Nothing here leaves the browser: the fetch is for the file, the match runs on it locally.
const refState = { topics: 0, labels: 0 };

// The card belongs under the field it answers, not at the top of the page: anchored to the
// alert box it pushed the whole intake down and sat above the heading, which read as a warning
// rather than as an explanation of what was typed.
function refBox(id, field, title) {
  let box = $(id);
  if (!box) {
    box = document.createElement('div');
    box.id = id;
    box.className = 'hd-read hd-ref';
    box.hidden = true;
    const anchor = field ? (field.closest('.field') || field.parentNode) : null;
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(box, anchor.nextSibling);
    else document.querySelector('main, form, body').appendChild(box);
  }
  box.dataset.title = title;
  return box;
}

/* The section the owner asked for on 26 December: symptoms in, the tests and imaging this case
   needs out - and never a condition name, in either language, at any point. The card that used to
   sit here named conditions from one sentence; the module that replaces it has no word for a
   diagnosis, so this page cannot print what it cannot produce. The warning table runs first: if it
   fires, the card says so and nothing else. */
const PLAN_HEADING = { en: 'What this needs before an answer', ar: 'اللي الحالة دي محتاجاه قبل أي إجابة' };

/* Gated on 26 December on Dot's direction, same as the landing page: educational information only
   until a qualified clinician has reviewed the rule table. The module and its citations stay in
   the tree, and a gated page leaves no heading behind.

   The gate covers the plan and only the plan. An emergency warning is not patient-level advice and
   must never be withheld, so the emergency card renders whether the gate is open or shut. */
const PLAN_GATED = true;

async function showTopics() {
  /* The generation is taken before anything can return, for the same reason as the landing page:
     an import that is still pending when the field changes must not paint when it lands. */
  const seq = ++refState.topics;
  const text = (STORY && STORY.value || '').trim();
  const emergency = Boolean(state.screen && state.screen.level === 'emergency');
  /* Returning early is not enough: an emergency card drawn a moment ago is still on screen, and a
     warning left up for a case that is no longer there tells someone with a knee complaint to call
     an ambulance. The gate takes the card away as well as declining to draw one. */
  if (PLAN_GATED && !emergency) {
    const stale = $('hd-topics');
    if (stale) { stale.innerHTML = ''; stale.hidden = true; }
    return;
  }
  const box = refBox('hd-topics', STORY, PLAN_HEADING[ar ? 'ar' : 'en']);
  if (!box) return;
  const plan = await import('./test-plan.mjs');
  const html = plan.planHtml(plan.planFor({ story: text, emergency }), ar ? 'ar' : 'en');
  if (seq !== refState.topics || (STORY && STORY.value || '').trim() !== text) return;
  box.innerHTML = html;
  box.hidden = !html;
}

async function showLabels() {
  const field = $('hd-meds');
  const box = refBox('hd-labels', field, HEADINGS.labels[ar ? 'ar' : 'en']);
  const text = (field && field.value || '').trim();
  if (!box) return;
  const seq = ++refState.labels;
  const { html } = await labelsHtml(text, { lang: ar ? 'ar' : 'en' });
  if (seq !== refState.labels) return;
  box.innerHTML = html;
  box.hidden = !html;
}

let topicsTimer = 0;
let labelsTimer = 0;
function queueTopics() {
  clearTimeout(topicsTimer);
  /* Same reason as the landing page: the generation has to move when the input does, not when
     the timer resolves, and the card on screen belongs to the previous input from that moment. */
  refState.topics += 1;
  const stale = $('hd-topics');
  if (stale) { stale.innerHTML = ''; stale.hidden = true; }
  topicsTimer = setTimeout(showTopics, 500);
}
if ($('hd-meds')) {
  $('hd-meds').addEventListener('input', () => {
    clearTimeout(labelsTimer);
    labelsTimer = setTimeout(showLabels, 500);
  });
}

if (STORY) {
  STORY.addEventListener('input', () => {
    clearTimeout(screenTimer);
    screenTimer = setTimeout(() => { screenStory(); queueTopics(); }, 450);
  });
}
// Touching a field by hand takes it out of the reader's hands for good.
for (const group of document.querySelectorAll('[data-chips]')) {
  group.addEventListener('click', () => {
    // Touching a field by hand takes it out of the reader's hands for good.
    group.dataset.hand = '1';
    for (const button of group.querySelectorAll('button[data-v]')) button.dataset.auto = '';
  });
}
for (const id of ['hd-dur', 'hd-sev']) {
  const field = $(id);
  if (field) field.addEventListener('change', () => { field.dataset.auto = ''; field.dataset.hand = '1'; });
}

/* ----------------------------------------------------------------- form */
function payload() {
  const story = ($('hd-story') && $('hd-story').value || '').trim();
  return {
    intake: {
      story,
      main: story.slice(0, 240),
      appointment: ($('hd-appt') && $('hd-appt').value) || '',
      no_appointment: Boolean($('hd-no-appt') && $('hd-no-appt').checked),
      age: pressed($('hd-age')), sex: pressed($('hd-sex')),
      duration: $('hd-dur').value,
      // A severity the reader took from the sentence is an answer the person gave,
      // and the page shows it back to them as one. Sending null for it made the
      // page ask for a number it had just printed, which is the one-field promise
      // failing on its own screen.
      severity: $('hd-sev') && ($('hd-sev').dataset.touched || $('hd-sev').dataset.auto) ? Number($('hd-sev').value) : null,
      onset: pressed($('hd-onset')),
      worse: $('hd-worse').value, better: $('hd-better').value, symptoms: pressedAll($('hd-sym')),
      meds: $('hd-meds').value, allergies: $('hd-allergy').value, history: $('hd-history').value,
    },
    // The page tells the service which language it is being read in, so the one line the
    // service writes back - the demonstration notice - arrives in that language.
    lang: ar ? 'ar' : 'en',
    labs: readLabs(),
    ...(canAttachPhotos() ? { images: state.photos.filter((photo) => !photo.existing) } : {}),
  };
}

function fillForm(record) {
  const intake = record.intake || {};
  const set = (group, value) => {
    if (!group) return;
    for (const button of group.querySelectorAll('button[data-v]')) button.setAttribute('aria-pressed', String(button.dataset.v === value));
  };
  set($('hd-age'), intake.age); set($('hd-sex'), intake.sex); set($('hd-onset'), intake.onset);
  // The guard here used to be an element that does not exist, so the label kept the
  // previous number while the slider moved. Set it directly.
  if ($('hd-sev-val')) $('hd-sev-val').textContent = intake.severity != null ? intake.severity : '—';
  $('hd-sev').value = intake.severity != null ? intake.severity : 0;
  if (intake.severity != null) $('hd-sev').dataset.touched = '1'; else delete $('hd-sev').dataset.touched;
  if ($('hd-story')) $('hd-story').value = intake.story || intake.main || '';
  if ($('hd-appt')) $('hd-appt').value = intake.appointment || '';
  if ($('hd-no-appt')) $('hd-no-appt').checked = Boolean(intake.no_appointment);
  $('hd-dur').value = intake.duration || '';
  $('hd-worse').value = intake.worse || '';
  $('hd-better').value = intake.better || '';
  $('hd-meds').value = (intake.meds || []).join('\n');
  $('hd-allergy').value = intake.allergies || '';
  $('hd-history').value = intake.history || '';
  for (const button of document.querySelectorAll('#hd-sym button[data-v]')) button.setAttribute('aria-pressed', String((intake.symptoms || []).includes(button.dataset.v)));
  $('hd-labs').innerHTML = '';
  for (const row of (record.labs && record.labs.rows) || []) {
    const source = labFieldsForEdit(row);
    // Keep the report's unit too: a mismatched interval remains unverified
    // after reopening, until the original source is corrected.
    addLabRow(row.name, row.value, source.unit, source.low, source.high, source.marker, source.refUnit);
  }
  const stored = (i) => `/api/homz/image?id=${encodeURIComponent(record.id)}&n=${i}&token=${encodeURIComponent(state.token)}`;
  clearPhotoSelection();
  if (deploymentKeepsCases) {
    state.photos = (record.images || []).map((img, i) => ({ name: img.name, width: img.width, height: img.height, data: stored(i), existing: true }));
  }
  drawPhotos();
}

/* --------------------------------------------------------------- views */
function showForm(editing) {
  state.editing = Boolean(editing);
  syncPhotoPicker();
  $('hd-form-view').hidden = false;
  $('hd-case-view').hidden = true;
  if ($('hd-head')) $('hd-head').hidden = false;
  renderFlag(state.screen);
  $('hd-submit').textContent = editing ? (lang === 'ar' ? 'ابعت التصحيح' : 'Send the correction') : (lang === 'ar' ? 'جهّز الحالة' : 'Prepare the case');
  $('hd-form-note').textContent = editing ? (lang === 'ar' ? 'بتعدّل حالة اتراجعت. التعديل بيرجعها الطابور تاني.' : 'You are correcting a reviewed case. Sending it puts it back in the queue.') : '';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function showCase(record) {
  state.record = record;
  $('hd-form-view').hidden = true;
  $('hd-case-view').hidden = false;
  // The case view carries its own red-flag banner from the stored screening, so
  // the live one above the form would say the same thing twice.
  if ($('hd-flag')) $('hd-flag').innerHTML = '';
  if ($('hd-head')) $('hd-head').hidden = true;
  $('hd-banner').innerHTML = triageBanner(record) + statusBanner(record);
  const imageUrl = (i) => `/api/homz/image?id=${encodeURIComponent(record.id)}&n=${i}&token=${encodeURIComponent(state.token)}`;
  // A demonstration case has no id and no token, so the clinical check cannot run on it.
  // The renderer says that in words instead of drawing a button that would do nothing.
  $('hd-case').innerHTML = renderCase(record, {
    imageUrl,
    aiConfigured: state.aiConfigured,
    patient: true,
    canAssess: Boolean(state.id && state.token),
    /* The server is the only thing that can say a case was not screened. Without this line the
       renderer drew every stored case as screened, whatever the record said. */
    screened: screenedFromTriage(record.triage),
  });
  $('hd-corrections').hidden = record.status !== 'corrections';
  if ($('hd-cases-wrap')) drawCases();
  $('hd-poll').hidden = record.status !== 'waiting';
  // A demonstration case has no id, because nothing was stored. Printing an id there
  // would be the page inventing a reference to a record that does not exist.
  $('hd-meta').textContent = record.id
    ? `${t('preparedAt')} ${when(record.created_at)} · ${t('caseRef')} ${record.id.slice(0, 8)}`
    : `${t('preparedAt')} ${when(record.created_at)} · ${t('demoRef')}`;
  window.scrollTo({ top: 0, behavior: 'smooth' });
  if (record.status === 'waiting') startPolling(); else stopPolling();
  // The medicine check can land after the case and re-render this view; a hospital
  // list already on screen must survive that.
  paintNearby();
  // The clinical check runs once per case by itself, because asking a worried
  // person to find a button before anything is read is the wrong way round. It
  // never runs twice for the same case, and it never blocks the case itself.
  if (state.aiConfigured && !record.assessment && !state.assessTried.has(record.id)) {
    state.assessTried.add(record.id);
    setTimeout(() => runAssess(false), 300);
  }
}

function startPolling() {
  stopPolling();
  state.polls = 0;
  state.timer = setInterval(() => {
    if (document.visibilityState === 'hidden') return;
    state.polls += 1;
    if (state.polls > 40) { stopPolling(); return; }
    refresh(true);
  }, 15000);
}
function stopPolling() {
  if (state.timer) clearInterval(state.timer);
  state.timer = null;
}

async function refresh(quiet) {
  if (!state.id || !state.token) return;
  if (!quiet) say(lang === 'ar' ? 'بيسأل على المراجعة…' : 'Checking for the review…');
  try {
    // The poll has a floor too. "Checking for the review…" is the line a clinician
    // sits on waiting to hear whether a prescription was approved, and a wait with
    // no end is the same failure as the one on Prepare.
    const response = await withTimeout(fetch(`/api/homz/case?id=${encodeURIComponent(state.id)}&token=${encodeURIComponent(state.token)}`, { cache: 'no-store' }), CASE_TIMEOUT_MS, 'case');
    const data = await withTimeout(response.json(), 8000, 'case-body').catch(() => ({}));
    if (!response.ok) {
      const failure = new Error(serverMessage(data) || 'failed');
      failure.response = response;
      throw failure;
    }
    // Read before touched: a poll that comes back without a case must not reach showCase().
    const read = readCaseResponse(data, lang);
    if (!read.ok) return;
    const changed = !state.record || state.record.status !== read.case.status || state.record.updated_at !== read.case.updated_at;
    showCase(read.case);
    saveCases(updateStatus(loadCases(), read.case.id, read.case.status));
    if (!quiet) say('');
    else if (changed) say(lang === 'ar' ? 'في جديد في الحالة.' : 'The case has an update.');
  } catch (error) {
    // A quiet poll that hangs is not worth a sentence, and must not stack.
    if (error instanceof WaitTimeout && quiet) return;
    if (staleCaseAction(error && error.response, Boolean(state.id)) === 'clear') {
      // Expired, deleted, or wiped by a deploy. Say so, forget the dead id, and
      // put a form in front of the person instead of a page with nothing on it.
      forget(state.id);
      try { localStorage.removeItem(KEY); } catch {}
      state.id = state.token = state.record = null;
      showForm(false);
      say(staleCaseMessage(lang), true);
      return;
    }
    if (!quiet) say(lang === 'ar' ? 'مش قادر يجيب الحالة دلوقتي.' : 'Could not reach the case right now.', true);
  }
}

/* ------------------------------------------------------------- nearest help */
// Two things a person needs in the same breath as "go now": the number, and
// where the nearest emergency department is. The number is a tel: link so it
// works on a phone without anything else loading. The list comes from our own
// endpoint, which asks OpenStreetMap, and the location is only asked for when
// this button is pressed - never on load.

// Never silent, and never thrown away.
//
// Two failures lived here. The button did nothing when location was refused, and
// then, once it had something to say, the answer to a place search was written into
// a panel that had already been replaced: the medicine check lands a second after
// the case and re-renders the whole view, so a good hospital list arrived and the
// screen stayed empty, with the typed place cleared. So the panel's content is kept
// in one place and repainted after every render.
const COUNTRY = 'eg'; // the site's country: the country a place search is biased to
const nearbyState = { place: '', view: null, busy: false };

function nearbyBox() {
  const boxes = [...document.querySelectorAll('.hd-emergency .hd-nearby')];
  return boxes.find((box) => box.offsetParent !== null) || boxes[0] || null;
}

function setNearby(view, place) {
  nearbyState.view = view;
  if (place != null) nearbyState.place = place;
  paintNearby();
}

function paintNearby() {
  const box = nearbyBox();
  const view = nearbyState.view;
  if (!box || !view) return;
  box.hidden = false;
  box.innerHTML = nearbyPanelHtml(view, lang);
  // The typed place stays in the field: a re-render must not look like the page
  // forgot what was asked.
  const form = box.parentElement && box.parentElement.querySelector('[data-place]');
  const field = form && form.querySelector('input[name="place"]');
  if (field && !field.value && nearbyState.place) field.value = nearbyState.place;
}

const nearbyParams = () => `country=${COUNTRY}&lang=${lang}`;

async function askNearby(params) {
  try {
    const response = await withTimeout(fetch('/api/homz/nearby?' + params, { cache: 'no-store' }), NEARBY_TIMEOUT_MS, 'nearby');
    return await response.json().catch(() => null);
  } catch {
    return null;
  }
}

async function findNearby() {
  if (nearbyState.busy) return;
  nearbyState.busy = true;
  setNearby({ kind: 'message', note: ar ? 'بيدوّر على أقرب مستشفيات…' : 'Looking for hospitals near you…', bad: false });
  try {
    const here = await askLocation(navigator.geolocation);
    if (!here.ok) {
      setNearby({ kind: 'message', note: locationMessage(lang, here.reason), bad: true });
      const box = nearbyBox();
      const form = box && box.parentElement && box.parentElement.querySelector('[data-place]');
      const field = form && form.querySelector('input[name="place"]');
      if (field) field.focus();
      return;
    }
    const data = await askNearby(`lat=${here.lat}&lon=${here.lon}&${nearbyParams()}`);
    setNearby(nearbyView(data, lang, ''), '');
  } finally {
    nearbyState.busy = false;
  }
}

document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-act="nearby"]');
  if (!button) return;
  findNearby();
});

document.addEventListener('submit', async (event) => {
  const form = event.target.closest('[data-place]');
  if (!form) return;
  event.preventDefault();
  const place = placeQuery(form.querySelector('input[name="place"]').value);
  if (!place) { setNearby({ kind: 'message', note: t('placeBad'), bad: true }); return; }
  setNearby({ kind: 'message', note: ar ? 'بيدوّر…' : 'Looking…', bad: false }, place);
  const data = await askNearby(`place=${encodeURIComponent(place)}&${nearbyParams()}`);
  setNearby(nearbyView(data, lang, place), place);
});

/* --------------------------------------------------------- clinical check */
async function runAssess(force) {
  if (state.assessing || !state.id || !state.token) return;
  state.assessing = true;
  say(ar ? 'بيقرا الحالة…' : 'Reading the case…');
  try {
    const response = await withTimeout(fetch('/api/homz/assess', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: state.id, token: state.token, force: Boolean(force) }),
    }), ASSESS_TIMEOUT_MS, 'assess');
    const data = await response.json().catch(() => ({}));
    if (!response.ok) { say(serverMessage(data) || t('assessmentFailed'), true); return; }
    const read = readAssessmentResponse(data, lang);
    if (!read.ok) { say(read.message, true); return; }
    if (read.case) showCase(read.case);
    say('');
  } catch (error) {
    say(error instanceof WaitTimeout ? t('assessmentTimedOut') : t('assessmentFailed'), true);
  } finally {
    state.assessing = false;
  }
}

async function sendResults() {
  const findings = [...document.querySelectorAll('#hd-case [data-finding]')]
    .map((field) => ({ test: field.dataset.test, result: field.value.trim() }))
    .filter((row) => row.result);
  if (!findings.length) return say(ar ? 'اكتب نتيجة واحدة على الأقل.' : 'Type at least one result first.', true);
  say(ar ? 'بيضيّق الاحتمالات…' : 'Narrowing with the results…');
  try {
    const response = await fetch('/api/homz/assess', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: state.id, token: state.token, stage: 'results', findings }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) { say(serverMessage(data) || t('assessmentFailed'), true); return; }
    const read = readAssessmentResponse(data, lang);
    if (!read.ok) { say(read.message, true); return; }
    if (read.case) showCase(read.case);
    say('');
  } catch {
    say(t('assessmentFailed'), true);
  }
}

$('hd-case').addEventListener('click', (event) => {
  const button = event.target.closest('[data-act]');
  if (!button) return;
  if (button.dataset.act === 'assess') runAssess(true);
  if (button.dataset.act === 'narrow') sendResults();
  // Printing the sheet prints the sheet: the rest of the case stays on screen, and the
  // page's own Print button above still prints the whole case when that is what is wanted.
  if (button.dataset.act === 'print') {
    document.body.classList.add('hd-printing-sheet');
    window.print();
    setTimeout(() => document.body.classList.remove('hd-printing-sheet'), 1000);
  }
});

/* -------------------------------------------------------------- actions */
/* What the page may promise about a case is a property of the deployment, not of the
   build: the public site is a demonstration and keeps nothing, a clinic deployment
   keeps the case for a clinician. The markup ships the demonstration sentence, which
   is true here and is the safe default if this check never answers, and the clinic
   sentence is only swapped in when the server says it keeps cases. */
const STORE_NOTE = {
  en: {
    clinic: 'Your answers and photographs are stored on this site\'s server so a clinician can review them. A case is kept for 120 days and then deleted, and you can delete it from your own page at any time. Anyone holding the case link can open it, so share it only with your clinician.',
    photoClinic: 'Up to two photographs, resized in this browser before they are sent. Do not photograph anything you would not want a clinician to store.',
  },
  ar: {
    clinic: 'إجاباتك وصورك بتتخزن على سيرفر الموقع علشان الدكتور يراجعها. الحالة بتتحفظ ١٢٠ يوم وبعدها بتتحذف، وتقدر تحذفها من صفحتك في أي وقت. أي حد معاه لينك الحالة يقدر يفتحها، فابعته لدكتورك بس.',
    photoClinic: 'لحد صورتين، وبتتصغّر في المتصفح قبل ما تتبعت. متصوّرش حاجة مش عايز الدكتور يخزّنها.',
  },
};
(async function () {
  const note = document.getElementById('hd-store-note');
  const photo = document.getElementById('hd-photo-note');
  if (!note && !photo) return;
  try {
    const response = await fetch('/api/homz/health', { cache: 'no-store' });
    const data = await response.json().catch(() => ({}));
    if (response.ok && data?.mode === 'clinic' && data.keeps_cases === true) {
      const words = STORE_NOTE[lang === 'ar' ? 'ar' : 'en'];
      deploymentKeepsCases = true;
      syncPhotoPicker();
      if (typeof drawCases === 'function') drawCases();
      if (note) note.textContent = words.clinic;
      /* The caution about photographs presupposed storage too: it told a person not
         to photograph what they would not want stored, on a page that stores nothing. */
      if (photo) photo.textContent = words.photoClinic;
    }
  } catch (error) {
    /* An unanswered check leaves the demonstration sentences in place: the page never
       claims to keep something it has not been told it keeps. */
  }
})();

const ackBox = document.getElementById('hd-ack');
function acknowledged() { return !ackBox || ackBox.checked; }
const ACK_REFUSAL = ar
  ? 'محتاج تأشّر على الخانة فوق الأول: مفيش حاجة اتبعتت.'
  : 'Tick the box above first: nothing has been sent.';

$('hd-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  // No free text and no photograph leaves this page before the person has said they
  // understand what happens to it, and the refusal says why where they are looking.
  if (!acknowledged()) {
    say(ACK_REFUSAL, true);
    if (ackBox) { ackBox.scrollIntoView({ block: 'center', behavior: 'smooth' }); ackBox.focus(); }
    return;
  }
  // A lab row that cannot be read as a number stops the case here, with the row
  // marked, instead of being dropped or bouncing off the server.
  const badLab = [...document.querySelectorAll('#hd-labs .hd-lab-row')].find((row) => !markLabRow(row));
  if (badLab) {
    const field = badLab.querySelector('[data-f="value"]');
    say(t('labValueBad'), true);
    if (field) { field.scrollIntoView({ block: 'center', behavior: 'smooth' }); field.focus(); }
    return;
  }
  const body = payload();
  // One field is the interface, so a missing answer is asked for rather than
  // refused: the details block opens on the fields that are actually missing.
  const missing = [];
  if (!body.intake.story) missing.push(ar ? 'احكي إيه اللي بيحصل' : 'what is happening, in your own words');
  if (!body.intake.age) missing.push(ar ? 'السن' : 'the age band');
  if (!body.intake.duration) missing.push(ar ? 'بقالها قد إيه' : 'how long it has been going on');
  if (body.intake.severity == null) missing.push(ar ? 'شدتها من 0 لـ10' : 'how bad it is from 0 to 10');
  if (missing.length) {
    if ($('hd-more')) $('hd-more').open = true;
    const list = missing.join(ar ? '، و' : ', ');
    say(ar ? `محتاج حاجتين تلاتة قبل ما أجهّز: ${list}. فتحت الخانة تحت.` : `I need ${list} before this can be prepared. I opened the details just below.`, true);
    const first = !body.intake.story ? $('hd-story') : !body.intake.age ? $('hd-age') : !body.intake.duration ? $('hd-dur') : $('hd-sev');
    if (first) { first.scrollIntoView({ block: 'center', behavior: 'smooth' }); if (first.focus) first.focus(); }
    return;
  }
  const button = $('hd-submit');
  button.disabled = true;
  say(lang === 'ar' ? 'بيبعت الحالة وبيدوّر على الأدوية…' : 'Sending the case and looking the medicines up…');
  try {
    const editing = state.editing && state.id && state.token;
    // A create that never answers is the one behaviour that is never acceptable on
    // the button that produces the result, so it has a floor under it.
    const response = await withTimeout(fetch(editing ? '/api/homz/case' : '/api/homz/cases', {
      method: editing ? 'PATCH' : 'POST',
      headers: { 'content-type': 'application/json' },
      // The medicine check runs on its own request, so the case is on screen in a
      // couple of hundred milliseconds instead of waiting for a lookup.
      // What the person acknowledged travels with the case, so the record can say what they
      // were told and when, rather than only that a box was ticked on a page.
      body: JSON.stringify(editing
        ? { id: state.id, token: state.token, lang: lang === 'ar' ? 'ar' : 'en', intake: body.intake, labs: body.labs, medicines: 'defer' }
        : { ...body, lang: lang === 'ar' ? 'ar' : 'en', medicines: 'defer', consent: { acknowledged: acknowledged(), wording: 'store-note-120d', lang: lang === 'ar' ? 'ar' : 'en' } }),
    }), CREATE_TIMEOUT_MS, 'create');
    const data = await withTimeout(response.json(), 8000, 'create-body').catch(() => ({}));
    if (!response.ok) {
      // A server that made a reference wrote a line under it; show that one. Only a refusal the
      // server named may be shown in its own words; anything else gets the reference line.
      if (data && typeof data.reference === 'string') throw Object.assign(new Error('server'), { reference: data.reference });
      const refusal = serverMessage(data);
      const failure = new Error(refusal || 'failed');
      if (refusal) failure.userMessage = true;
      throw failure;
    }
    // The response is read before any field of it is touched: a body without a case used to reach
    // showCase() and surface as a raw TypeError in the error line.
    const read = readCaseResponse(data, lang);
    if (!read.ok) { say(read.message, true); return; }
    // A demonstration deployment computes the case and keeps nothing. There is no id
    // and no token to remember, no case to poll and nothing to delete, so the page must
    // not pretend otherwise: it shows the case, says what it is, and leaves the device
    // as clean as it found it.
    if (read.demo) {
      state.id = state.token = null;
      state.record = null;
      clearDraft();
      showCase(read.case);
      say(noticeFor(read.notice, lang, t), false);
      return;
    }
    if (!editing) {
      state.id = data.id;
      state.token = data.token;
      localStorage.setItem(KEY, JSON.stringify({ id: data.id, token: data.token }));
      remember(read.case, data.token);
    }
    clearDraft();
    const medsIncomplete = Boolean(read.case.medicines && read.case.medicines.timed_out);
    say(medsIncomplete ? medicinesIncompleteMessage(lang) : '', medsIncomplete);
    // The case is shown first, whatever the medicine check is doing.
    showCase(read.case);
    // A pending medicine check must never throw. The check itself is off until the
    // over-the-counter decision is made, so this asks for it only if it exists: an
    // absent function used to surface to the patient as "checkMedicines is not
    // defined" in the error line, and the case's medicine block stayed unresolved.
    // Nothing here names a medicine or a dose; the pending line says the check did
    // not complete and that a pharmacist or the prescriber should look at interactions.
    if (read.case.medicines && read.case.medicines.pending && typeof checkMedicines === 'function') checkMedicines();
  } catch (error) {
    if (error instanceof WaitTimeout) say(createTimedOutMessage(lang), true);
    // Only a message this code wrote may be shown. A TypeError's own text is the runtime talking to
    // a patient, which is the defect this guards: the fallback is the page's sentence, not the error's.
    else if (error && error.userMessage && error.message) say(error.message, true);
    else if (error && error.reference) say(failureLineFor(error.reference, lang), true);
    else say(failureLine(error, 'submit', lang), true);
  } finally {
    button.disabled = false;
  }
});

$('hd-poll').addEventListener('click', () => refresh(false));
$('hd-edit').addEventListener('click', () => {
  if (!state.record) return;
  fillForm(state.record);
  showForm(true);
});
$('hd-new').addEventListener('click', () => {
  // The list stays: the case that was open is still on the server and can be
  // reopened or deleted from the list below.
  localStorage.removeItem(KEY);
  state.id = state.token = state.record = null;
  clearPhotoSelection();
  $('hd-form').reset();
  for (const button of document.querySelectorAll('[data-chips] button[data-v]')) button.setAttribute('aria-pressed', 'false');
  $('hd-labs').innerHTML = '';
  drawPhotos();
  showForm(false);
  // Start a new case means an empty form. A saved draft is offered in the panel, not
  // dropped into the box: this button says "new", and it has to be new.
  drawCases();
  say('');
});
// Deleting the case. No modal: window.confirm is dismissed silently by some
// embedded and automated browsers, which made the button look dead, and a dialog
// that cannot be seen cannot be answered. The button asks twice in its own label
// instead, and the local copy is only cleared after the server has answered.
let deleteArmed = 0;
$('hd-delete').addEventListener('click', async () => {
  if (!state.id || !state.token) return;
  const label = $('hd-delete');
  if (!deleteArmed) {
    deleteArmed = Date.now();
    label.dataset.armed = '1';
    label.textContent = ar ? 'دوس تاني عشان تحذف' : 'Tap again to delete';
    say(ar ? 'دوس تاني خلال 5 ثواني، والحذف مش هينفع يترجع.' : 'Tap it once more within five seconds. This cannot be undone.', true);
    setTimeout(() => {
      if (Date.now() - deleteArmed >= 4500) {
        deleteArmed = 0;
        label.dataset.armed = '';
        label.textContent = ar ? 'احذف الحالة دي' : 'Delete this case';
      }
    }, 5000);
    return;
  }
  deleteArmed = 0;
  label.dataset.armed = '';
  label.disabled = true;
  label.textContent = ar ? 'بيحذف…' : 'Deleting…';
  try {
    const response = await fetch(`/api/homz/case?id=${encodeURIComponent(state.id)}&token=${encodeURIComponent(state.token)}`, { method: 'DELETE' });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      if (data && typeof data.reference === 'string') throw Object.assign(new Error('server'), { reference: data.reference });
      const refusal = serverMessage(data);
      const failure = new Error(refusal || (ar ? 'السيرفر ما حذفهاش.' : 'The server did not delete it.'));
      if (refusal) failure.userMessage = true;
      throw failure;
    }
    forget(state.id);
    localStorage.removeItem(KEY);
    state.id = state.token = state.record = null;
    $('hd-new').click();
    say(ar ? 'الحالة اتحذفت من السيرفر.' : 'The case was deleted from the server.');
  } catch (error) {
    // Nothing local is cleared: the case is still on the server, and the page
    // must not pretend otherwise.
    say((error && error.userMessage && error.message)
      || (error && error.reference ? failureLineFor(error.reference, lang) : '')
      || failureLine(error, 'delete', lang), true);
  } finally {
    label.disabled = false;
    label.textContent = ar ? 'احذف الحالة دي' : 'Delete this case';
  }
});
$('hd-print').addEventListener('click', () => window.print());

// The list is closed until it is asked for.
if ($('hd-cases-toggle')) {
  $('hd-cases-toggle').addEventListener('click', () => {
    state.casesOpen = !state.casesOpen;
    drawCases();
  });
}

// Removing the cases from this device: two taps, because it throws away the list
// and the case the page reopens by itself. It never touches the server, and the
// sentence after the first tap says so.
let clearArmed = 0;
if ($('hd-cases-clear')) {
  $('hd-cases-clear').addEventListener('click', () => {
    const button = $('hd-cases-clear');
    if (!clearArmed) {
      clearArmed = Date.now();
      button.dataset.armed = '1';
      button.textContent = t('cases.clearArmed');
      setTimeout(() => {
        if (Date.now() - clearArmed >= 8500) {
          clearArmed = 0;
          button.dataset.armed = '';
          button.textContent = t('cases.clear');
        }
      }, 9000);
      return;
    }
    clearArmed = 0;
    clearLocalState(window.localStorage);
    // Nothing local refers to a case any more, so the page stops claiming one is open.
    state.id = state.token = state.record = null;
    state.casesOpen = false;
    clearPhotoSelection();
    drawPhotos();
    showForm(false);
    drawCases();
    say(t('cases.cleared'));
  });
}

/* ----------------------------------------------------------------- boot */
async function askConfigured() {
  try {
    const response = await fetch('/api/homz/assess', { cache: 'no-store' });
    const data = await response.json().catch(() => ({}));
    state.aiConfigured = Boolean(data.configured);
  } catch {
    state.aiConfigured = null;
  }
}

// A sentence typed on the landing page arrives here, is screened at once, and is
// cleared from storage so a second visit does not resurrect it.
function takeHandoff() {
  if (!STORY) return false;
  let text = '';
  try { text = localStorage.getItem('homzdoctor.story.v1') || ''; } catch { text = ''; }
  if (!text) return false;
  try { localStorage.removeItem('homzdoctor.story.v1'); } catch {}
  STORY.value = text.slice(0, 1200);
  screenStory();
  return true;
}

async function boot() {
  scrubLegacyDraftPhotos();
  await askConfigured();
  const saved = localStorage.getItem(KEY);
  const hasDraft = Boolean(localStorage.getItem(DRAFT_KEY));
  const plan = bootPlan({ hasStoredCase: Boolean(saved), hasDraft });
  // Never open a case on load, and never put a draft into the form on load: this
  // page is used on shared clinic devices, and the previous patient's words must
  // not be the first thing the next one sees. The case is one tap away in the list.
  showForm(false);
  drawCases();
  // A handoff from the landing page is this person's own sentence from seconds ago and
  // clears itself; a draft is never restored here, and never on any other path either.
  takeHandoff();
}
boot();
