// The two reference cards, built in one place so both pages can show them.
//
// The case app at /homzdoctor/app/ has its own story field and its own state; the one-field intake
// at /homzdoctor/ has neither, and it is the page a person actually lands on. It could not show
// either card, because the wiring lived inside app.js and app.js is not the script that page
// loads. A feature that exists and a page that cannot reach it is the same failure as a rule that
// matches and a phrasing that does not.
//
// So the markup and the matching live here, both pages call it, and the only thing each page
// supplies is its field, its language and whether the case is an emergency.

import { attribution, findLabels, findTopics, findTradeNames, label, loadLabels, loadTopics, loadTradeNames, topic } from './data-lookup.mjs';
import { arabicTopicCard, loadArabicTopics, matchArabicTopics } from './arabic-topics.mjs';
import { screen } from './redflags.mjs';
import { coverageLine } from '../../lib/homz/trade-coverage.mjs';

export function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export const HEADINGS = {
  topics: { en: 'What this might be', ar: 'ده ممكن يكون إيه' },
  labels: { en: 'What the label says', ar: 'الملصق بيقول إيه' },
  tradeNames: { en: 'Canadian product names', ar: 'أسماء المنتجات في كندا' },
};

/**
 * Whether the fixed warning table reads this sentence as an emergency.
 *
 * The card does not decide urgency; the table does, and both pages use the same one. The card
 * only needs to know so it can strip itself down and leave the banner as the loudest thing.
 */
export function screenForEmergency(text) {
  try {
    return screen(String(text || '')).level === 'emergency';
  } catch (error) {
    return false;
  }
}

export function unavailableHtml(lang) {
  const ar = lang === 'ar';
  return `<p class="sub">${esc(ar
    ? 'ملفات المراجع مش موجودة على النشر ده، فالصفحة ما بتعرضش شرح. ده مش نقص في حالتك.'
    : 'The reference files are not on this deployment, so the page shows no explanation. Nothing is missing from your case because of it.')}</p>`;
}

function shell(heading, items, footer) {
  return `<p class="hd-read-head">${esc(heading)}</p>
  <ul class="hd-read-list">${items}</ul>`
    + (footer ? `<p class="sub">${esc(footer)}</p>` : '');
}

/** The topics card for a sentence, in the page's language. '' when nothing matched. */
export async function topicsHtml(text, options = {}) {
  const lang = options.lang === 'ar' ? 'ar' : 'en';
  const heading = HEADINGS.topics[lang];
  const trimmed = String(text || '').trim();
  if (trimmed.length < 3) return { html: '' };
  if (lang === 'ar') {
    const loaded = await loadArabicTopics(options.path, options.fetchImpl);
    if (!loaded.ok) return { html: unavailableHtml(lang), unavailable: true };
    const cards = matchArabicTopics(loaded.payload, trimmed, { limit: 2 })
      .map((hit) => arabicTopicCard(hit.entry, { emergency: Boolean(options.emergency) }))
      .filter((card) => card && card.title);
    if (!cards.length) return { html: '' };
    const items = cards.map((card) => `<li><strong>${esc(card.title)}</strong></li>`
      + (card.line ? `<li class="sub">${esc(card.line)}</li>` : '')
      + (card.link ? `<li><a href="${esc(card.link)}" target="_blank" rel="noopener noreferrer">${esc(card.linkLabel)}</a></li>` : ''))
      .join('');
    const footer = cards.find((card) => card.footer);
    return { html: shell(heading, items, footer && footer.footer) };
  }
  const loaded = await loadTopics(options.fetchImpl);
  if (!loaded.ok) return { html: unavailableHtml(lang), unavailable: true };
  const hits = findTopics(loaded.payload, trimmed, 2).map(topic).filter((hit) => hit && hit.title);
  if (!hits.length) return { html: '' };
  const items = hits.map((hit) => `<li><a href="${esc(hit.url || '#')}" target="_blank" rel="noopener noreferrer">${esc(hit.title)}</a></li>`
    + `<li class="sub">${esc(hit.summary)}</li>`).join('');
  return {
    html: shell(heading, items, attribution(loaded.payload).line)
      + `<p class="sub">${esc(lang === 'ar'
        ? 'مواضيع MedlinePlus اللي عنوانها يبدأ بالكلام اللي كتبته. النص إنجليزي، وده مش تشخيص.'
        : 'MedlinePlus topics whose title starts with the words you wrote. The text is in English, and this is not a diagnosis.')}</p>`,
  };
}

/**
 * The Canadian card: the product names Health Canada's register lists for an
 * active ingredient.
 *
 * This is the one card that is not a quotation of prose. It says whose list it
 * is, when it was taken, and that a listed product is not a product on a shelf
 * near the reader. The licence line comes out of the file's own fields, the same
 * way the other two cards read theirs, so it cannot drift from the data.
 */
export async function tradeNamesHtml(text, options = {}) {
  const lang = options.lang === 'ar' ? 'ar' : 'en';
  const heading = HEADINGS.tradeNames[lang];
  const trimmed = String(text || '').trim();
  if (trimmed.length < 3) return { html: '' };
  const loaded = await loadTradeNames(options.fetchImpl);
  if (!loaded.ok) return { html: '' };
  const hits = findTradeNames(loaded.payload, trimmed, 2);
  if (!hits.length) return { html: '' };
  const items = hits.map((hit) => `<li><strong>${esc(hit.ingredient)}</strong>`
    + `<br><span class="sub">${esc(hit.names.join(' · '))}</span></li>`).join('');
  const note = lang === 'ar'
    ? 'دي أسماء المنتجات اللي هيلث كندا مسجّلة للمادة الفعّالة دي. مش توصية، ومش دليل إن المنتج موجود في صيدلية قريبة منك، وما فيش جرعة هنا.'
    : 'These are the product names Health Canada lists for that active ingredient. Not a recommendation, and not evidence that a product is on a shelf near you, and no dose is shown here.';
  /* Which countries this card can answer for, said on the card rather than only in a report. One
     country has a sourced list and four do not, and blank space reads as "no product is registered
     here" when it means nobody has read that register. */
  const coverage = coverageLine(lang);
  return {
    html: shell(heading, items, attribution(loaded.payload).line)
      + `<p class="sub">${esc(note)}</p>`
      + (coverage ? `<p class="sub coverage">${esc(coverage)}</p>` : ''),
  };
}

/** The medicine label card for a list of medicines. '' when nothing matched. */
export async function labelsHtml(text, options = {}) {
  const lang = options.lang === 'ar' ? 'ar' : 'en';
  const heading = HEADINGS.labels[lang];
  const trimmed = String(text || '').trim();
  if (trimmed.length < 3) return { html: '' };
  const canada = await tradeNamesHtml(trimmed, options);
  const loaded = await loadLabels(options.fetchImpl);
  if (!loaded.ok) return { html: canada.html || unavailableHtml(lang), unavailable: !canada.html };
  const hits = findLabels(loaded.payload, trimmed, 2).map(label).filter(Boolean);
  if (!hits.length) return { html: canada.html };
  const items = hits.map((hit) => {
    const head = [hit.brand, hit.generic && hit.generic !== hit.brand ? hit.generic : '', hit.manufacturer, hit.product].filter(Boolean);
    return `<li><strong>${esc(head[0] || '')}</strong>${head.slice(1).map((part) => ` <span class="sub">${esc(part)}</span>`).join('')}</li>`
      + (hit.indications ? `<li class="sub">${esc((lang === 'ar' ? 'الاستخدام: ' : 'Indications: ') + hit.indications)}</li>` : '')
      + (hit.warnings ? `<li class="sub">${esc((lang === 'ar' ? 'تحذيرات: ' : 'Warnings: ') + hit.warnings)}</li>` : '');
  }).join('');
  return {
    html: canada.html + shell(heading, items, attribution(loaded.payload).line)
      + `<p class="sub">${esc(lang === 'ar'
        ? 'ده نص الملصق نفسه من الشركة المصنعة، منقول زي ما هو. مش نصيحة ليك، وما فيش جرعة هنا: اسأل صيدلي أو الدكتور.'
        : 'The label text is the manufacturer\'s own, quoted. Not advice for you, and no dose is shown here: ask a pharmacist or the clinician.')}</p>`,
  };
}
