// The credential screen is a template and a script that have to agree: the script looks up
// elements by id, and the template has to have them. This is the guard against a rename on
// one side leaving a dead form on the other, plus the statements the page must make.
//
// It renders the page rather than reading the template's source. The earlier version matched
// strings inside scripts/account_pages.py and scripts/build-atlas-pages.py, which meant a
// correct change to how the page is assembled - a rename of a local, a reordered block, a
// template built in a loop - failed a test that was not about behaviour. Rendering the page
// asks the question the test actually cares about: does the screen a person gets have the
// fields the script reaches for, say what it holds, and stay out of search.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const JS = readFileSync(new URL('../atlas-pages/account.js', import.meta.url), 'utf8');

const SITES = ['innovator', 'genopedia', 'customs', 'procad', 'homzdoctor', 'dentaloop'];

/* Every credential screen, in both languages it is written in, rendered by the module that
   builds them. One python call, so the test does not pay for six imports. */
function renderedPages() {
  const script = `
import importlib.util, json, sys
spec = importlib.util.spec_from_file_location('account_pages', 'scripts/account_pages.py')
m = importlib.util.module_from_spec(spec)
sys.path.insert(0, 'scripts')
spec.loader.exec_module(m)
out = {}
for site in ${JSON.stringify(SITES)}:
    for lang in ('en', 'ar'):
        out[site + ':' + lang] = m.account_body(lang, site, 'Atlas Workbench', '/' + ('' if lang == 'en' else lang + '/') + site + '/account/')
print(json.dumps(out))
`;
  return JSON.parse(execFileSync('python3', ['-c', script], { cwd: root, encoding: 'utf8' }));
}

/* The login-record sentence is the same on all six screens; the list of what is never held is not,
   because each project handles different things. A customs visitor told about patient records is
   reading a sentence copied from another project. */
const ITEMS = {
  innovator: { en: /It holds no searches, no dossiers and no saved results\./, ar: /ومش بيحتفظ بعمليات بحث، ولا ملفات، ولا نتايج محفوظة\./ },
  genopedia: { en: /It holds no searches and no saved results\./, ar: /ومش بيحتفظ بعمليات بحث، ولا نتايج محفوظة\./ },
  customs: { en: /It holds no trade documents, no product links and no saved worksheets\./, ar: /ومش بيحتفظ بمستندات جمركية، ولا لينكات منتجات، ولا ورقات عمل محفوظة\./ },
  procad: { en: /It holds no scans, no radiographs and no saved measurements\./, ar: /ومش بيحتفظ بسكانات، ولا أشعة، ولا قياسات محفوظة\./ },
  homzdoctor: { en: /It holds no cases, no photographs, no symptoms and no test results\./, ar: /ومش بيحتفظ بحالات، ولا صور، ولا أعراض، ولا نتايج تحاليل\./ },
  dentaloop: { en: /It holds no scans, no cases and no lab orders\./, ar: /ومش بيحتفظ بسكانات، ولا حالات، ولا أوامر معمل\./ },
};

const PAGES = renderedPages();

test('every id the script reaches for exists on the rendered screen', () => {
  const ids = [...new Set([...JS.matchAll(/\$\('([a-z-]+)'\)/g)].map((m) => m[1]))];
  assert.ok(ids.length >= 8, 'the script looks up its fields by id');
  // Only the sites with two sides ask which side the account is for, and only HomzDoctor asks
  // for a licence. Those ids are legitimately absent from the other screens.
  const onlyOn = {
    'up-role': ['dentaloop', 'homzdoctor'],
    'up-licence': ['homzdoctor'],
    'up-licence-no': ['homzdoctor'],
    'up-licence-country': ['homzdoctor'],
  };
  for (const [key, html] of Object.entries(PAGES)) {
    const site = key.split(':')[0];
    for (const id of ids) {
      if (onlyOn[id] && !onlyOn[id].includes(site)) continue;
      assert.match(html, new RegExp(`id="${id}"`), `${key} is missing #${id}`);
    }
  }
});

test('a customs screen does not talk about patient records, and a clinical one does', () => {
  const all = renderedPages();
  assert.doesNotMatch(all['customs:en'], /patient records/i, 'customs is not a clinical site');
  assert.doesNotMatch(all['customs:ar'], /سجلات مرضى/, 'customs is not a clinical site, in Arabic either');
  assert.match(all['homzdoctor:en'], /no cases, no photographs, no symptoms and no test results/);
});

/* The legacy account screen and separate verified entry points may share an email address,
   but a credential or session is not proof of access to a different project. Do not promise
   cross-project sign-in or imply that another project's credentials automatically transfer. */
test('every account screen explains the project-specific access boundary without promising cross-project sign-in', () => {
  for (const [key, html] of Object.entries(PAGES)) {
    const lang = key.split(':')[1];
    if (lang === 'en') {
      assert.match(html, /Use the sign-in for this project\. An account or session from another Atlas project does not guarantee access here\./, key);
      assert.match(html, /Sign-in and permissions are checked for this project\. To use another Atlas project, open its account page and follow its sign-in and access requirements\./, key);
      assert.doesNotMatch(html, /One account signs you in on all six Atlas sites|The same account works on every Atlas project|Nothing has to be switched on for you/, key);
    } else {
      assert.match(html, /استخدم تسجيل الدخول الخاص بالمشروع ده\. وجود حساب أو جلسة في مشروع تاني من أطلس مش معناه إن ليك دخول هنا\./, key);
      assert.match(html, /الدخول والصلاحيات بيتحددوا لكل مشروع\. لو عايز تستخدم مشروع تاني من أطلس، افتح صفحة الحساب بتاعته واتبع شروط الدخول والوصول هناك\./, key);
      assert.doesNotMatch(html, /حساب واحد بيفتح لك المواقع الستة كلها|نفس الحساب شغال في كل مشاريع أطلس|مفيش حاجة محتاجة تتفعّل لك مشروع مشروع/, key);
    }
  }
});

test('a signed-in account this site has not added is told so, and how to add it', () => {
  const pages = renderedPages();
  for (const key of Object.keys(pages)) {
    const lang = key.split(':')[1];
    const html = pages[key];
    if (lang === 'en') assert.match(html, /this site has not added your account yet/, `${key}: no sentence for an account this site has not added`);
    if (lang === 'ar') assert.match(html, /الموقع ده لسه مضافش حسابك/, `${key}: no Arabic sentence for an account this site has not added`);
  }
  const script = readFileSync(new URL('../atlas-pages/account.js', import.meta.url), 'utf8');
  assert.match(script, /data\.member === false/, 'the card never asks whether this site has added the account');
  assert.match(script, /S\.not_member/, 'the card has no sentence for it');
  /* The way in is the side the person chooses, not a Google account: password sign-in is enough to
   * be here, and the choice is what adds the site. A sentence that named Google would have made a
   * Google account a requirement the product does not have. */
  assert.doesNotMatch(script, /googleSlot\.hidden = false/, 'the card offers Google as the way to join');
  assert.match(script, /data\.role \? cfg\.roles\.some\(function \(o\) \{ return o\.value === data\.role; \}\) : true/, 'an account with no side is not offered the choice that adds it');
});

test('the screen says what the account holds and what it never holds, in both languages', () => {
  for (const site of SITES) {
    for (const [key, html] of Object.entries(PAGES).filter(([k]) => k.startsWith(site + ':'))) {
      const lang = key.split(':')[1];
      if (lang === 'en') {
        assert.match(html, /The account store holds the login record: your email, your name, and when you signed in\./, `${key}: the login record leads`);
        assert.match(html, ITEMS[site].en, `${key}: the never-holds list names what this project handles`);
        assert.match(html, /Your email, your name, and your organisation/, `${key}: what the account is`);
        assert.match(html, /Sign-in and permissions are checked for this project/, `${key}: the scope statement`);
      } else {
        assert.match(html, /مخزن الحساب بيحتفظ بسجل الدخول/, `${key}: the login record leads, in Arabic too`);
        assert.match(html, ITEMS[site].ar, `${key}: the Arabic never-holds list names what this project handles`);
        assert.match(html, /الدخول والصلاحيات بيتحددوا لكل مشروع/, `${key}: the Arabic scope statement`);
      }
    }
  }
});

test('all six sites have a purpose line in both languages, on the page', () => {
  const english = new Map();
  for (const site of SITES) {
    const en = PAGES[site + ':en'];
    const ar = PAGES[site + ':ar'];
    assert.ok(en.includes('Sign in') || en.includes('Create account'), `${site}: no English screen`);
    assert.ok(/[\u0600-\u06ff]/.test(ar), `${site}: the Arabic screen carries no Arabic`);
    assert.ok(en.length > 500, `${site}: the English screen is too thin to be a credential page`);
    english.set(site, en);
  }
  // Each site's screen carries its own purpose line, so no two of them read the same.
  assert.equal(new Set(english.values()).size, SITES.length, 'two sites render the same credential screen');
});

test('the generator makes every credential screen noindex, in English and Arabic only', () => {
  /* This one stays a check on the generator, and it is the only one here that does: noindex is
     a property of the page shell the generator wraps the body in, so it exists nowhere in the
     rendered body this file can call. It asserts the call that decides it, not the shape of the
     code around it. */
  const GEN = readFileSync(new URL('../scripts/build-atlas-pages.py', import.meta.url), 'utf8');
  const calls = [...GEN.matchAll(/account_body\([^)]*\)/g)].length;
  assert.ok(calls >= 1, 'the generator no longer builds credential screens');
  assert.match(GEN, /noindex=True, langs=\('en', 'ar'\)/,
    'the credential screens are noindex and switch only between the two languages they are written in');
});

test('the account script posts to the two endpoints that exist as routes', () => {
  for (const endpoint of ['/api/auth/signin', '/api/auth/signup']) {
    assert.ok(JS.includes(`'${endpoint}'`), `the script does not post to ${endpoint}`);
    const route = join(root, 'functions', endpoint.replace(/^\//, '') + '.js');
    assert.ok(existsSync(route), `${endpoint} has no route at ${route}`);
  }
  assert.match(JS, /credentials: 'same-origin'/);
});

test('the password floor a screen asks for is the floor its script enforces', () => {
  /* The label, the input's minlength and the config the script reads all have to say the same
     number, and the script has to read it rather than carry its own: it carried a 10, so a higher
     label would have been a promise the field contradicted. */
  for (const site of SITES) {
    const min = 12;
    for (const lang of ['en', 'ar']) {
      const html = PAGES[site + ':' + lang];
      /* Latin digits in both languages. The field's minlength is Latin, the digits a person types are
         Latin, and the digits gate refuses a page whose prose and controls disagree - so the label
         shows the same number the field enforces, spelled the same way, in Arabic too. */
      const shown = String(min);
      assert.match(html, new RegExp(`\\(${shown}\\+\\)`), `${site}:${lang} does not show the floor`);
      assert.equal((html.match(new RegExp(`minlength="${min}"`, 'g')) || []).length, 2,
        `${site}:${lang} does not put the floor on both password fields`);
      const cfg = html.match(/pass_min&quot;: *(\d+)/);
      assert.ok(cfg, `${site}:${lang} does not send the floor to the script`);
      assert.equal(Number(cfg[1]), min, `${site}:${lang} sends a different floor`);
    }
  }
  assert.match(JS, /var minPass = Number\(cfg\.pass_min\)/, 'the script carries its own floor again');
  assert.doesNotMatch(JS, /password\.length < 1\d/, 'the script still holds a typed-in floor');
});

test('no credential screen opens by saying what the account does not hold', () => {
  // "This account does not store dental cases or lab orders" was the first line a DentaLoop
  // visitor read, above the paragraph that says it properly. The purpose line says what the
  // account is for; the never-holds list, further down the page, says what it never holds.
  for (const lang of ['en', 'ar']) {
    const html = PAGES['dentaloop:' + lang];
    assert.doesNotMatch(html, /does not store dental cases or lab orders/i, 'the old flat line is back');
    assert.doesNotMatch(html, /ما بيخزنش حالات أسنان/, 'the old flat line is back, in Arabic');
    assert.match(html, /class="acc-purpose"/, 'the screen has no purpose line');
  }
  assert.match(PAGES['dentaloop:en'], /Sign in to send a case to a lab, or to receive the cases sent to yours\./);
});

test('the HomzDoctor screen says what the page is for, in both languages', () => {
  /* It described the deployment ("for this pilot") rather than the reader's task, and the page a
     visitor meets first said what it was not. The purpose line names the two people who use it and
     what each is there to do. */
  const EN = 'Sign in to file a case in your own record, or to review the cases sent to you.';
  const AR = 'ادخل عشان تسجّل حالتك في سجلك، أو تراجع الحالات اللي اتبعتتلك.';
  assert.ok(PAGES['homzdoctor:en'].includes(EN), 'the English purpose line is not the approved one');
  assert.ok(PAGES['homzdoctor:ar'].includes(AR), 'the Arabic purpose line is not the approved one');
  for (const lang of ['en', 'ar']) {
    /* The purpose line carries data-when="out": it is a sentence about signing in, and the
       page hides it once someone is signed in (tests/atlas-account-states.test.mjs reads that). */
    const purpose = PAGES['homzdoctor:' + lang].match(/<p class="acc-purpose"[^>]*>([^<]*)<\/p>/);
    assert.ok(purpose, `homzdoctor:${lang} has no purpose line`);
    assert.doesNotMatch(purpose[1], /\bpilot\b|\bnot\b|\bمش\b|\bبايلوت\b/i, `homzdoctor:${lang} still talks about the deployment or what the page is not`);
  }
});

/* The sign-up side is a choice, not a default. Before this, the browser selected the first option of
   the role select, so a lab that never touched the field created a clinic account - under a sentence
   saying the choice cannot be changed afterwards. The walk lane found it on the served page on
   25 December; this asks the same question of the rendered screen. */
test('a site with two sides starts the sign-up with neither of them chosen', () => {
  for (const site of ['dentaloop', 'homzdoctor']) {
    for (const lang of ['en', 'ar']) {
      const page = PAGES[`${site}:${lang}`];
      const select = page.match(/<select id="up-role"[^>]*>([\s\S]*?)<\/select>/);
      assert.ok(select, `${site}:${lang} must have the role select`);
      const options = [...select[1].matchAll(/<option value="([^"]*)"([^>]*)>([^<]*)<\/option>/g)];
      assert.equal(options.length, 3, `${site}:${lang} has a placeholder and two sides`);
      assert.equal(options[0][1], '', `${site}:${lang} starts with the empty value`);
      assert.match(options[0][2], /selected/, `${site}:${lang} starts with the placeholder selected`);
      assert.ok(options[0][3].trim().length > 2, `${site}:${lang} placeholder has words, not a bare dash`);
      for (const option of options.slice(1)) {
        assert.doesNotMatch(option[2], /selected/, `${site}:${lang} must not pre-choose ${option[1]}`);
      }
    }
  }
});
