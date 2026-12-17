// The HomzDoctor case page: one form in, one prepared case out, then the
// clinician's review comes back to the same page.
import { renderCase, statusBanner, triageBanner, t, esc, when, lang } from './render.js';

const ar = lang === 'ar';

const KEY = 'homzdoctor.case.v1';
const $ = (id) => document.getElementById(id);
const state = { id: null, token: null, record: null, photos: [], timer: null, polls: 0, editing: false, screen: null, aiConfigured: null, assessTried: new Set(), assessing: false };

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

/* ------------------------------------------------------------- the sentence */
// One field is the interface, so the page has to show what it understood from
// that field before the person sends it. Two things come back from the server
// while they type: the red-flag verdict, which is a fixed pattern list and not a
// model, and the fields that were read out of the sentence. Both are shown, and
// everything read is written into the details block where it can be corrected.
const STORY = $('hd-story');
let screenTimer = null;
let screenSeq = 0;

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

function renderFlag(data) {
  const box = $('hd-flag');
  if (!box) return;
  if (!data || data.level === 'routine') { box.innerHTML = ''; return; }
  const emergency = data.level === 'emergency';
  box.innerHTML = `<div class="hd-emergency" data-level="${emergency ? 'emergency' : 'urgent'}">
  <p class="hd-emergency-head">${esc(emergency
    ? (ar ? 'الكلام ده شكله طارئ' : 'This sounds like an emergency')
    : (ar ? 'ده محتاج رعاية النهاردة' : 'This may need care today'))}</p>
  <p>${esc(data.line || '')}</p>
  <p class="sub">${esc(data.caveat || '')}</p>
  ${emergency ? emergencyActions() : ''}
</div>`;
}

function renderRead(read) {
  const box = $('hd-read');
  if (!box) return;
  const parts = [];
  if (read.age) parts.push([ar ? 'السن' : 'Age', t('age.' + read.age.band), read.age.source]);
  if (read.duration) parts.push([ar ? 'بقالها' : 'Going on for', t('dur.' + read.duration.band), read.duration.source]);
  if (read.severity) parts.push([ar ? 'الشدة' : 'How bad', String(read.severity.value) + ' / 10', read.severity.source]);
  if (read.symptoms && read.symptoms.ids && read.symptoms.ids.length) {
    parts.push([ar ? 'أعراض' : 'Symptoms', read.symptoms.ids.map((id) => t('sym.' + id)).join(ar ? '، ' : ', '), '']);
  }
  if (!parts.length) {
    box.innerHTML = `<p class="sub">${esc(ar
      ? 'لسه مقريناش حاجة من الجملة. اكتب السن وبقالها قد إيه وشدتها في الجملة، أو ضيفهم تحت.'
      : 'Nothing has been read from the sentence yet. Write the age, how long it has been going on and how bad it is in the sentence, or add them below.')}</p>`;
    box.hidden = false;
    return;
  }
  const show = (text) => (ar ? String(text).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]) : String(text));
  box.innerHTML = `<p class="hd-read-head">${esc(ar ? 'اللي اتقرا من كلامك' : 'Read from your sentence')}</p>
  <ul class="hd-read-list">${parts.map(([label, value, source]) => `<li><span class="sub">${esc(label)}</span> <b>${esc(value)}</b>${source ? ` <span class="sub">· ${esc(show(source))}</span>` : ''}</li>`).join('')}</ul>
  <p class="sub">${esc(ar ? 'لو حاجة اتقرت غلط، افتح "راجع اللي اتقرا" وعدّلها.' : 'If something was read wrong, open "Check what was read" and change it.')}</p>`;
  box.hidden = false;
}

// Written into the details block only when the person has not touched that
// field themselves, so the reader never overwrites an answer somebody gave.
function applyRead(read) {
  if (read.age && $('hd-age') && !pressed($('hd-age'))) chipSet($('hd-age'), read.age.band);
  if (read.duration && $('hd-dur') && !$('hd-dur').value) { $('hd-dur').value = read.duration.band; $('hd-dur').dataset.auto = '1'; }
  // A number the reader set is dropped when the sentence no longer says one, so a
  // stale 4 cannot ride along after the story was rewritten.
  if (!read.severity && $('hd-sev') && $('hd-sev').dataset.auto && !$('hd-sev').dataset.touched) {
    $('hd-sev').dataset.auto = '';
    $('hd-sev').value = '0';
    if ($('hd-sev-val')) $('hd-sev-val').textContent = '—';
  }
  if (read.severity && $('hd-sev') && !$('hd-sev').dataset.touched) {
    $('hd-sev').value = String(read.severity.value);
    $('hd-sev-val').textContent = String(read.severity.value);
    $('hd-sev').dataset.auto = '1';
  }
  if (read.symptoms && read.symptoms.ids && read.symptoms.ids.length && $('hd-sym') && !pressedAll($('hd-sym')).length) {
    chipPick($('hd-sym'), read.symptoms.ids);
  }
}

async function screenStory() {
  const text = (STORY && STORY.value || '').trim();
  if (!text) { state.screen = null; renderFlag(null); if ($('hd-read')) $('hd-read').hidden = true; return; }
  const seq = ++screenSeq;
  try {
    const response = await fetch('/api/homz/triage', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text, lang, age: pressed($('hd-age')) }),
    });
    if (!response.ok) throw new Error('failed');
    const data = await response.json();
    if (seq !== screenSeq) return;
    state.screen = data;
    renderFlag(data);
    renderRead(data.read || {});
    applyRead(data.read || {});
  } catch {
    // A check that could not run says nothing rather than saying "all clear".
    if (seq !== screenSeq) return;
    renderFlag(null);
  }
}

if (STORY) {
  STORY.addEventListener('input', () => {
    clearTimeout(screenTimer);
    screenTimer = setTimeout(screenStory, 450);
  });
}
// Touching a field by hand takes it out of the reader's hands for good.
for (const group of document.querySelectorAll('[data-chips]')) {
  group.addEventListener('click', () => { for (const button of group.querySelectorAll('button[data-v]')) button.dataset.auto = ''; });
}
for (const id of ['hd-dur', 'hd-sev']) {
  const field = $(id);
  if (field) field.addEventListener('change', () => { field.dataset.auto = ''; });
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
  $('hd-case').innerHTML = renderCase(record, { imageUrl, aiConfigured: state.aiConfigured });
  $('hd-corrections').hidden = record.status !== 'corrections';
  $('hd-poll').hidden = record.status !== 'waiting';
  $('hd-meta').textContent = `${t('preparedAt')} ${when(record.created_at)} · ${t('caseRef')} ${record.id.slice(0, 8)}`;
  window.scrollTo({ top: 0, behavior: 'smooth' });
  if (record.status === 'waiting') startPolling(); else stopPolling();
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

/* ------------------------------------------------------------- nearest help */
// Two things a person needs in the same breath as "go now": the number, and
// where the nearest emergency department is. The number is a tel: link so it
// works on a phone without anything else loading. The list comes from our own
// endpoint, which asks OpenStreetMap, and the location is only asked for when
// this button is pressed - never on load.
function emergencyActions() {
  return `<div class="hd-emergency-actions">
  <a class="btn small" href="tel:123">${esc(ar ? 'اتصل بـ١٢٣' : 'Call 123')}</a>
  <button class="btn ghost small" type="button" data-act="nearby">${esc(ar ? 'أقرب استقبال طوارئ فين' : 'Find the nearest emergency department')}</button>
</div>
<div class="hd-nearby" hidden></div>`;
}

function placeFallback(box) {
  box.innerHTML = `<p class="sub">${esc(ar
    ? 'مقدرناش نعرف مكانك. اكتب المنطقة أو المدينة، وهندوّر على أقرب مستشفيات.'
    : 'Your location was not shared, so type your area or city and this will look for hospitals around it.')}</p>
  <form class="hd-nearby-form" data-place>
    <input type="text" name="place" autocomplete="off" placeholder="${esc(ar ? 'الدقي، الجيزة' : 'Dokki, Giza')}" aria-label="${esc(ar ? 'المنطقة' : 'Area')}">
    <button class="btn small" type="submit">${esc(ar ? 'دوّر' : 'Look')}</button>
  </form>`;
}

function drawPlaces(box, data) {
  if (!data || !data.ok || !data.places || !data.places.length) {
    box.innerHTML = `<p class="sub">${esc((data && data.message) || (ar
      ? 'مفيش مستشفيات ظاهرة حوالين المكان ده على الخريطة. اتصل بالرقم فوق.'
      : 'No hospitals came back for that area on the map. Call the number above.'))}</p>`;
    return;
  }
  // A hospital whose OpenStreetMap name is Latin-only is shown as the map wrote
  // it rather than transliterated badly, and the list says once, at the foot,
  // that those names are the map's.
  const latin = data.places.filter((p) => !/[\u0600-\u06ff]/.test(String(p.name)));
  box.innerHTML = `<ul class="hd-places">${data.places.map((p) => `<li>
    <b${/[\u0600-\u06ff]/.test(String(p.name)) ? '' : ' dir="ltr" lang="en"'}>${esc(p.name)}</b> <span class="sub">${esc(ar ? String(p.km).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]) : String(p.km))} ${esc(ar ? 'كم' : 'km')}</span>
    <a class="sub" href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(p.lat + ',' + p.lon)}" target="_blank" rel="noopener noreferrer">${esc(ar ? 'الطريق' : 'Directions')}</a>
  </li>`).join('')}</ul>
  ${ar && latin.length ? `<p class="sub">الأسماء اللي بالإنجليزي مكتوبة زي ما هي على الخريطة.</p>` : ''}
  <p class="sub">${esc(ar
    ? 'المسافة على الخط المستقيم، مش زمن السواقة. الخريطة مش دليل مستشفيات: مستشفى مش ظاهر هنا معناه ناقص في الخريطة، مش إنه مش موجود.'
    : (data.caveat || ''))}</p>`;
}

async function findNearby(box) {
  box.hidden = false;
  box.innerHTML = `<p class="sub">${esc(ar ? 'بيدوّر على أقرب مستشفيات…' : 'Looking for hospitals near you…')}</p>`;
  const ask = (params) => fetch('/api/homz/nearby?' + params, { cache: 'no-store' }).then((r) => r.json()).catch(() => null);

  if (!navigator.geolocation) { placeFallback(box); return; }
  navigator.geolocation.getCurrentPosition(async (position) => {
    const data = await ask(`lat=${position.coords.latitude}&lon=${position.coords.longitude}`);
    drawPlaces(box, data);
  }, () => placeFallback(box), { timeout: 8000, maximumAge: 120000, enableHighAccuracy: false });
}

document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-act="nearby"]');
  if (!button) return;
  const panel = button.closest('.hd-emergency');
  const box = panel && panel.querySelector('.hd-nearby');
  if (box) findNearby(box);
});

document.addEventListener('submit', async (event) => {
  const form = event.target.closest('[data-place]');
  if (!form) return;
  event.preventDefault();
  const box = form.closest('.hd-nearby');
  const place = form.querySelector('input[name="place"]').value.trim();
  if (!place) return;
  box.innerHTML = `<p class="sub">${esc(ar ? 'بيدوّر…' : 'Looking…')}</p>`;
  const response = await fetch('/api/homz/nearby?place=' + encodeURIComponent(place), { cache: 'no-store' });
  const data = await response.json().catch(() => null);
  drawPlaces(box, data);
});

/* --------------------------------------------------------- clinical check */
async function runAssess(force) {
  if (state.assessing || !state.id || !state.token) return;
  state.assessing = true;
  say(ar ? 'بيقرا الحالة…' : 'Reading the case…');
  try {
    const response = await fetch('/api/homz/assess', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: state.id, token: state.token, force: Boolean(force) }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) { say(data.message || t('assessmentFailed'), true); return; }
    if (data.case) showCase(data.case);
    say('');
  } catch {
    say(t('assessmentFailed'), true);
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
    if (!response.ok) { say(data.message || t('assessmentFailed'), true); return; }
    if (data.case) showCase(data.case);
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
});

/* -------------------------------------------------------------- actions */
$('hd-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const body = payload();
  // One field is the interface, so a missing answer is asked for rather than
  // refused: the details block opens on the fields that are actually missing.
  const missing = [];
  if (!body.intake.story) missing.push(ar ? 'احكي إيه اللي بيحصل' : 'what is happening, in your own words');
  if (!body.intake.age) missing.push(ar ? 'السن' : 'the age band');
  if (!body.intake.duration) missing.push(ar ? 'بقالها قد إيه' : 'how long it has been going on');
  if (body.intake.severity == null) missing.push(ar ? 'شدتها من ٠ لـ١٠' : 'how bad it is from 0 to 10');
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
    say(ar ? 'دوس تاني خلال ٥ ثواني، والحذف مش هينفع يترجع.' : 'Tap it once more within five seconds. This cannot be undone.', true);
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
      throw new Error(data.message || (ar ? 'السيرفر ما حذفهاش.' : 'The server did not delete it.'));
    }
    localStorage.removeItem(KEY);
    state.id = state.token = state.record = null;
    $('hd-new').click();
    say(ar ? 'الحالة اتحذفت من السيرفر.' : 'The case was deleted from the server.');
  } catch (error) {
    // Nothing local is cleared: the case is still on the server, and the page
    // must not pretend otherwise.
    say((error && error.message) || (ar ? 'الحذف ما تمّش.' : 'That delete did not go through.'), true);
  } finally {
    label.disabled = false;
    label.textContent = ar ? 'احذف الحالة دي' : 'Delete this case';
  }
});
$('hd-print').addEventListener('click', () => window.print());

/* ----------------------------------------------------------------- boot */
async function askConfigured() {
  try {
    const response = await fetch('/api/homz/assess', { cache: 'no-store' });
    const data = await response.json();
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
  await askConfigured();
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
  takeHandoff();
}
boot();
