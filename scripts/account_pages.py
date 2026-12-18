# The credential screens: one account per person, one membership per site.
#
# The body only. The shell, the navigation and the language switch come from the site's own
# chrome() so the page looks like the site it belongs to rather than like a form bolted on.

COPY = {
  'en': {
    'eyebrow': 'account',
    'in_h': 'Sign in',
    'up_h': 'Create account',
    'h1': 'Your {site} account',
    'in_email': 'Email',
    'in_pass': 'Password',
    'in_go': 'Sign in',
    'up_name': 'Name',
    'up_org': 'Organisation (optional)',
    'up_go': 'Create the account',
    'no_account': 'No account yet?',
    'have_account': 'Already have one?',
    'switch_up': 'Create one',
    'switch_in': 'Sign in',
    'holds_h': 'What the account holds',
    'holds': ['Your email, your name, and your organisation if you give one.',
              'What you did here: that you ran a search, made an estimate, opened a record.',
              'When you signed in, so you can sign out everywhere if you ever need to.'],
    'never_h': 'What it never holds',
    'never': 'No patient records, no scans, no symptoms, no test results. This site does not accept them.',
    'separate': 'Signing in here signs you in to this site only. The other Atlas sites have their own.',
    'fine': 'One account works on every Atlas site; each site is joined separately, with the same password.',
    'err_generic': 'That did not work. Check the details and try again.',
    'err_password': 'Use at least 10 characters for the password.',
    'err_email': 'Enter an email address.',
    'working': 'Working...',
    'reset_h': 'Set a new password',
    'reset_note': 'This link was issued for one account. It works once, expires thirty minutes after it was made, and signs the account out everywhere.',
    'reset_go': 'Set the password',
    'reset_done': 'Password set. Sign in with the new one.',
  },
  'ar': {
    'eyebrow': 'الحساب',
    'in_h': 'تسجيل الدخول',
    'up_h': 'اعمل حساب',
    'h1': 'حسابك على {site}',
    'in_email': 'الإيميل',
    'in_pass': 'الباسورد',
    'in_go': 'ادخل',
    'up_name': 'الاسم',
    'up_org': 'الجهة (اختياري)',
    'up_go': 'اعمل الحساب',
    'no_account': 'مفيش حساب؟',
    'have_account': 'عندك حساب؟',
    'switch_up': 'اعمل واحد',
    'switch_in': 'ادخل',
    'holds_h': 'الحساب بيحتفظ بإيه',
    'holds': ['إيميلك، اسمك، والجهة لو كتبتها.',
              'اللي عملته هنا: إنك عملت بحث، أو حسبت تقدير، أو فتحت سجل.',
              'وقت تسجيل الدخول، عشان تقدر تخرج من كل الأجهزة لو احتجت.'],
    'never_h': 'ومش بيحتفظ بإيه',
    'never': 'مفيش سجلات مرضى، ولا سكانات، ولا أعراض، ولا نتايج تحاليل. الموقع ده مش بيقبلها.',
    'separate': 'تسجيل الدخول هنا بيفتح الموقع ده بس. باقي مواقع Atlas ليها حساباتها لوحدها.',
    'fine': 'حساب واحد بيشتغل على كل مواقع Atlas؛ وكل موقع بتنضم له لوحده بنفس الباسورد.',
    'err_generic': 'مش اشتغل. راجع البيانات وجرّب تاني.',
    'err_password': 'الباسورد ١٠ حروف على الأقل.',
    'err_email': 'اكتب إيميل.',
    'working': 'بيشتغل...',
    'reset_h': 'اعمل باسورد جديد',
    'reset_note': 'الرابط ده اتعمل لحساب واحد. بيشتغل مرة واحدة، وبينتهي بعد تلاتين دقيقة، وبيخرج الحساب من كل الأجهزة.',
    'reset_go': 'احفظ الباسورد',
    'reset_done': 'الباسورد اتغيّر. ادخل بالباسورد الجديد.',
  },
}

# One line per site: what this site's account is for. Short, concrete, no promises.
PURPOSE = {
  'innovator': {'en': 'Keep your dossiers and the searches behind them.',
                'ar': 'احتفظ بالملفات والبحث اللي وراها.'},
  'genopedia': {'en': 'Keep the records you looked at, and pick up where you stopped.',
                'ar': 'احتفظ بالسجلات اللي بصّيت عليها، وكمّل من حيث وقفت.'},
  'customs': {'en': 'Keep your worksheets and the estimates you ran.',
              'ar': 'احتفظ بورق العمل والتقديرات اللي عملتها.'},
  'procad': {'en': 'Keep your uploads and the measurements you took.',
             'ar': 'احتفظ بالملفات اللي رفعتها والمقاسات اللي أخدتها.'},
  'homzdoctor': {'en': 'Keep your own intake drafts. Never a patient record.',
                 'ar': 'احتفظ بمسوداتك انت. مش سجل مريض.'},
  'dentaloop': {'en': 'Keep your cases and lab orders in one place.',
                'ar': 'احتفظ بالحالات وأوامر المعمل في مكان واحد.'},
}

STYLE = """<style>
.acc-page{max-width:960px}
.acc-wrap{display:grid;gap:18px;margin-top:14px}
@media(min-width:900px){.acc-wrap{grid-template-columns:minmax(0,1.05fr) minmax(0,.95fr);gap:28px;align-items:start}}
.acc-card{background:var(--surface);border:1px solid var(--line);border-radius:var(--r-lg);padding:20px;box-shadow:var(--shadow)}
@media(min-width:900px){.acc-card{padding:26px}}
.acc-tabs{display:flex;gap:6px;background:var(--paper);border:1px solid var(--line);border-radius:999px;padding:4px;margin-bottom:18px}
.acc-tabs button{flex:1;border:0;background:transparent;color:var(--ink-2);font:600 14px/1 var(--sans);padding:11px 10px;border-radius:999px;cursor:pointer;white-space:nowrap}
.acc-tabs button[aria-selected="true"]{background:var(--accent);color:var(--on-accent)}
.acc-card .field{margin-bottom:14px}
.acc-card .field label{display:block;font:600 13px/1.3 var(--sans);color:var(--ink-2);margin-bottom:6px}
.acc-card .field input{width:100%;padding:12px 13px;border:1px solid var(--line-2);border-radius:var(--r);background:var(--paper);color:var(--ink);font:400 16px/1.2 var(--sans)}
.acc-card .field input:focus-visible{outline:2px solid var(--accent);outline-offset:2px;border-color:var(--accent)}
.acc-card .btn{width:100%;margin-top:4px}
.acc-alert{margin:0 0 12px;padding:10px 12px;border-radius:var(--r);background:var(--gold-soft);color:var(--ink);border:1px solid var(--line-2);font:400 14px/1.45 var(--sans)}
.acc-switch{margin:14px 0 0;font:400 14px/1.5 var(--sans);color:var(--muted)}
.acc-switch button{border:0;background:none;color:var(--accent-ink);font:inherit;font-weight:600;cursor:pointer;padding:0;text-decoration:underline}
.acc-side h2{font:600 13px/1.3 var(--sans);letter-spacing:.04em;text-transform:uppercase;color:var(--muted);margin:0 0 8px}
.acc-side ul{margin:0 0 18px;padding-inline-start:18px;color:var(--ink-2);font:400 15px/1.55 var(--sans)}
.acc-side li{margin-bottom:6px}
.acc-side p{margin:0 0 18px;color:var(--ink-2);font:400 15px/1.55 var(--sans)}
.acc-sep{border-top:1px solid var(--line);padding-top:16px}
.acc-fine{margin:16px 0 0;color:var(--muted);font:400 13px/1.5 var(--sans)}
.acc-purpose{font:400 17px/1.5 var(--serif);color:var(--ink-2);margin:6px 0 0}
</style>"""


def account_body(lang, key, name, path):
    """The credential screen for one site, in one language. English and Arabic only; the
    other languages link here in English rather than show a half-translated form."""
    c = COPY['ar' if lang == 'ar' else 'en']
    purpose = PURPOSE[key]['ar' if lang == 'ar' else 'en']
    holds = ''.join(f'<li>{x}</li>' for x in c['holds'])
    return f"""{STYLE}
<div class="wrap acc-page">
  <p class="eyebrow">{name} · {c['eyebrow']}</p>
  <h1>{c['h1'].format(site=name)}</h1>
  <p class="acc-purpose">{purpose}</p>
  <div class="acc-wrap">
    <section class="acc-card" id="acc-reset-card" hidden aria-label="{c['reset_h']}">
      <h2 style="margin:0 0 8px;font:600 20px/1.3 var(--serif)">{c['reset_h']}</h2>
      <p class="acc-switch" style="margin:0 0 14px">{c['reset_note']}</p>
      <form id="acc-reset" novalidate>
        <div class="field"><label for="reset-pass">{c['in_pass']} (10+)</label><input id="reset-pass" name="password" type="password" autocomplete="new-password" minlength="10" required></div>
        <button class="btn" type="submit">{c['reset_go']}</button>
      </form>
      <p class="acc-alert" id="acc-reset-error" role="alert" hidden></p>
    </section>
    <section class="acc-card" id="acc-signin-card" aria-label="{c['in_h']}">
      <div class="acc-tabs" role="tablist" hidden>
        <button type="button" role="tab" id="acc-tab-in" aria-selected="true" aria-controls="acc-in" data-tab="in">{c['in_h']}</button>
        <button type="button" role="tab" id="acc-tab-up" aria-selected="false" aria-controls="acc-up" data-tab="up" hidden>{c['up_h']}</button>
      </div>
      <p class="acc-alert" id="acc-error" role="alert" hidden></p>
      <form id="acc-in" novalidate data-tenant="{key}">
        <div class="field"><label for="in-email">{c['in_email']}</label><input id="in-email" name="email" type="email" autocomplete="username" inputmode="email" required></div>
        <div class="field"><label for="in-pass">{c['in_pass']}</label><input id="in-pass" name="password" type="password" autocomplete="current-password" required></div>
        <button class="btn" type="submit">{c['in_go']}</button>
        <p class="acc-switch" id="acc-switch-up" hidden>{c['no_account']} <button type="button" data-tab="up">{c['switch_up']}</button></p>
      </form>
      <form id="acc-up" novalidate hidden data-tenant="{key}">
        <div class="field"><label for="up-name">{c['up_name']}</label><input id="up-name" name="name" type="text" autocomplete="name" required></div>
        <div class="field"><label for="up-email">{c['in_email']}</label><input id="up-email" name="email" type="email" autocomplete="email" inputmode="email" required></div>
        <div class="field"><label for="up-org">{c['up_org']}</label><input id="up-org" name="org" type="text" autocomplete="organization"></div>
        <div class="field"><label for="up-pass">{c['in_pass']} (10+)</label><input id="up-pass" name="password" type="password" autocomplete="new-password" minlength="10" required></div>
        <button class="btn" type="submit">{c['up_go']}</button>
        <p class="acc-switch">{c['have_account']} <button type="button" data-tab="in">{c['switch_in']}</button></p>
      </form>
      <p class="acc-fine">{c['fine']}</p>
    </section>
    <aside class="acc-side">
      <h2>{c['holds_h']}</h2>
      <ul>{holds}</ul>
      <h2>{c['never_h']}</h2>
      <p>{c['never']}</p>
      <p class="acc-sep">{c['separate']}</p>
    </aside>
  </div>
</div>
<script src="/site/account.js?v={{{{V}}}}" defer></script>
<script>window.ATLAS_ACCOUNT={{"tenant":"{key}","lang":"{'ar' if lang == 'ar' else 'en'}","strings":{{
 "err_generic":{c['err_generic']!r},"err_password":{c['err_password']!r},"err_email":{c['err_email']!r},"working":{c['working']!r},"reset_done":{c['reset_done']!r}}}}};</script>"""
