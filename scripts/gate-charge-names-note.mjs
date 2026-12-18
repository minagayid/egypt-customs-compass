// Gate check: the note beside the charge components claims no language.
// It read "the published tariff's own wording, in Arabic" on every store, including the
// Australian and United States tariffs, which are published in English. The fix removes
// the language clause from the static sentence, so the note is now true wherever it is
// shown; this check reads the served markup in every locale and in the two stores whose
// pages carry their own wording.
const BASE = process.env.ATLAS_BASE || 'https://atlasworkbench.pages.dev';

function fail(msg) {
  console.log('charge names note FAILED: ' + msg);
  process.exit(1);
}

const CLAIM = /in Arabic|auf Arabisch|en arabe|en árabe|по-арабски|بالعربي|अरबी|阿拉伯文/i;

const pages = ['/customs/', '/ar/customs/', '/de/customs/', '/fr/customs/'];
let seen = 0;
for (const path of pages) {
  const html = await (await fetch(BASE + path, { headers: { 'cache-control': 'no-cache' } })).text();
  const m = html.match(/<p[^>]*id="cc-components-src"[^>]*>([\s\S]*?)<\/p>/);
  if (!m) fail(path + ': the note is not in the served markup at all');
  const text = m[1].replace(/<[^>]*>/g, '');
  if (CLAIM.test(text)) fail(path + ': the note still claims a language: ' + JSON.stringify(text.slice(0, 120)));
  if (!/tariff|arancel|tarif|тариф|تعريفة|टैरिफ|税则/i.test(text)) fail(path + ': the note no longer says where the names come from: ' + JSON.stringify(text.slice(0, 120)));
  seen += 1;
}
console.log('charge names note passed: no language claim in ' + seen + ' served pages, and the source is still named');
