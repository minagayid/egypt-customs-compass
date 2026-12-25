from html import escape
import json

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
    'signed_in': 'You are signed in to this project.',
    'out_go': 'Sign out of this project',
    'up_name': 'Name',
    'up_org': 'Organisation (optional)',
    'up_go': 'Create the account',
    'up_role': 'This account is for',
    'up_role_clinic': 'A clinic that sends cases',
    'up_role_lab': 'A lab that receives cases',
    'up_role_note': 'Chosen once and not changed afterwards. If you pick the wrong one, ask the site owner to change it.',
    'no_account': 'No account yet?',
    'have_account': 'Already have one?',
    'switch_up': 'Create one',
    'switch_in': 'Sign in',
    'holds_h': 'What the account holds',
    'holds': ['Your email, your name, and your organisation if you give one.',
              'What you did here: that you ran a search, made an estimate, opened a record.',
              'When you signed in. Signing out here ends the session for this project.'],
    'never_h': 'What it never holds',
    'never': 'No patient records, no scans, no symptoms, no test results are kept in the Atlas account store.',
    'separate': 'Signing in here signs you in to this site only. The other Atlas sites have their own.',
    'fine': 'Use the same account details on each project the Atlas owner has enabled for you.',
    'err_generic': 'That did not work. Check the details and try again.',
    'unavailable': 'The service is not available right now, and nothing you typed was lost.',
    'or_google': 'or use your email',
    'connect_yes': 'Link it',
    'connect_no': 'Cancel',
    'connect_ask': 'Link {email} to this account ({account})?',
    'connect_done': 'Google is connected: {email}. You can sign in with it from now on.',
    'err_password': 'Use at least 10 characters for the password.',
    'err_email': 'Enter an email address.',
    'no_accounts': 'No accounts have been created on this site yet. Accounts are opened by the site owner: ask the person who sent you this link.',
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
    'signed_in': 'إنت مسجّل دخول في المشروع ده.',
    'out_go': 'اخرج من المشروع ده',
    'up_name': 'الاسم',
    'up_org': 'الجهة (اختياري)',
    'up_go': 'اعمل الحساب',
    'up_role': 'الحساب ده لـ',
    'up_role_clinic': 'عيادة بتبعت حالات',
    'up_role_lab': 'معمل بيستقبل حالات',
    'up_role_note': 'بيتحدد مرة واحدة ومش بيتغير بعد كده. لو اخترت الغلط، اطلب من صاحب الموقع يعدّله.',
    'no_account': 'مفيش حساب؟',
    'have_account': 'عندك حساب؟',
    'switch_up': 'اعمل واحد',
    'switch_in': 'ادخل',
    'holds_h': 'الحساب بيحتفظ بإيه',
    'holds': ['إيميلك، اسمك، والجهة لو كتبتها.',
              'اللي عملته هنا: إنك عملت بحث، أو حسبت تقدير، أو فتحت سجل.',
              'وقت تسجيل الدخول. الخروج من هنا بينهي جلسة المشروع ده.'],
    'never_h': 'ومش بيحتفظ بإيه',
    'never': 'مفيش سجلات مرضى، ولا سكانات، ولا أعراض، ولا نتايج تحاليل في مخزن حساب أطلس.',
    'separate': 'تسجيل الدخول هنا بيفتح الموقع ده بس. باقي مواقع Atlas ليها حساباتها لوحدها.',
    'fine': 'استخدم نفس بيانات الحساب في كل مشروع صاحب أطلس فعّل لك الدخول عليه.',
    'err_generic': 'مش اشتغل. راجع البيانات وجرّب تاني.',
    'unavailable': 'الخدمة مش متاحة دلوقتي، وكل اللي كتبته لسه موجود.',
    'or_google': 'أو بالإيميل',
    'connect_yes': 'اربطه',
    'connect_no': 'إلغاء',
    'connect_ask': 'تربط {email} بالحساب ده ({account})؟',
    'connect_done': 'تم ربط جوجل: {email}. تقدر تدخل بيه من دلوقتي.',
    'err_password': 'الباسورد ١٠ حروف على الأقل.',
    'err_email': 'اكتب إيميل.',
    'no_accounts': 'مفيش حسابات على الموقع ده لسه. الحسابات بيفتحها صاحب الموقع: اسأل اللي بعتلك اللينك ده.',
    'working': 'بيشتغل...',
    'reset_h': 'اعمل باسورد جديد',
    'reset_note': 'الرابط ده اتعمل لحساب واحد. بيشتغل مرة واحدة، وبينتهي بعد تلاتين دقيقة، وبيخرج الحساب من كل الأجهزة.',
    'reset_go': 'احفظ الباسورد',
    'reset_done': 'الباسورد اتغيّر. ادخل بالباسورد الجديد.',
  },
}

# One line per site: what this site's account is for. Short, concrete, no promises.
PURPOSE = {
  'innovator': {'en': 'Sign in to your Innovator project account.', 'ar': 'سجّل دخولك لحساب إنوفيتور.'},
  'genopedia': {'en': 'Sign in to your GenoPedia project account.', 'ar': 'سجّل دخولك لحساب جينوبيديا.'},
  'customs': {'en': 'Sign in to your Customs Compass project account.', 'ar': 'سجّل دخولك لحساب بوصلة الجمارك.'},
  'procad': {'en': 'Sign in to your ProCAD project account.', 'ar': 'سجّل دخولك لحساب بروكاد.'},
  'homzdoctor': {'en': 'This is not a clinician sign-in or a patient portal.', 'ar': 'ده مش تسجيل دخول للعيادة ولا بوابة مرضى.'},
  'dentaloop': {'en': 'This account does not store dental cases or lab orders.', 'ar': 'الحساب ده ما بيخزنش حالات أسنان ولا أوامر معمل.'},
}




def account_body(lang, key, name, path):
    """The credential screen for one site, in one language. English and Arabic only; the
    other languages link here in English rather than show a half-translated form."""
    c = COPY['ar' if lang == 'ar' else 'en']
    purpose = PURPOSE[key]['ar' if lang == 'ar' else 'en']
    holds = ''.join(f'<li>{x}</li>' for x in c['holds'])
    # DentaLoop is the only site with two sides, so it is the only one whose sign-up asks
    # which side the account is for. The choice is written into the membership once and is
    # not a setting; the note says so, and says who can change it if it is wrong.
    role_field = ''
    if key == 'dentaloop':
        role_field = (
            f'        <div class="field"><label for="up-role">{c["up_role"]}</label>'
            f'<select id="up-role" name="role" required>'
            f'<option value="clinic">{c["up_role_clinic"]}</option>'
            f'<option value="lab">{c["up_role_lab"]}</option>'
            f'</select>'
            f'<p class="acc-fine" style="margin:6px 0 0">{c["up_role_note"]}</p></div>\n'
        )
    code = 'ar' if lang == 'ar' else 'en'
    back = ('/ar' if code == 'ar' else '') + path.removesuffix('account/')
    conf = escape(json.dumps({
        'tenant': key, 'lang': code, 'back': back,
        'strings': {k: c[k] for k in ('err_generic', 'err_password', 'err_email', 'no_accounts', 'working', 'reset_done', 'in_go', 'signed_in', 'out_go', 'unavailable', 'connect_yes', 'connect_no', 'connect_ask', 'connect_done')},
    }, ensure_ascii=False), quote=True)
    return f"""
<div class="wrap acc-page" id="acc-config" data-config="{conf}">
  <p class="eyebrow">{name} · {c['eyebrow']}</p>
  <h1>{c['h1'].format(site=name)}</h1>
  <p class="acc-purpose">{purpose}</p>
  <div class="acc-wrap">
    <section class="acc-card" id="acc-reset-card" hidden aria-label="{c['reset_h']}">
      <h2 style="margin:0 0 8px;font:600 20px/1.3 var(--serif)">{c['reset_h']}</h2>
      <p class="acc-switch acc-reset-note">{c['reset_note']}</p>
      <form id="acc-reset" method="post" novalidate>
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
      <p class="acc-alert" id="acc-noaccounts" role="status" hidden></p>
      <div class="acc-google" id="acc-google" hidden>
        <div id="acc-google-button"></div>
        <p class="acc-or">{c['or_google']}</p>
      </div>
      <p class="acc-alert" id="acc-error" role="alert" hidden></p>
      <form id="acc-in" method="post" novalidate data-tenant="{key}">
        <div class="field"><label for="in-email">{c['in_email']}</label><input id="in-email" name="email" type="email" autocomplete="username" inputmode="email" required></div>
        <div class="field"><label for="in-pass">{c['in_pass']}</label><input id="in-pass" name="password" type="password" autocomplete="current-password" required></div>
        <button class="btn" type="submit">{c['in_go']}</button>
        <p class="acc-switch" id="acc-switch-up" hidden>{c['no_account']} <button type="button" data-tab="up">{c['switch_up']}</button></p>
      </form>
      <form id="acc-up" method="post" novalidate hidden data-tenant="{key}">
        <div class="field"><label for="up-name">{c['up_name']}</label><input id="up-name" name="name" type="text" autocomplete="name" required></div>
        <div class="field"><label for="up-email">{c['in_email']}</label><input id="up-email" name="email" type="email" autocomplete="email" inputmode="email" required></div>
        <div class="field"><label for="up-org">{c['up_org']}</label><input id="up-org" name="org" type="text" autocomplete="organization"></div>
{role_field}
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
"""
