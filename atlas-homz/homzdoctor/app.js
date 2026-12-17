// The HomzDoctor case page: one form in, one prepared case out, then the
// clinician's review comes back to the same page.
import { renderCase, statusBanner, t, esc, when, lang } from './render.js';

const ar = lang === 'ar';

const KEY = 'homzdoctor.case.v1';
const $ = (id) => document.getElementById(id);
const state = { id: null, token: null, record: null, photos: [], timer: null, polls: 0, editing: false };

const live = $('hd-live');
function say(message, bad) {
  live.textContent = message || '';
  live.dataset.state = bad ? 'bad' : message ? 'ok' : '';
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
    if (group.id === 'hd-sev-wrap') $('hd-sev-val').textContent = button.dataset.v;
  });
}
const pressed = (group) => {
  if (!group) return '';
  const on = group.querySelector('button[aria-pressed="true"]');
  return on ? on.dataset.v : '';
};
const pressedAll = (group) => group ? [...group.querySelectorAll('button[aria-pressed="true"]')].map((b) => b.dataset.v) : [];

// The severity slider shows its own number as it moves.
if ($('hd-sev')) {
  $('hd-sev').addEventListener('input', (event) => {
    $('hd-sev').dataset.touched = '1';
    if ($('hd-sev-val')) $('hd-sev-val').textContent = event.target.value;
  });
}

/* ----------------------------------------------------------------- labs */
const LAB_HINTS = ['Hemoglobin', 'WBC', 'Platelets', 'CRP', 'Glucose', 'HbA1c', 'Creatinine', 'TSH', 'Ferritin', 'Sodium', 'Potassium', 'ALT'];
function addLabRow(name = '', value = '', unit = '', refLow = '', refHigh = '', marker = '') {
  const wrap = $('hd-labs');
  if (wrap.children.length >= 6) return;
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
      <select data-f="marker" aria-label="${esc(t('labMarker'))}">
        <option value="">${esc(t('labMarker'))}</option>
        <option value="H">H</option>
        <option value="L">L</option>
      </select>
    </div>`;
  row.querySelector('.icon-btn').addEventListener('click', () => row.remove());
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
  if (refLow || refHigh || marker) open();
  wrap.appendChild(row);
}
$('hd-add-lab').addEventListener('click', () => addLabRow());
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
    if (low) lab.ref_low = low;
    if (high) lab.ref_high = high;
    if (marker) lab.marker = marker;
    return lab;
  }).filter((row) => row.name && row.value);
}

/* --------------------------------------------------------------- photos */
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
  const files = [...event.target.files].slice(0, 2 - state.photos.length);
  for (const file of files) {
    if (!/^image\/(png|jpeg|jpg|webp)$/.test(file.type)) { say(lang === 'ar' ? 'الصور تكون PNG أو JPEG.' : 'Photographs have to be PNG or JPEG.', true); continue; }
    try {
      const photo = await readPhoto(file);
      state.photos.push(photo);
    } catch {
      say(lang === 'ar' ? 'الصورة دي مش اتقرت.' : 'That photograph could not be read.', true);
    }
  }
  event.target.value = '';
  drawPhotos();
});

/* ----------------------------------------------------------------- form */
function payload() {
  return {
    intake: {
      age: pressed($('hd-age')), sex: pressed($('hd-sex')), main: $('hd-main').value.trim(),
      duration: $('hd-dur').value,
      severity: $('hd-sev') && $('hd-sev').dataset.touched ? Number($('hd-sev').value) : null,
      onset: pressed($('hd-onset')),
      worse: $('hd-worse').value, better: $('hd-better').value, symptoms: pressedAll($('hd-sym')),
      meds: $('hd-meds').value, allergies: $('hd-allergy').value, history: $('hd-history').value,
      have: pressedAll($('hd-have')),
    },
    labs: readLabs(),
    images: state.photos.filter((photo) => !photo.existing),
  };
}

function fillForm(record) {
  const intake = record.intake || {};
  const set = (group, value) => {
    if (!group) return;
    for (const button of group.querySelectorAll('button[data-v]')) button.setAttribute('aria-pressed', String(button.dataset.v === value));
  };
  set($('hd-age'), intake.age); set($('hd-sex'), intake.sex); set($('hd-onset'), intake.onset);
  if ($('hd-sev-wrap')) $('hd-sev-val').textContent = intake.severity != null ? intake.severity : '—';
  $('hd-sev').value = intake.severity != null ? intake.severity : 0;
  if (intake.severity != null) $('hd-sev').dataset.touched = '1'; else delete $('hd-sev').dataset.touched;
  $('hd-main').value = intake.main || '';
  $('hd-dur').value = intake.duration || '';
  $('hd-worse').value = intake.worse || '';
  $('hd-better').value = intake.better || '';
  $('hd-meds').value = (intake.meds || []).join('\n');
  $('hd-allergy').value = intake.allergies || '';
  $('hd-history').value = intake.history || '';
  for (const button of document.querySelectorAll('#hd-sym button[data-v]')) button.setAttribute('aria-pressed', String((intake.symptoms || []).includes(button.dataset.v)));
  for (const button of document.querySelectorAll('#hd-have button[data-v]')) button.setAttribute('aria-pressed', String((intake.have || []).includes(button.dataset.v)));
  $('hd-labs').innerHTML = '';
  for (const row of (record.labs && record.labs.rows) || []) {
    const note = row.note || '';
    const printed = note.includes('report-range');
    const marked = /report-marks-(high|low)/.exec(note);
    addLabRow(row.name, row.value, row.given_unit || row.unit || '',
      printed ? String(row.low == null ? '' : row.low) : '',
      printed ? String(row.high == null ? '' : row.high) : '',
      marked ? (marked[1] === 'high' ? 'H' : 'L') : '');
  }
  const stored = (i) => `/api/homz/image?id=${encodeURIComponent(record.id)}&n=${i}&token=${encodeURIComponent(state.token)}`;
  state.photos = (record.images || []).map((img, i) => ({ name: img.name, width: img.width, height: img.height, data: stored(i), existing: true }));
  drawPhotos();
}

/* --------------------------------------------------------------- views */
function showForm(editing) {
  state.editing = Boolean(editing);
  $('hd-form-view').hidden = false;
  $('hd-case-view').hidden = true;
  $('hd-submit').textContent = editing ? (lang === 'ar' ? 'ابعت التصحيح' : 'Send the correction') : (lang === 'ar' ? 'جهّز الحالة' : 'Prepare the case');
  $('hd-form-note').textContent = editing ? (lang === 'ar' ? 'بتعدّل حالة اتراجعت. التعديل بيرجعها الطابور تاني.' : 'You are correcting a reviewed case. Sending it puts it back in the queue.') : '';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function showCase(record) {
  state.record = record;
  $('hd-form-view').hidden = true;
  $('hd-case-view').hidden = false;
  $('hd-banner').innerHTML = statusBanner(record);
  const imageUrl = (i) => `/api/homz/image?id=${encodeURIComponent(record.id)}&n=${i}&token=${encodeURIComponent(state.token)}`;
  $('hd-case').innerHTML = renderCase(record, { imageUrl });
  $('hd-corrections').hidden = record.status !== 'corrections';
  $('hd-poll').hidden = record.status !== 'waiting';
  $('hd-meta').textContent = `${t('preparedAt')} ${when(record.created_at)} · ${t('caseRef')} ${record.id.slice(0, 8)}`;
  window.scrollTo({ top: 0, behavior: 'smooth' });
  if (record.status === 'waiting') startPolling(); else stopPolling();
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
    const response = await fetch(`/api/homz/case?id=${encodeURIComponent(state.id)}&token=${encodeURIComponent(state.token)}`, { cache: 'no-store' });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'failed');
    const changed = !state.record || state.record.status !== data.case.status || state.record.updated_at !== data.case.updated_at;
    showCase(data.case);
    if (!quiet) say('');
    else if (changed) say(lang === 'ar' ? 'في جديد في الحالة.' : 'The case has an update.');
  } catch (error) {
    if (!quiet) say(lang === 'ar' ? 'مش قادر يجيب الحالة دلوقتي.' : 'Could not reach the case right now.', true);
  }
}

/* -------------------------------------------------------------- actions */
$('hd-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const body = payload();
  if (!body.intake.main) return say(lang === 'ar' ? 'اكتب الشكوى الأساسية.' : 'Write the main concern.', true);
  if (!body.intake.age) return say(lang === 'ar' ? 'اختار الفئة العمرية.' : 'Choose an age band.', true);
  if (!body.intake.duration) return say(lang === 'ar' ? 'اختار بقالها قد إيه.' : 'Choose how long it has been going on.', true);
  const button = $('hd-submit');
  button.disabled = true;
  say(lang === 'ar' ? 'بيبعت الحالة وبيدوّر على الأدوية…' : 'Sending the case and looking the medicines up…');
  try {
    const editing = state.editing && state.id && state.token;
    const response = await fetch(editing ? '/api/homz/case' : '/api/homz/cases', {
      method: editing ? 'PATCH' : 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(editing ? { id: state.id, token: state.token, intake: body.intake, labs: body.labs } : body),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'failed');
    if (!editing) {
      state.id = data.id;
      state.token = data.token;
      localStorage.setItem(KEY, JSON.stringify({ id: data.id, token: data.token }));
    }
    say('');
    showCase(data.case);
  } catch (error) {
    say(error.message || (lang === 'ar' ? 'مش اتبعتت. جرّب تاني.' : 'That did not send. Try again.'), true);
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
  localStorage.removeItem(KEY);
  state.id = state.token = state.record = null;
  state.photos = [];
  $('hd-form').reset();
  for (const button of document.querySelectorAll('[data-chips] button[data-v]')) button.setAttribute('aria-pressed', 'false');
  $('hd-labs').innerHTML = '';
  drawPhotos();
  showForm(false);
  say('');
});
$('hd-delete').addEventListener('click', async () => {
  if (!state.id || !state.token) return;
  const sure = window.confirm(lang === 'ar' ? 'تحذف الحالة من السيرفر؟ مش هينفع ترجع.' : 'Delete this case from the server? This cannot be undone.');
  if (!sure) return;
  try {
    await fetch(`/api/homz/case?id=${encodeURIComponent(state.id)}&token=${encodeURIComponent(state.token)}`, { method: 'DELETE' });
  } catch {}
  localStorage.removeItem(KEY);
  state.id = state.token = state.record = null;
  $('hd-new').click();
  say(lang === 'ar' ? 'الحالة اتحذفت.' : 'The case was deleted.');
});
$('hd-print').addEventListener('click', () => window.print());

/* ----------------------------------------------------------------- boot */
async function boot() {
  const saved = localStorage.getItem(KEY);
  if (saved) {
    try {
      const { id, token } = JSON.parse(saved);
      state.id = id; state.token = token;
      await refresh(false);
      return;
    } catch {}
  }
  showForm(false);
}
boot();
