// The kinds of person each site has, and the desk each one gets.
//
// One table, read by sign-up, by the account page's role route and by the desk route, so a role
// cannot exist in one of those places and be missing from another. A role is a person's own answer
// to "what are you here as", except a reviewer, which the owner appoints.
//
// A desk is not a menu of everything a site can do. It is the work of one role: the two or three
// things that person acts on, linked where they act on them, plus the one line that says what this
// role does not do. A site with one kind of user has no roles and no desk, and inventing a second
// side for it would be a label with nothing behind it.
//
// The wording is English and Arabic, like the intake and clinician screens: the rest of a page is
// in the reader's language, but a role desk written in eight languages tonight would be coverage on
// paper and bad translation in practice.

export const SITE_ROLES = Object.freeze({
  homzdoctor: Object.freeze({
    roles: ['patient', 'clinic', 'doctor', 'reviewer'],
    self: ['patient', 'clinic', 'doctor'],
    unverified: ['doctor', 'reviewer'],
    fallback: 'patient',
  }),
  dentaloop: Object.freeze({
    roles: ['clinic', 'lab'],
    self: ['clinic', 'lab'],
    unverified: [],
  }),
  customs: Object.freeze({
    roles: ['importer', 'exporter', 'broker', 'inspector'],
    self: ['importer', 'exporter', 'broker', 'inspector'],
    unverified: [],
  }),
  innovator: Object.freeze({
    roles: ['inventor', 'researcher'],
    self: ['inventor', 'researcher'],
    unverified: [],
  }),
  genopedia: Object.freeze({ roles: [], self: [], unverified: [] }),
  procad: Object.freeze({ roles: [], self: [], unverified: [] }),
});

const desk = (en, ar) => ({ en, ar });
const job = (label, href, tab) => ({ label, href, tab: tab || null });

export const DESKS = Object.freeze({
  homzdoctor: Object.freeze({
    patient: desk(
      { title: 'Patient or carer',
        line: 'One sentence becomes a case, and the case is yours.',
        jobs: [job('Say what is happening, in one sentence', '/homzdoctor/#hd-one'),
          job('The cases you filed', '/homzdoctor/me/')],
        not_yours: 'You do not see another person\u2019s case, and you do not release one.' },
      { title: 'مريض أو مرافق',
        line: 'جملة واحدة تصير حالة، والحالة لك.',
        jobs: [job('قل ما يحدث في جملة واحدة', '/homzdoctor/#hd-one'),
          job('الحالات التي سجلتها', '/homzdoctor/me/')],
        not_yours: 'لا ترى حالة شخص آخر، ولا تعتمد حالة.' },
    ),
    clinic: desk(
      { title: 'Clinic',
        line: 'You file for a patient, and the case carries this account.',
        jobs: [job('File a case for a patient', '/homzdoctor/#hd-one'),
          job('The cases this account filed', '/homzdoctor/me/')],
        not_yours: 'The clinician page stays granted by the owner, address by address; this role does not open it.' },
      { title: 'عيادة',
        line: 'تسجل لمريض، والحالة تحمل هذا الحساب.',
        jobs: [job('سجّل حالة لمريض', '/homzdoctor/#hd-one'),
          job('الحالات التي سجلها هذا الحساب', '/homzdoctor/me/')],
        not_yours: 'صفحة الطبيب تبقى بموافقة صاحب الموقع، عنوانًا بعنوان؛ هذا الدور لا يفتحها.' },
    ),
    doctor: desk(
      { title: 'Doctor',
        line: 'You work the queue you were granted, and release a case with a decision.',
        jobs: [job('The queue you were granted', '/homzdoctor/clinic/'),
          job('The decisions waiting for you', '/homzdoctor/clinic/#hd-decisions')],
        not_yours: 'You do not file a case as a patient, and you do not open one you were not granted.',
        pending: 'Unverified: the owner has not checked the licence yet, so a case cannot be released from this account.' },
      { title: 'طبيب',
        line: 'تعمل على الطابور الممنوح لك، وتعتمد الحالة بقرار.',
        jobs: [job('الطابور الممنوح لك', '/homzdoctor/clinic/'),
          job('القرارات المنتظرة لك', '/homzdoctor/clinic/#hd-decisions')],
        not_yours: 'لا تسجل حالة كمريض، ولا تفتح حالة لم تُمنح لك.',
        pending: 'غير موثّق: لم يراجع صاحب الموقع الترخيص بعد، فلا يمكن اعتماد حالة من هذا الحساب.' },
    ),
    reviewer: desk(
      { title: 'Reviewer',
        line: 'You answer one question about one output, and that answer is what the clinic waits for.',
        jobs: [job('The decisions waiting for you', '/homzdoctor/clinic/#hd-decisions'),
          job('The case you were granted', '/homzdoctor/clinic/')],
        not_yours: 'You do not file, edit or browse cases; you see only what was granted.',
        pending: 'Appointed by the owner; the licence is checked before this account decides anything.' },
      { title: 'مراجع',
        line: 'تجيب على سؤال واحد عن مخرج واحد، وهذا الجواب هو ما تنتظره العيادة.',
        jobs: [job('القرارات المنتظرة لك', '/homzdoctor/clinic/#hd-decisions'),
          job('الحالة الممنوحة لك', '/homzdoctor/clinic/')],
        not_yours: 'لا تسجل ولا تحرر ولا تتصفح الحالات؛ ترى ما مُنح لك فقط.',
        pending: 'معيّن من صاحب الموقع، ويُراجع الترخيص قبل أن يقرر هذا الحساب.' },
    ),
  }),
  dentaloop: Object.freeze({
    clinic: desk(
      { title: 'Clinic',
        line: 'You build the case and send it to a lab; the lab does the design.',
        jobs: [job('Build a case and its lab order', '/dentaloop/'),
          job('The lab order sheet', '/dentaloop/lab/')],
        not_yours: 'You do not take another clinic\u2019s case, and you do not work a lab queue.' },
      { title: 'عيادة',
        line: 'تجهز الحالة وترسلها إلى معمل، والمعمل يقوم بالتصميم.',
        jobs: [job('جهّز حالة وأمر عملها', '/dentaloop/'),
          job('ورقة أمر المعمل', '/dentaloop/lab/')],
        not_yours: 'لا تأخذ حالة عيادة أخرى، ولا تعمل على طابور معمل.' },
    ),
    lab: desk(
      { title: 'Lab',
        line: 'You work the open queue, and the design that comes with each case.',
        jobs: [job('The open queue', '/dentaloop/lab/queue/'),
          job('A case\u2019s lab order', '/dentaloop/lab/')],
        not_yours: 'You do not file a case as a clinic, and you cannot delete one.' },
      { title: 'معمل',
        line: 'تعمل على الطابور المفتوح، والتصميم الذي يأتي مع كل حالة.',
        jobs: [job('الطابور المفتوح', '/dentaloop/lab/queue/'),
          job('أمر عمل الحالة', '/dentaloop/lab/')],
        not_yours: 'لا تسجل حالة كعيادة، ولا يمكنك حذف حالة.' },
    ),
  }),
  customs: Object.freeze({
    importer: desk(
      { title: 'Importer',
        line: 'What this shipment costs at the border, from the published rate.',
        jobs: [job('Price a line and a shipment', '/customs/#cc-ask'),
          job('The market it is coming from', '/customs/#cc-dest')],
        not_yours: 'You do not file or sign a declaration here; this page prices one.' },
      { title: 'مستورد',
        line: 'تكلفة هذه الشحنة على الحدود، من التعريفة المنشورة.',
        jobs: [job('سعّر بندًا وشحنة', '/customs/#cc-ask'),
          job('السوق القادمة منه', '/customs/#cc-dest')],
        not_yours: 'لا تقدم إقرارًا ولا توقعه هنا؛ هذه الصفحة تسعّر إقرارًا.' },
    ),
    exporter: desk(
      { title: 'Exporter',
        line: 'The goods, the destination and the origin: whether a preferential rate applies, and what the preference still needs.',
        jobs: [job('Check an origin against the destination\u2019s line', '/customs/origin/'),
          job('Read the published rate behind the answer', '/customs/#cc-ask')],
        not_yours: 'You do not price a shipment here: the duty on an export is the destination\u2019s to charge, and this page reads its published line.' },
      { title: 'مصدّر',
        line: 'البضاعة والوجهة والمنشأ: هل ينطبق رسم تفضيلي، وما الذي تحتاجه الأفضلية.',
        jobs: [job('تحقق من منشأ مقابل بند بلد الوصول', '/customs/origin/'),
          job('اقرأ التعريفة المنشورة وراء الإجابة', '/customs/#cc-ask')],
        not_yours: 'لا تسعّر شحنة هنا: الرسم على التصدير على بلد الوصول، والصفحة دي بتقرأ بنده المنشور.' },
    ),
    broker: desk(
      { title: 'Broker or declarant',
        line: 'The line, the value, and what the declaration still needs.',
        jobs: [job('Read the line from the product', '/customs/#cc-ask'),
          job('The destination and its market', '/customs/#cc-dest')],
        not_yours: 'You do not sign the declaration here, and nothing on this page is a ruling.' },
      { title: 'مخلّص أو مُصرّح',
        line: 'البند والقيمة وما ينقص الإقرار.',
        jobs: [job('اقرأ البند من وصف المنتج', '/customs/#cc-ask'),
          job('الوجهة وسوقها', '/customs/#cc-dest')],
        not_yours: 'لا توقّع الإقرار هنا، وليس في هذه الصفحة حكم جمركي.' },
    ),
    inspector: desk(
      { title: 'Inspector',
        line: 'A declared line, value and duty, checked against the published rate, with the comparison shown.',
        jobs: [job('Check a declaration', '/customs/check/'),
          job('Read the published rate behind the verdict', '/customs/#cc-ask')],
        not_yours: 'Nothing here is an assessment: the check compares the published rate with the declared amount and says what it compared.' },
      { title: 'مفتش',
        line: 'بند وقيمة ورسم مصرّح بها، تُقارن بالتعريفة المنشورة، والمقارنة ظاهرة.',
        jobs: [job('تحقق من إقرار', '/customs/check/'),
          job('اقرأ التعريفة المنشورة وراء الحكم', '/customs/#cc-ask')],
        not_yours: 'لا شيء هنا تقييم جمركي: التحقق يقارن التعريفة المنشورة بالمبلغ المصرّح به ويقول ما قارنه.' },
    ),
  }),
  innovator: Object.freeze({
    inventor: desk(
      { title: 'Inventor',
        line: 'Say the idea, answer what it asks, and leave with a written invention and concepts.',
        jobs: [job('Talk it through', '/innovator/#iv-tab-chat', 'iv-tab-chat'),
          job('Combine the records you ticked', '/innovator/#iv-tab-studio', 'iv-tab-studio')],
        not_yours: 'This is not a novelty search and not a patent filing.' },
      { title: 'مخترع',
        line: 'قل الفكرة، وأجب عما يسأله، واخرج باختراع مكتوب ومفاهيم.',
        jobs: [job('تكلم عنها بالتفصيل', '/innovator/#iv-tab-chat', 'iv-tab-chat'),
          job('اجمع السجلات التي اخترتها', '/innovator/#iv-tab-studio', 'iv-tab-studio')],
        not_yours: 'هذا ليس بحثًا عن الجدة ولا تقديم براءة.' },
    ),
    researcher: desk(
      { title: 'Researcher',
        line: 'Search the two registers, cut by date, and keep a dossier you can cite.',
        jobs: [job('Search the registers', '/innovator/#iv-tab-sources', 'iv-tab-sources'),
          job('The search box', '/innovator/#iv-q')],
        not_yours: 'Concepts come back in English, and none of this is a novelty opinion.' },
      { title: 'باحث',
        line: 'ابحث في السجلين، واقتطع بالتاريخ، واحفظ ملفًا يمكن الاستشهاد به.',
        jobs: [job('ابحث في السجلين', '/innovator/#iv-tab-sources', 'iv-tab-sources'),
          job('مربع البحث', '/innovator/#iv-q')],
        not_yours: 'المفاهيم تعود بالإنجليزية، وليس في هذا رأي في الجدة.' },
    ),
  }),
});

export const DESK_LANGS = Object.freeze(['en', 'ar']);

export function rolesForSite(tenant) {
  const entry = SITE_ROLES[tenant];
  return entry && entry.roles.length ? entry.roles.slice() : ['member'];
}

export function selfServiceForSite(tenant) {
  const entry = SITE_ROLES[tenant];
  return entry ? entry.self.slice() : [];
}

export function unverifiedForSite(tenant) {
  const entry = SITE_ROLES[tenant];
  return entry ? entry.unverified.slice() : [];
}

export function defaultRoleForSite(tenant) {
  const entry = SITE_ROLES[tenant];
  return entry && entry.fallback ? entry.fallback : null;
}

/* The desk for one account, in one language. Null when this site has no sides, when the role is not
 * one this site offers, or when the language is not one the desk is written in: a caller that gets
 * null renders nothing, which is the honest answer for all three. */
export function deskFor(tenant, role, lang) {
  const code = lang === 'ar' ? 'ar' : 'en';
  const byRole = DESKS[tenant];
  const entry = byRole && byRole[role];
  if (!entry) return null;
  const words = entry[code];
  if (!words) return null;
  const prefix = code === 'ar' ? '/ar' : '';
  return {
    lang: code,
    role,
    title: words.title,
    line: words.line,
    jobs: (words.jobs || []).map((one) => ({
      label: one.label,
      href: prefix + one.href,
      tab: one.tab || null,
    })),
    not_yours: words.not_yours || '',
    pending: words.pending || '',
  };
}
