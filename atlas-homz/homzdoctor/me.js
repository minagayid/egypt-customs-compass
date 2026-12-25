// The patient panel: the cases this person filed, and which of the two places they are in.
//
// Two sources, and the page never blurs them. Cases saved to the account come from
// /api/homz/case?mine=1, which answers only about the account asking. Cases kept on this device
// come from this browser's own list, which is what the public demonstration uses because it has
// no accounts and stores nothing. A list that looked the same either way is how a person comes to
// believe a case is saved when it is not, so each list has its own heading and its own sentence.
const T = {
  en: {
    savedToAccount: 'Saved to your account',
    onDevice: 'On this device',
    deviceOnly: 'The cases listed here are on this device, not on the server.',
    deviceAndServer: 'These are also on this device. The list above is the one your account holds.',
    signIn: 'Sign in to see the cases you filed.',
    emptyServer: 'No cases are saved to your account yet.',
    emptyDevice: 'No cases are saved on this device.',
    none: 'This deployment keeps no cases on the server, so nothing here is stored for a clinician.',
    waiting: 'waiting for review',
    approved: 'reviewed',
    corrections: 'needs correcting',
    reviewedBy: 'Reviewed by',
    on: 'on',
    open: 'Open this case',
    unknown: 'A case with no words',
  },
  ar: {
    savedToAccount: 'محفوظة في حسابك',
    onDevice: 'على الجهاز ده',
    deviceOnly: 'الحالات اللي في الليستة دي على الجهاز ده، مش على السيرفر.',
    deviceAndServer: 'دي كمان على الجهاز ده. الليستة اللي فوق هي اللي في حسابك.',
    signIn: 'ادخل عشان تشوف الحالات اللي بعتها.',
    emptyServer: 'مفيش حالات محفوظة في حسابك لسه.',
    emptyDevice: 'مفيش حالات محفوظة على الجهاز ده.',
    none: 'النسخة دي مش بتخزن حالات على السيرفر، يعني مفيش حاجة محفوظة لدكتور.',
    waiting: 'مستنية مراجعة',
    approved: 'اتراجعت',
    corrections: 'محتاجة تصحيح',
    reviewedBy: 'راجعها',
    on: 'في',
    open: 'افتح الحالة دي',
    unknown: 'حالة بدون كلام',
  },
};

const CASES_KEY = 'homzdoctor.cases.v2';
const lang = (document.documentElement.lang || 'en').startsWith('ar') ? 'ar' : 'en';
const t = T[lang];

const $ = (id) => document.getElementById(id);
const status = (message) => {
  const line = $('hd-live');
  if (line) line.textContent = message || '';
};

function deviceCases() {
  try {
    const raw = localStorage.getItem(CASES_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((row) => row && row.id) : [];
  } catch {
    return [];
  }
}

function rowFor(entry) {
  const li = document.createElement('li');
  li.className = 'hd-row';
  const head = document.createElement('p');
  head.className = 'hd-row-head';
  head.textContent = entry.headline || t.unknown;
  li.appendChild(head);
  const meta = document.createElement('p');
  meta.className = 'sub';
  // Each part is isolated so an Arabic line carrying a date and a Latin name does not reorder
  // them: without bdi the browser decides, and it decides differently in each direction.
  const part = (text) => {
    const el = document.createElement('bdi');
    el.textContent = text;
    return el;
  };
  const when = entry.created_at ? String(entry.created_at).slice(0, 10) : '';
  const state = t[entry.status] || entry.status || t.waiting;
  // One line: the date, then either who decided and when, or the state if nobody has yet.
  // "2026-12-20 · reviewed by Dr A. Hassan on 2026-12-21", not "reviewed · Reviewed by ...".
  const parts = [when];
  if (entry.reviewed_by) {
    parts.push(`${t.reviewedBy} ${entry.reviewed_by}${entry.reviewed_at ? ' ' + t.on + ' ' + String(entry.reviewed_at).slice(0, 10) : ''}`);
  } else if (state) {
    parts.push(state);
  }
  parts.filter(Boolean).forEach((text, index) => {
    if (index) meta.appendChild(document.createTextNode(' · '));
    meta.appendChild(part(text));
  });
  li.appendChild(meta);
  return li;
}

function renderList(target, rows, emptyText) {
  const list = $(target);
  if (!list) return;
  list.textContent = '';
  if (!rows.length) {
    const li = document.createElement('li');
    li.className = 'sub';
    li.textContent = emptyText;
    list.appendChild(li);
    return;
  }
  for (const row of rows) list.appendChild(rowFor(row));
}

function showDevice() {
  const rows = deviceCases();
  $('hd-device').hidden = false;
  renderList('hd-device-list', rows, t.emptyDevice);
  return rows;
}

async function boot() {
  let response = null;
  try {
    response = await fetch('/api/homz/case?mine=1', { credentials: 'same-origin', cache: 'no-store' });
  } catch {
    response = null;
  }

  if (!response) {
    $('hd-device-note').textContent = t.deviceOnly;
    showDevice();
    status(t.none);
    return;
  }
  if (response.status === 401) {
    $('hd-signed-out').hidden = false;
    showDevice();
    $('hd-device-note').textContent = t.deviceOnly;
    return;
  }
  if (!response.ok) {
    // A deployment that does not bind cases to accounts answers 404. That is not an error to the
    // person reading it: it means the list they have is the device's.
    $('hd-device-note').textContent = t.deviceOnly;
    showDevice();
    return;
  }

  let body = {};
  try { body = await response.json(); } catch { body = {}; }
  const cases = Array.isArray(body.cases) ? body.cases : [];
  $('hd-server').hidden = false;
  renderList('hd-mine', cases.map((record) => ({
    id: record.id,
    headline: record.intake && record.intake.main,
    created_at: record.created_at,
    status: record.status,
    reviewed_by: record.review && record.review.reviewer ? record.review.reviewer.name : '',
    reviewed_at: record.review ? record.review.at : '',
  })), t.emptyServer);

  // With cases on the account, the device list is only worth a sentence when it holds something;
  // when it is empty the list's own line says so and a second sentence would be noise.
  const rows = showDevice();
  $('hd-device-note').hidden = !rows.length;
  $('hd-device-note').textContent = rows.length ? t.deviceAndServer : '';
}

boot();
