// The public HomzDoctor page and the header chip, in every language the site is built in.
//
// Two defects from a French walk of the served page: the chip beside a French nav read "Your
// account", and the search frame called itself a research demonstration. Mina's rule (25 December)
// is that the projects are in production, so a page describing itself as a demo or a trial is a
// defect - with one exception that has to survive: a page that stores nothing says exactly that.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
// The strings come from the module the build uses, not from a copy of it.
const PUBLIC_DEMO = JSON.parse(execFileSync('python3', ['-c',
  'import json, sys; sys.path.insert(0, "scripts"); import atlas_homz_demo_copy as m; print(json.dumps(m.PUBLIC_DEMO, ensure_ascii=False))',
], { cwd: root, encoding: 'utf8' }));

test('the public search frame says what it does, not that it is a demonstration', () => {
  const TRIAL = /demo|démonstration|demostraci|демонстрац|डेमो|演示|تجريب/i;
  const KEEPS_NOTHING = {
    en: /keeps no record/i,
    ar: /مش بيحتفظ بأي سجل/,
    es: /no guarda ningún registro/i,
    de: /speichert nichts/i,
    fr: /ne conserve aucun dossier/i,
    ru: /не ведёт записей/i,
    hi: /कोई रिकॉर्ड नहीं रखती/,
    'zh-hans': /不保留任何记录/,
  };
  for (const [code, parts] of Object.entries(PUBLIC_DEMO)) {
    const all = parts.join(' ');
    assert.doesNotMatch(all, TRIAL, `${code}: still framed as a demonstration`);
    assert.match(all, KEEPS_NOTHING[code], `${code}: does not say plainly that it keeps nothing`);
    assert.ok(parts[0] && parts[0].length < 40, `${code}: the frame has no short heading`);
  }
  assert.equal(Object.keys(PUBLIC_DEMO).length, 8, 'a language lost its copy');
});

test('the header chip is in the page\'s own language, signed in or not', () => {
  const JS = readFileSync(new URL('../atlas-pages/signin.js', import.meta.url), 'utf8');
  for (const code of ['en', 'ar', 'es', 'de', 'fr', 'ru', 'hi', 'zh-hans']) {
    assert.match(JS, new RegExp(`['"]?${code === 'zh-hans' ? "'zh-hans'" : code}['"]?:\\s*'`),
      `the signed-in label is missing for ${code}`);
  }
  assert.doesNotMatch(JS, /'حسابك' : 'Your account'/, 'the two-language label is back');
  // And the DentaLoop tree's own chip takes the same labels rather than writing its own.
  const BUILD = readFileSync(new URL('../scripts/build-atlas.py', import.meta.url), 'utf8');
  assert.match(BUILD, /SIGNIN_LABEL\.get/, 'the DentaLoop chip writes its own sign-in label again');
});

test('no build source still calls the HomzDoctor page a demonstration', () => {
  /* The table test above passed while the served French page still said "Démonstration", because
     that word came from a different file: the form note in atlas_fr.py and its five siblings. This
     sweep reads those notes where they live, so the next one cannot hide in a file the table does
     not know about. It is scoped to the HomzDoctor form notes on purpose: the homepage lede calls
     the five browser tools "demonstrations" in six languages too, and that is a separate finding
     reported to the parent rather than quietly reworded here. */
  const dir = join(root, 'scripts');
  const TRIAL = /démonstration|demostraci|demonstration|демонстрац|प्रदर्शन|演示|تجريب/i;
  // The note itself, in each language it is written: "this form stays in this browser" ...
  const FORM_NOTE = /formulaire|Formular|formulario|форма|फ़ॉर्म|表单|form stays|draft you typed/i;
  const files = readdirSync(dir).filter((f) => f.endsWith('.py') && !f.startsWith('_'));
  const offenders = [];
  for (const file of files) {
    const text = readFileSync(join(dir, file), 'utf8');
    for (const line of text.split('\n')) {
      if (!TRIAL.test(line) || !FORM_NOTE.test(line)) continue;
      offenders.push(`${file}: ${line.trim().slice(0, 90)}`);
    }
  }
  assert.deepEqual(offenders, [], 'a HomzDoctor form note still frames the page as a demonstration');
});
