const state = { topics: [], labels: [], meta: {} };

async function load() {
  const [t, d] = await Promise.all([
    fetch('./medlineplus.json').then(r => r.json()),
    fetch('./drugs.json').then(r => r.json())
  ]);
  state.topics = t.topics || [];
  state.labels = d.labels || [];
  state.meta = { t, d };
  document.getElementById('credit').textContent =
    `${t.source} (${t.licence}, retrieved ${t.retrieved}, ${t.count} topics) · ` +
    `${d.source} (${d.licence}, retrieved ${d.retrieved}, ${d.count} labels). ` +
    `Neither source is a diagnosis or a prescription.`;
}

const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function render(q) {
  const out = document.getElementById('out');
  const needle = q.trim().toLowerCase();
  if (needle.length < 2) { out.innerHTML = '<p class="empty">Type at least two letters.</p>'; return; }

  const conds = state.topics
    .filter(t => t.t.toLowerCase().startsWith(needle) || (t.a || []).some(a => a.toLowerCase().startsWith(needle)))
    .slice(0, 4);
  const drugs = state.labels
    .filter(l => (l.b || '').toLowerCase().startsWith(needle) || (l.g || '').toLowerCase().startsWith(needle))
    .slice(0, 4);

  if (!conds.length && !drugs.length) {
    out.innerHTML = `<p class="empty">Nothing in the open reference matches “${esc(q)}”. This page holds MedlinePlus conditions and openFDA labels only.</p>`;
    return;
  }

  const parts = [];
  for (const t of conds) {
    parts.push(`<div class="result"><h2>${esc(t.t)}</h2>
      <div class="meta">Condition · MedlinePlus${(t.a && t.a.length) ? ' · also called ' + esc(t.a.join(', ')) : ''}</div>
      <p>${esc(t.s)}</p>
      <div class="meta"><a href="${esc(t.u)}" rel="noopener">Read the full topic on MedlinePlus ↗</a></div></div>`);
  }
  for (const l of drugs) {
    parts.push(`<div class="result"><h2>${esc(l.b || l.g)}${l.b && l.g ? ' <span class="meta">(' + esc(l.g) + ')</span>' : ''}</h2>
      <div class="meta">Medicine · openFDA label${l.m ? ' · ' + esc(l.m) : ''}${l.p ? ' · ' + esc(l.p) : ''}</div>
      ${l.i ? '<p><strong>Indications.</strong> ' + esc(l.i) + '</p>' : ''}
      ${l.d ? '<p><strong>Dosage.</strong> ' + esc(l.d) + '</p>' : ''}
      ${l.w ? '<p><strong>Warnings.</strong> ' + esc(l.w) + '</p>' : ''}
      <div class="meta">Read from the label as published; not a prescription.</div></div>`);
  }
  out.innerHTML = parts.join('');
}

const input = document.getElementById('q');
input.addEventListener('input', () => render(input.value));

load().then(() => render(input.value)).catch(err => {
  document.getElementById('out').innerHTML = '<p class="empty">The reference files did not load.</p>';
  document.getElementById('credit').textContent = String(err);
});
