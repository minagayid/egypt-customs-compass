#!/usr/bin/env node
/* Is the page you are reading the build that is actually deployed?
 *
 * Every asset URL in a served page carries the build hash (`/site/innovator.js?v=5da7a416`),
 * so a stale page is a whole previous build rather than a new page with old scripts. That
 * makes it detectable in one line, and this is that line as a command.
 *
 * Why it matters: on 23 December 2026, two minutes after a deploy, the page came back as the
 * previous build and a read-back recorded from it would have said a fixed thing was broken.
 * The rule this script exists for: never record a read-back from a page whose asset version
 * is not the build in /version.json.
 *
 *   node scripts/verify-served-build.mjs
 *   node scripts/verify-served-build.mjs https://atlasworkbench.pages.dev/innovator/
 *
 * Exit 0 when the page and the deployment agree, 1 when they do not, 2 when it could not tell.
 */
const base = 'https://atlasworkbench.pages.dev';
const page = process.argv[2] || base + '/innovator/';

const get = async (url) => {
  const r = await fetch(url, { headers: { 'cache-control': 'no-cache' } });
  if (!r.ok) throw new Error(url + ' answered ' + r.status);
  return r.text();
};

const main = async () => {
  let version, html;
  try {
    version = JSON.parse(await get(base + '/version.json'));
    html = await get(page);
  } catch (e) {
    console.error('could not read the served site: ' + e.message);
    process.exit(2);
  }
  const build = String(version.build || '');
  const commit = String(version.commit || '');
  const all = [...html.matchAll(/\/site\/[a-z0-9.-]+\.(?:js|css)\?v=([a-f0-9]+)/g)].map((m) => m[1]);
  const seen = [...new Set(all)];
  if (!seen.length) {
    console.error('the page carries no versioned asset, so this cannot be checked: ' + page);
    process.exit(2);
  }
  const stale = seen.filter((v) => v !== build);
  if (stale.length) {
    console.error('STALE: the page is build ' + stale.join(', ') + ' and the deployment is ' + build + ' (' + commit.slice(0, 7) + ').');
    console.error('Reload the page before recording anything from it. Do not report the site as broken or fixed from this copy.');
    process.exit(1);
  }
  console.log('served build ' + build + ' (' + commit.slice(0, 7) + '): the page and its assets agree, ' + all.length + ' asset URLs checked, all on that build, on ' + page);
};

main();
