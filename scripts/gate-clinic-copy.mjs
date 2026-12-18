// Gate check: the served HomzDoctor clinic page does not promise storage this
// deployment does not do. /api/homz/health is the authority on what it keeps.
const BASE = process.env.ATLAS_BASE || 'https://atlasworkbench.pages.dev';

function fail(msg) {
  console.log('clinic copy FAILED: ' + msg);
  process.exit(1);
}

const health = await (await fetch(BASE + '/api/homz/health', { headers: { 'cache-control': 'no-cache' } })).json();
for (const path of ['/homzdoctor/clinic/', '/ar/homzdoctor/clinic/']) {
  const html = await (await fetch(BASE + path, { headers: { 'cache-control': 'no-cache' } })).text();
  const text = html.replace(/<[^>]*>/g, ' ');
  const claims = /(kept on the server for 120 days|بتتحفظ على السيرفر ١٢٠ يوم)/.test(text);
  const qualified = /(On a clinic deployment|على نسخة العيادة)/.test(text);
  if (claims && !qualified) fail(path + ' promises storage without saying which deployment it describes');
  if (!/keeps none|مش بتحتفظ بحاجة|does not keep/.test(text) && health.keeps_cases === false) {
    fail(path + ' does not say this deployment keeps nothing while health says keeps_cases=false');
  }
}
console.log('clinic copy passed: both clinic pages name the deployment they describe, health keeps_cases=' + health.keeps_cases);
