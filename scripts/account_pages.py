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
    'not_member': 'You are signed in, but this site has not added your account yet. Choose which side it is below and it is added to this site.',
    'signed_in': 'You are signed in to this project.',
    'signed_out': 'You are signed out. This project\'s session has ended on this device.',
    'out_go': 'Sign out of this project',
    'up_name': 'Name',
    'up_org': 'Organisation (optional)',
    'up_go': 'Create the account',
    'role_h': 'This account is for',
    'unverified_note': 'This address is not confirmed yet. This site cannot send mail at the moment, so there is nothing to click: the site owner can confirm it, and confirming it will be one link when mail is turned on.',
    'del_open': 'Delete this account',
    'del_h': 'Delete this account?',
    'del_what': 'This removes the account, its role on each site, its Google connection, its sessions, and the usage records that name it. The sites and their content stay; the count of people using each site drops by one.',
    'del_word': 'Type delete to confirm',
    'del_pass': 'Your password',
    'del_email': 'The account address',
    'del_go': 'Delete the account',
    'del_cancel': 'Keep the account',
    'del_done': 'The account is deleted. Nothing that names it is left.',
    'role_go': 'Save',
    'role_done': 'Saved. This account is now {role}.',
    'role_note': 'You can change this yourself. A doctor account stays unverified until the owner has checked the licence.',
    'role_pick': 'Not chosen yet',
    'role_none': 'No side is chosen yet. Nothing on this site is decided by this account until you save one.',
    'role_unsaved': 'Not saved yet. Press Save for this to take effect.',
    'role_set': 'This account is {role} here, which the site owner set. Ask them to change it.',
    'up_role': 'This account is for',
    'up_role_clinic': 'A clinic that sends cases',
    'up_role_lab': 'A lab that receives cases',
    'up_role_note': 'Chosen once and not changed afterwards. If you pick the wrong one, ask the site owner to change it.',
    'up_role_patient': 'A patient (own record)',
    'up_role_doctor': 'A doctor (releases cases)',
    'up_role_note_doctor': 'A doctor account stays unverified until the owner has checked the licence.',
    'up_role_clinic_homz': 'A clinic (files for its patients)',
    'up_role_importer': 'An importer (brings goods in)',
    'up_role_exporter': 'An exporter (sends goods out)',
    'up_role_broker': 'A broker (files the declaration)',
    'up_role_inspector': 'An inspector (checks a declaration)',
    'up_role_inventor': 'An inventor (works up an idea)',
    'up_role_researcher': 'A researcher (reads the registers)',
    'up_licence': 'Licence number',
    'up_licence_country': 'Where it was issued (optional)',
    'up_invited': 'Account created. A doctor account stays unverified until the owner has checked the licence.',
    'no_account': 'No account yet?',
    'have_account': 'Already have one?',
    'switch_up': 'Create one',
    'switch_in': 'Sign in',
    'holds_h': 'What the account holds',
    'holds': ['Your email, your name, and your organisation if you give one.',
              'What you did here: that you ran a search, made an estimate, opened a record.',
              'When you signed in. Signing out here ends the session for this project.'],
    'never_h': 'What it never holds',
    'never': 'The account store holds the login record: your email, your name, and when you signed in.',
    # What the account never holds, in the terms of the project the reader is on. The login-record
    # sentence above is the same on all six; this list is not, because a customs visitor told about
    # patient records is reading a sentence copied from another project.
    'never_items': {
        'innovator': 'It holds no searches, no dossiers and no saved results.',
        'genopedia': 'It holds no searches and no saved results.',
        'customs': 'It holds no trade documents, no product links and no saved worksheets.',
        'procad': 'It holds no scans, no radiographs and no saved measurements.',
        'homzdoctor': 'It holds no cases, no photographs, no symptoms and no test results.',
        'dentaloop': 'It holds no scans, no cases and no lab orders.',
    },
    'never_dentaloop': 'A case you send to a lab is stored on the lab side, and the lab page states what is kept and for how long.',
    'never_homzdoctor': 'A case you send to a clinician is stored on a deployment that keeps cases, for 120 days, and the case page states what is kept.',
    # One account, six sites. The page used to say the opposite, and a person who signed in on
    # DentaLoop and then opened HomzDoctor was told a thing that had just stopped being true.
    'separate': 'Sign-in and permissions are checked for this project. To use another Atlas project, open its account page and follow its sign-in and access requirements.',
    'fine': 'Use the sign-in for this project. An account or session from another Atlas project does not guarantee access here.',
    'err_generic': 'That did not work. Check the details and try again.',
    'in_recovery': 'If the password is not what you think, the site owner can issue a one-time recovery link for this address: ask for it, then set a new password here.',
    'unavailable': 'The service is not available right now, and nothing you typed was lost.',
    'or_google': 'or use your email',
    'google_btn': 'Sign in with Google',
    'google_connect_btn': 'Link a Google account',
    'connect_yes': 'Link it',
    'connect_no': 'Cancel',
    'connect_ask': 'Link {email} to this account ({account})?',
    'connect_done': 'Google is connected: {email}. You can sign in with it from now on.',
    'google_retry': 'Google closed before the sign-in finished. Press the button once more and this page will come back to you signed in.',
    'google_failed': 'Google sent you back, but the sign-in did not finish: {reason}',
    'connect_retry': 'Google closed before the connect finished. Press the button once more and this page will come back to you.',
    'err_password': 'Use at least {n} characters for the password.',
    'err_email': 'Enter an email address.',
    'licence_required': 'Enter the licence number before you submit.',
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
    'not_member': 'انت مسجل دخول، بس الموقع ده لسه مضافش حسابك. اختار تحت انت على أنهي ناحية، ويتضاف على الموقع ده.',
    'signed_in': 'إنت مسجّل دخول في المشروع ده.',
    'signed_out': 'إنت خرجت. جلسة المشروع ده اتقفلت على الجهاز ده.',
    'out_go': 'اخرج من المشروع ده',
    'up_name': 'الاسم',
    'up_org': 'الجهة (اختياري)',
    'up_go': 'اعمل الحساب',
    'role_h': 'الحساب ده لمين',
    'unverified_note': 'الإيميل ده لسه مش متأكد. الموقع مش بيبعت إيميلات دلوقتي، فمفيش حاجة تدوس عليها: صاحب الموقع يقدر يأكده، ولما الإيميلات تتفتح هيبقى لينك واحد.',
    'del_open': 'احذف الحساب ده',
    'del_h': 'تحذف الحساب ده؟',
    'del_what': 'ده بيشيل الحساب، ودوره في كل موقع، وربطه بجوجل، وجلساته، وسجلات الاستخدام اللي بتذكر اسمه. المواقع ومحتواها بتفضل؛ وعدد الناس اللي بيستخدموا كل موقع بيقل واحد.',
    'del_word': 'اكتب delete للتأكيد',
    'del_pass': 'الباسورد بتاعك',
    'del_email': 'إيميل الحساب',
    'del_go': 'احذف الحساب',
    'del_cancel': 'سيب الحساب',
    'del_done': 'الحساب اتحذف. مفيش حاجة بتذكر اسمه فاضلة.',
    'role_go': 'احفظ',
    'role_done': 'اتحفظ. الحساب ده بقى {role}.',
    'role_note': 'تقدر تغيّر ده بنفسك. حساب الدكتور يفضل غير موثّق لحد ما صاحب الموقع يراجع الترخيص.',
    'role_pick': 'لسه متحددش',
    'role_none': 'لسه مفيش نوع متسجل. مفيش حاجة على الموقع بتتحدد بالحساب ده غير لما تحفظ.',
    'role_unsaved': 'لسه متحفظش. اضغط حفظ عشان ده يتنفذ.',
    'role_set': 'الحساب ده {role} هنا، وصاحب الموقع هو اللي حدّده. اطلب منه يغيّره.',
    'up_role': 'الحساب ده لـ',
    'up_role_clinic': 'عيادة بتبعت حالات',
    'up_role_lab': 'معمل بيستقبل حالات',
    'up_role_note': 'بيتحدد مرة واحدة ومش بيتغير بعد كده. لو اخترت الغلط، اطلب من صاحب الموقع يعدّله.',
    'up_role_patient': 'مريض (سجله هو)',
    'up_role_doctor': 'دكتور (بيعتمد حالات)',
    'up_role_note_doctor': 'حساب الدكتور بيفضل غير موثّق لحد ما صاحب الموقع يراجع الترخيص.',
    'up_role_clinic_homz': 'عيادة (بتسجل لمرضاها)',
    'up_role_importer': 'مستورد',
    'up_role_exporter': 'مصدّر',
    'up_role_broker': 'مخلّص جمركي',
    'up_role_inspector': 'مفتش',
    'up_role_inventor': 'مخترع',
    'up_role_researcher': 'باحث',
    'up_licence': 'رقم الترخيص',
    'up_licence_country': 'صادر منين (اختياري)',
    'up_invited': 'الحساب اتعمل. حساب الدكتور بيفضل غير موثّق لحد ما صاحب الموقع يراجع الترخيص.',
    'no_account': 'مفيش حساب؟',
    'have_account': 'عندك حساب؟',
    'switch_up': 'اعمل واحد',
    'switch_in': 'ادخل',
    'holds_h': 'الحساب بيحتفظ بإيه',
    'holds': ['إيميلك، اسمك، والجهة لو كتبتها.',
              'اللي عملته هنا: إنك عملت بحث، أو حسبت تقدير، أو فتحت سجل.',
              'وقت تسجيل الدخول. الخروج من هنا بينهي جلسة المشروع ده.'],
    'never_h': 'ومش بيحتفظ بإيه',
    'never': 'مخزن الحساب بيحتفظ بسجل الدخول: إيميلك، اسمك، ووقت ما دخلت.',
    'never_items': {
        'innovator': 'ومش بيحتفظ بعمليات بحث، ولا ملفات، ولا نتايج محفوظة.',
        'genopedia': 'ومش بيحتفظ بعمليات بحث، ولا نتايج محفوظة.',
        'customs': 'ومش بيحتفظ بمستندات جمركية، ولا لينكات منتجات، ولا ورقات عمل محفوظة.',
        'procad': 'ومش بيحتفظ بسكانات، ولا أشعة، ولا قياسات محفوظة.',
        'homzdoctor': 'ومش بيحتفظ بحالات، ولا صور، ولا أعراض، ولا نتايج تحاليل.',
        'dentaloop': 'ومش بيحتفظ بسكانات، ولا حالات، ولا أوامر معمل.',
    },
    'never_dentaloop': 'الحالة اللي بتبعت لمعمل بتتخزن على ناحية المعمل، وصفحة المعمل بتقول بيتحفظ إيه ولحد إمتى.',
    'never_homzdoctor': 'الحالة اللي بتبعت لدكتور بتتخزن على نسخة بتخزن حالات، لمدة 120 يوم، وصفحة الحالة بتقول بيتحفظ إيه.',
    'separate': 'الدخول والصلاحيات بيتحددوا لكل مشروع. لو عايز تستخدم مشروع تاني من أطلس، افتح صفحة الحساب بتاعته واتبع شروط الدخول والوصول هناك.',
    'fine': 'استخدم تسجيل الدخول الخاص بالمشروع ده. وجود حساب أو جلسة في مشروع تاني من أطلس مش معناه إن ليك دخول هنا.',
    'err_generic': 'مش اشتغل. راجع البيانات وجرّب تاني.',
    'in_recovery': 'لو كلمة السر مش هي اللي في دماغك، صاحب الموقع يقدر يعمل لك رابط استرجاع لمرة واحدة للإيميل ده: اطلبه منه، وبعد كده حدّد كلمة سر جديدة هنا.',
    'unavailable': 'الخدمة مش متاحة دلوقتي، وكل اللي كتبته لسه موجود.',
    'or_google': 'أو بالإيميل',
    'google_btn': 'تسجيل الدخول باستخدام Google',
    'google_connect_btn': 'اربط حساب جوجل',
    'connect_yes': 'اربطه',
    'connect_no': 'إلغاء',
    'connect_ask': 'تربط {email} بالحساب ده ({account})؟',
    'connect_done': 'تم ربط جوجل: {email}. تقدر تدخل بيه من دلوقتي.',
    'google_retry': 'نافذة جوجل اتقفلت قبل ما الدخول يكمل. دوس على الزرار تاني، والصفحة هترجعلك وانت داخل.',
    'google_failed': 'جوجل رجّعك، بس الدخول مكملش: {reason}',
    'connect_retry': 'نافذة جوجل اتقفلت قبل ما الربط يكمل. دوس على الزرار تاني، والصفحة هترجعلك.',
    'err_password': 'لازم الباسورد يكون {n} حرف على الأقل.',
    'err_email': 'اكتب إيميل.',
    'licence_required': 'اكتب رقم الترخيص قبل ما تبعت.',
    'no_accounts': 'مفيش حسابات على الموقع ده لسه. الحسابات بيفتحها صاحب الموقع: اسأل اللي بعتلك اللينك ده.',
    'working': 'بيشتغل...',
    'reset_h': 'اعمل باسورد جديد',
    'reset_note': 'الرابط ده اتعمل لحساب واحد. بيشتغل مرة واحدة، وبينتهي بعد تلاتين دقيقة، وبيخرج الحساب من كل الأجهزة.',
    'reset_go': 'احفظ الباسورد',
    'reset_done': 'الباسورد اتغيّر. ادخل بالباسورد الجديد.',
  },
}

# The password floor. The label, the input's minlength, the sentence shown on a short password and
# the check in the page's script all read this number, so a screen cannot promise one floor while
# the field enforces another. A site may ask for more; none does today.
DEFAULT_PASS_MIN = 12
PASS_MIN = {}


# One line per site: what this site's account is for. Short, concrete, no promises.
# Which roles a person may pick for themselves at sign-up, per site. This mirrors SIGNUP_ROLES in
# functions/api/auth/_lib.mjs: the server is the authority and refuses anything not on its list.
# Sign-up asks for a side only on the two sites that have always asked, and this mirrors
# SIGNUP_ROLES exactly: a role added to a site must never quietly change what its sign-up form
# demands, and the server ignores a posted role it does not ask for.
SIGNUP_ROLE_CHOICES = {
  'dentaloop': (('clinic', 'up_role_clinic'), ('lab', 'up_role_lab')),
  'homzdoctor': (('patient', 'up_role_patient'), ('doctor', 'up_role_doctor')),
}

# The sides a person may choose from the account page, per site. This mirrors SELF_SERVICE_ROLES in
# functions/api/auth/_lib.mjs, and lib/atlas-roles.mjs is the one table both read. A site with one
# kind of user is absent: there is nothing to choose, and an empty control would ask a question
# with one answer. A reviewer is never here; the owner appoints it.
ROLE_CHOICES = {
  'dentaloop': (('clinic', 'up_role_clinic'), ('lab', 'up_role_lab')),
  'homzdoctor': (('patient', 'up_role_patient'), ('clinic', 'up_role_clinic_homz'), ('doctor', 'up_role_doctor')),
  'customs': (('importer', 'up_role_importer'), ('exporter', 'up_role_exporter'),
              ('broker', 'up_role_broker'), ('inspector', 'up_role_inspector')),
  'innovator': (('inventor', 'up_role_inventor'), ('researcher', 'up_role_researcher')),
}

PURPOSE = {
  'innovator': {'en': 'Sign in to your Innovator project account.', 'ar': 'سجّل دخولك لحساب إنوفيتور.'},
  'genopedia': {'en': 'Sign in to your GenoPedia project account.', 'ar': 'سجّل دخولك لحساب جينوبيديا.'},
  'customs': {'en': 'Sign in to your Customs Compass project account.', 'ar': 'سجّل دخولك لحساب بوصلة الجمارك.'},
  'procad': {'en': 'Sign in to your ProCAD project account.', 'ar': 'سجّل دخولك لحساب بروكاد.'},
  'homzdoctor': {'en': 'Sign in to file a case in your own record, or to review the cases sent to you.', 'ar': 'ادخل عشان تسجّل حالتك في سجلك، أو تراجع الحالات اللي اتبعتتلك.'},
  'dentaloop': {'en': 'Sign in to send a case to a lab, or to receive the cases sent to yours.', 'ar': 'ادخل عشان تبعت حالة لمعمل، أو تستقبل الحالات اللي بتتبعت لمعملك.'},
}




def account_body(lang, key, name, path):
    """The credential screen for one site, in one language. English and Arabic only; the
    other languages link here in English rather than show a half-translated form."""
    c = COPY['ar' if lang == 'ar' else 'en']
    purpose = PURPOSE[key]['ar' if lang == 'ar' else 'en']
    holds = ''.join(f'<li>{x}</li>' for x in c['holds'])
    # A site with more than one side asks which side at sign-up. The choice is written into the
    # membership once and is not a setting; the note says so, and says who can change it if it is
    # wrong. A reviewer is never on this list: that role is appointed by the owner, not chosen.
    role_field = ''
    if key in SIGNUP_ROLE_CHOICES:
        choices = SIGNUP_ROLE_CHOICES[key]
        options = ''.join(f'<option value="{value}">{c[label]}</option>' for value, label in choices)
        # A site that offers more than one side starts with none chosen. Without this the browser
        # selects the first option, so a lab that never touches the field signs up as a clinic -
        # under a sentence saying the choice cannot be changed afterwards. The placeholder is the
        # same "Not chosen yet" the side control uses, and `required` on the select means the
        # browser will not submit it empty.
        if len(choices) > 1:
            options = f'<option value="" selected>{c["role_pick"]}</option>' + options
        note = c['up_role_note'] + (' ' + c['up_role_note_doctor'] if key == 'homzdoctor' else '')
        licence = ''
        if key == 'homzdoctor':
            # A doctor's licence travels with the sign-up as a claim for the owner to check. It is
            # shown only when the doctor option is chosen, so a patient never sees a field that has
            # nothing to do with them.
            licence = (
                f'<div id="up-licence" hidden>'
                f'<div class="field"><label for="up-licence-no">{c["up_licence"]}</label>'
                f'<input id="up-licence-no" name="licence_no" type="text" autocomplete="off"></div>'
                f'<div class="field"><label for="up-licence-country">{c["up_licence_country"]}</label>'
                f'<input id="up-licence-country" name="licence_country" type="text" autocomplete="country-name"></div>'
                f'</div>'
            )
        role_field = (
            f'        <div class="field"><label for="up-role">{c["up_role"]}</label>'
            f'<select id="up-role" name="role" required>{options}</select>'
            f'<p class="acc-fine" style="margin:6px 0 12px">{note}</p>{licence}</div>\n'
        )
    code = 'ar' if lang == 'ar' else 'en'
    back = ('/ar' if code == 'ar' else '') + path.removesuffix('account/')
    minimum = PASS_MIN.get(key, DEFAULT_PASS_MIN)
    # Latin digits in both languages. The field prints minlength="12" in Latin and the gate refuses
    # a page whose prose and controls disagree, so the sentence says 12 too: an Arabic-Indic 12 next
    # to a Latin 12 in the same control is the inconsistency the gate exists for, and the digits a
    # person types on any keyboard here are Latin.
    digits = str(minimum)
    conf = escape(json.dumps({
        'tenant': key, 'lang': code, 'back': back,
        'pass_min': minimum,
        'strings': dict({k: c[k] for k in ('err_generic', 'err_email', 'no_accounts', 'working', 'reset_done', 'in_go', 'signed_in', 'out_go', 'unavailable', 'connect_yes', 'connect_no', 'connect_ask', 'connect_done', 'google_retry', 'google_failed', 'connect_retry', 'up_invited', 'role_h', 'role_go', 'role_done', 'role_note', 'role_pick', 'role_none', 'role_unsaved', 'role_set', 'unverified_note', 'up_licence', 'licence_required', 'in_recovery', 'del_open', 'del_h', 'del_what', 'del_word', 'del_pass', 'del_email', 'del_go', 'del_cancel', 'del_done', 'not_member',
                       'signed_out', 'google_btn', 'google_connect_btn')}, err_password=c['err_password'].format(n=digits)),
        'roles': [{'value': value, 'label': c[label]} for value, label in ROLE_CHOICES.get(key, []) if value != 'reviewer'],
    }, ensure_ascii=False), quote=True)
    return f"""
<div class="wrap acc-page" id="acc-config" data-config="{conf}">
  <p class="eyebrow">{name} · {c['eyebrow']}</p>
  <h1 id="acc-title">{c['h1'].format(site=name)}</h1>
  <p class="acc-purpose" data-when="out">{purpose}</p>
  <div class="acc-wrap">
    <section class="acc-card" id="acc-reset-card" hidden aria-label="{c['reset_h']}">
      <h2 style="margin:0 0 8px;font:600 20px/1.3 var(--serif)">{c['reset_h']}</h2>
      <p class="acc-switch acc-reset-note">{c['reset_note']}</p>
      <form id="acc-reset" method="post" novalidate>
        <div class="field"><label for="reset-pass">{c['in_pass']} ({digits}+)</label><input id="reset-pass" name="password" type="password" autocomplete="new-password" minlength="{minimum}" required></div>
        <button class="btn" type="submit">{c['reset_go']}</button>
      </form>
      <p class="acc-alert" id="acc-reset-error" role="alert" hidden></p>
    </section>
    <section class="acc-card" id="acc-signin-card" aria-label="{c['in_h']}">
      <div class="acc-tabs" role="tablist" aria-labelledby="acc-title" hidden>
        <button type="button" role="tab" id="acc-tab-in" aria-selected="true" aria-controls="acc-in" data-tab="in">{c['in_h']}</button>
        <button type="button" role="tab" id="acc-tab-up" aria-selected="false" aria-controls="acc-up" data-tab="up" hidden>{c['up_h']}</button>
      </div>
      <p class="acc-alert" id="acc-noaccounts" role="status" hidden></p>
      <div class="acc-google" id="acc-google" hidden>
        <div id="acc-google-button"></div>
        <p class="acc-or">{c['or_google']}</p>
      </div>
      <p class="acc-alert" id="acc-status" role="status" hidden></p>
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
        <div class="field"><label for="up-pass">{c['in_pass']} ({digits}+)</label><input id="up-pass" name="password" type="password" autocomplete="new-password" minlength="{minimum}" required></div>
        <button class="btn" type="submit">{c['up_go']}</button>
        <p class="acc-switch">{c['have_account']} <button type="button" data-tab="in">{c['switch_in']}</button></p>
      </form>
      <p class="acc-fine">{c['fine']}</p>
    </section>
    <aside class="acc-side">
      <h2>{c['holds_h']}</h2>
      <ul>{holds}</ul>
      <h2>{c['never_h']}</h2>
      <p>{c['never']} {c['never_items'][key]}{(' ' + c['never_' + key]) if ('never_' + key) in c else ''}</p>
      <p class="acc-sep">{c['separate']}</p>
    </aside>
  </div>
</div>
<script src="/site/account.js?v={{{{V}}}}" defer></script>
"""
