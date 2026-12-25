// Where the install page's "Open project" button sends the reader.
//
// The install page is the one place a reader arrives already in their language, so the button has
// to keep it. It used to point at /<slug>/demo/?lang=<code>, which 301s to the English landing and
// ignores the parameter: a reader who installed from the German page opened an English tool, on a
// site that does the languages properly. Innovator's Hindi and Simplified Chinese have no
// translated tool, so their target is the notice page, which says so rather than switching
// silently into English.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const root = new URL('..', import.meta.url).pathname;

function destinations() {
  const script = `
import importlib.util, json
spec = importlib.util.spec_from_file_location('bi', 'scripts/build-install.py')
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
out = {}
for slug, (product, _f, _c) in m.APPS.items():
    for lang in ('en', 'ar', 'de', 'es', 'fr', 'hi', 'ru', 'zh-hans'):
        out[slug + ':' + lang] = {
            'target': m.destination(slug, lang),
            'title': m.install_title(slug, lang, product),
            'desc': m.install_desc(slug, lang, product),
            'product_title': product + ' \u00b7 Atlas Workbench',
        }
print(json.dumps(out))
`;
  return JSON.parse(execFileSync('python3', ['-c', script], { cwd: root, encoding: 'utf8' }));
}

test('no install page sends the reader through the language-ignoring demo redirect', () => {
  for (const [key, row] of Object.entries(destinations())) {
    assert.doesNotMatch(row.target, /demo\/\?lang=/, key + ' still uses the redirect that drops the language');
  }
});

test('an install page can be told apart from the product page in a browser tab', () => {
  for (const [key, row] of Object.entries(destinations())) {
    assert.ok(row.title && row.title.trim(), key + ' has no title');
    assert.notEqual(row.title, row.product_title,
      key + ': the install tab still carries the product page title');
    assert.ok(row.desc && row.desc.trim().length > 8, key + ' has no description');
  }
});

test('Customs ships its own strings in all eight languages, copied not invented', () => {
  const all = destinations();
  const en = all['customs:en'];
  assert.equal(en.title, 'Install Customs Compass \u00b7 Atlas Workbench');
  assert.equal(all['customs:de'].title, 'Zollkompass installieren \u00b7 Atlas Workbench');
  assert.match(all['customs:ar'].title, /\u0628\u0648\u0635\u0644\u0629 \u0627\u0644\u062c\u0645\u0627\u0631\u0643/);
  for (const lang of ['en', 'ar', 'de', 'es', 'fr', 'hi', 'ru', 'zh-hans']) {
    const row = all['customs:' + lang];
    assert.match(row.title, /Atlas Workbench$/, 'customs ' + lang + ' title names the workbench');
    assert.ok(row.desc.length > 30, 'customs ' + lang + ' description is a sentence');
  }
});

test('the localized tool is the target, and the notice page where a language has none', () => {
  const all = destinations();
  for (const lang of ['en', 'ar', 'de', 'es', 'fr', 'hi', 'ru', 'zh-hans']) {
    const prefix = lang === 'en' ? '' : '/' + lang;
    assert.equal(all['innovator:' + lang].target, prefix + '/innovator/', 'innovator ' + lang);
    assert.equal(all['homzdoctor:' + lang].target, prefix + '/homzdoctor/', 'homzdoctor ' + lang);
    assert.equal(all['genopedia:' + lang].target, prefix + '/genopedia/', 'genopedia ' + lang);
  }
  // Hindi and Simplified Chinese serve a notice page for Innovator; the notice lives at the same
  // address, so the reader is told the tool is not translated instead of landing in English.
  assert.equal(all['innovator:hi'].target, '/hi/innovator/');
  assert.equal(all['innovator:zh-hans'].target, '/zh-hans/innovator/');
});

test('the routes that were already right are untouched', () => {
  const all = destinations();
  assert.equal(all['procad:de'].target, '/de/procad/scan/');
  assert.equal(all['procad:en'].target, '/procad/scan/');
  assert.equal(all['customs:ar'].target, '/customs/');
  assert.equal(all['customs:de'].target, '/customs/demo/de/');
  assert.equal(all['dentaloop:ar'].target, '/ar/dentaloop/lab/');
  // GenoPedia stays on the site now: the structure viewer it used to open is a different tool
  // with no way back, so the button opens GenoPedia's own page.
  assert.equal(all['genopedia:de'].target, '/de/genopedia/');
  assert.equal(all['genopedia:en'].target, '/genopedia/');
});

/* What the installed icon opens.
 *
 * Every project's manifest had id and start_url set to the install route, so a person installed
 * the app, tapped the icon, and landed on the page that installed it instead of the tool. The
 * manifest is per language because the tool's address is per language. */
function manifests() {
  const script = `
import importlib.util, json
spec = importlib.util.spec_from_file_location('bi', 'scripts/build-install.py')
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
icons = [{"src": "/install/icons/x-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any"}]
out = {}
for slug, (title, _f, color) in m.APPS.items():
    for lang in ('en', 'ar', 'de', 'es', 'fr', 'hi', 'ru', 'zh-hans'):
        out[slug + ':' + lang] = m.manifest_for(slug, lang, title, color, icons)
print(json.dumps(out))
`;
  return JSON.parse(execFileSync('python3', ['-c', script], { cwd: root, encoding: 'utf8' }));
}

test('an installed app opens the tool, not the install sheet, in its own language', () => {
  const all = manifests();
  const tool = {
    innovator: '/innovator/', genopedia: '/genopedia/', customs: '/customs/',
    procad: '/procad/', homzdoctor: '/homzdoctor/', dentaloop: '/dentaloop/',
  };
  for (const slug of Object.keys(tool)) {
    for (const lang of ['en', 'ar', 'de', 'es', 'fr', 'hi', 'ru', 'zh-hans']) {
      const row = all[slug + ':' + lang];
      assert.ok(row, slug + ' ' + lang + ' has no manifest');
      assert.doesNotMatch(row.start_url, /^\/install\//,
        slug + ' ' + lang + ': the icon opens the install sheet');
      assert.equal(row.id, '/install/' + slug + '/', 'the install identity stays stable across languages');
      // Customs keeps its own address shape (/customs/ for Arabic, /customs/demo/<lang>/ for the
      // rest), which is its decision and not this test's business: what matters here is that no
      // target is the install sheet.
      const customs = slug === 'customs';
      if (lang !== 'en' && !customs && !row.start_url.startsWith('http')) {
        assert.ok(row.start_url.startsWith('/' + lang + '/'),
          slug + ' ' + lang + ': the icon opens ' + row.start_url + ', not a ' + lang + ' page');
      }
      if (lang === 'en' && !row.start_url.startsWith('http')) {
        assert.ok(row.start_url.startsWith('/' + slug + '/') || row.start_url === '/customs/',
          slug + ' en: the icon opens ' + row.start_url);
      }
    }
  }
  assert.equal(all['homzdoctor:en'].start_url, '/homzdoctor/');
  assert.equal(all['homzdoctor:de'].start_url, '/de/homzdoctor/');
  assert.equal(all['procad:de'].start_url, '/de/procad/scan/');
});

test('the install page links the manifest for the language it is written in', () => {
  const src = readFileSync(new URL('../scripts/build-install.py', import.meta.url), 'utf8');
  assert.match(src, /manifest_name = 'app\.webmanifest' if lang == 'en' else 'app-' \+ lang \+ '\.webmanifest'/,
    'the page must link its own language manifest');
  assert.match(src, /rel="manifest" href="\/install\/\{slug\}\/\{manifest_name\}"/);
});
