// Keep the reported decimal strings and units. No inferred intervals or conversion.
export function compareReport(name, unit, rangeUnit, fields) {
  if (!allowed[name]?.includes(unit) || unit !== rangeUnit || fields.length !== 3) return null;
  const values = fields.map(s => s.trim().replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace('٫','.'));
  if (!values.every(s => /^\d{1,6}(\.\d{1,6})?$/.test(s))) return null;
  const [v, low, high] = values.map(Number);
  if (low >= high) return null;
  return {values, flag: v < low ? -1 : v > high ? 1 : 0};
}
const allowed = {Hb:['g/L','g/dL'], Glucose:['mg/dL','mmol/L']};
if (typeof document !== 'undefined') {
  const el = id => document.getElementById(id);
  const panel = el('panel');
  let ar = location.hash === '#ar';
  const t = (en,arabic) => ar ? arabic : en;
  const add = (tag, text, parent = panel) => {
    const node = document.createElement(tag);
    node.textContent = text;
    parent.append(node);
    return node;
  };
  let dispose = () => {};
  function page(title) {
    dispose();
    dispose = () => {};
    panel.replaceChildren();
    const h = add('h2', title);
    h.tabIndex = -1;
    h.focus();
  }
  function action(label, fn, primary = false) {
    const b = add('button', label);
    b.type = 'button';
    if (primary) b.className = 'primary';
    b.onclick = fn;
  }
  const answers = [];
  const points = [];
  function ask(prompt, options, next) {
    page(prompt);
    options.forEach((label,i) => action(label, () => {
      answers.push([prompt,label]);
      next(i);
    }));
  }
  function start() {
    answers.length = 0;
    points.length = 0;
    document.documentElement.lang = ar ? 'ar' : 'en';
    document.documentElement.dir = ar ? 'rtl' : 'ltr';
    el('language').textContent = t('العربية','English');
    el('home').href = ar ? '/ar/homzdoctor/' : '/homzdoctor/';
    el('title').textContent = t('Prepare for a visit','حضّر للزيارة');
    el('scope').textContent = t('Adults 18+ · A checklist, not diagnosis or prescribing. No account. Answers stay in this tab. Reset or switch language to erase them.','للبالغين من ١٨ سنة · دليل للتحضير من غير تشخيص أو وصف علاج. من غير حساب. إجاباتك بتفضل في التبويب ده وبتتمسح لما تبدأ من جديد أو تغيّر اللغة.');
    el('urgent').textContent = t('Trouble breathing or speaking, inability to swallow, drooling, eye or neck swelling, confusion, unusual drowsiness or rapidly worsening severe symptoms? Call local emergency services now.','صعوبة تنفس أو كلام، عدم القدرة على البلع، سيلان لعاب، تورم حول العين أو بالرقبة، تشوش، نعاس غير معتاد أو أعراض شديدة بتسوء بسرعة؟ اتصل بالإسعاف فورًا.');
    el('reset').hidden = false;
    el('reset').textContent = t('Clear and restart','امسح وابدأ من جديد');
    el('refs').textContent = t('Sources (external links)','المصادر (روابط خارجية)');
    ask(t('Any of the emergency signs above?','في أي علامة من علامات الطوارئ اللي فوق؟'),
      [t('Yes or unsure','أيوه أو مش متأكد'),t('No · continue as an adult','لأ، أنا بالغ وهكمّل')], i => {
        if (!i) return page(t('Call local emergency services now. Do not wait for a test.','اتصل بالإسعاف فورًا من غير ما تستنى أي تحليل.'));
        topics();
      });
  }
  function topics() {
    answers.length = 1;
    ask(t('What would you like to discuss?','عايز تناقش إيه؟'),
      [t('Toothache','وجع أسنان'),t('Sore throat','وجع حلق'),t('Urinary symptoms','أعراض بولية'),t('Read a lab interval only','مقارنة نتيجة بالمدى المكتوب فقط'),
       t('View a radiograph and record a report','اعرض أشعة وسجّل ملاحظات التقرير'),
       t('Check medicine status by country','راجع تصنيف الدواء حسب البلد'),
       t('Clinician · open a local visit note','للطبيب · افتح مذكرة زيارة محلية')],
      i => {
        if (i === 6) return readNote();
        if (i === 5) return medicines(topics);
        if (i === 4) return viewer();
        if (i === 3) return report();
        ask(t('How long has this been going on?','الأعراض بقالها قد إيه؟'),
          [t('Up to two days','لحد يومين'),t('Over two days to a week','أكتر من يومين لحد أسبوع'),t('Over a week or recurring','أكتر من أسبوع أو بتتكرر')], d => risks(i,d));
      });
  }
  function risks(i,d) {
    const warning = [
      t('Fever, cheek or jaw swelling, pain on biting, red gums, bad taste or pain despite pain relief?','حرارة، تورّم الخد أو الفك، ألم مع العض، احمرار اللثة، طعم سيئ أو ألم مستمر رغم المسكّن؟'),
      t('High fever, chills, dehydration or weakened immunity?','حرارة عالية، رعشة، جفاف أو ضعف مناعة؟'),
      t('Fever or low temperature, chills, pain below the ribs or in the lower abdomen, blood in urine, worsening symptoms, pregnancy, male sex at birth, age 65+, catheter, diabetes or weakened immunity?','حرارة عالية أو منخفضة، رعشة، وجع تحت الضلوع أو أسفل البطن، دم في البول، تدهور، حمل، ذكر عند الولادة، ٦٥ سنة أو أكتر، قسطرة، سكري أو ضعف مناعة؟')
    ][i];
    ask(warning,[t('Yes or unsure','أيوه أو مش متأكد'),t('No','لأ')], r => {
      if (!r || (i === 2 && d)) return summary(i === 0
        ? t('Contact a dentist urgently today. Report any swelling and when it began.','تواصل مع طبيب أسنان بشكل عاجل النهارده واذكر التورّم ووقت بدايته.')
        : t('Seek urgent medical assessment today. Do not wait for a test.','اطلب تقييم طبي عاجل النهارده من غير ما تستنى تحليل.'));
      if (i === 0) return summary((d ? t('See a dentist promptly. ','راجع طبيب أسنان في أقرب وقت. ') : '') +
        t('Show the dentist which tooth hurts and whether hot or cold triggers pain. Ask what the exam shows and whether an X-ray would change treatment. Try soft food and avoid chewing on that side.','حدّد الضرس ووضّح تأثير السخن والبارد. اسأل عن نتيجة الكشف وهل الأشعة هتغيّر العلاج. اختار أكل طري وتجنّب المضغ على الناحية دي.'), true);
      if (i === 2) return summary(t('Discuss burning, frequency and urgency with a clinician. Ask whether a urine test would change care. It is not always needed. Seek urgent care if worse or no improvement within 48 hours of treatment or self-care.','ناقش الحرقان والتكرار والإلحاح مع الطبيب واسأل هل تحليل البول هيغيّر الخطة. مش دايمًا ضروري. اطلب تقييم عاجل لو الحالة ساءت أو مفيش تحسّن خلال ٤٨ ساعة من بدء العلاج أو الرعاية الذاتية.'),true);
      ask(t('Cough, runny nose or hoarseness?','كحة أو رشح أو بحة؟'),
        [t('Yes','أيوه'),t('No or unsure','لأ أو مش متأكد')], v => throat(v,d));
    });
  }
  function throat(v,d) {
    ask(t('Existing rapid group A strep test or throat culture?','عندك نتيجة اختبار سريع للميكروب السبحي مجموعة أ أو مزرعة لنفس الميكروب؟'),
      [t('No result or uncertain','مفيش نتيجة أو مش متأكد'),t('Positive','إيجابي'),t('Negative','سلبي')], result => {
        if (result === 1) return summary(t('Contact your clinician promptly with the positive report for antibiotic treatment review. Do not use leftover antibiotics.','تواصل سريعًا مع الطبيب بالنتيجة الإيجابية لمراجعة علاج المضاد الحيوي. ما تستخدمش مضاد متبقي.'));
        const advice = result === 2
          ? t('A negative test does not explain every cause. Ask about persistent symptoms and whether follow-up is needed.','النتيجة السلبية مش بتفسّر كل الأسباب. ناقش استمرار الأعراض والحاجة للمتابعة.')
          : v ? t('Ask whether a rapid group A strep test or throat culture would help distinguish causes.','اسأل هل اختبار الميكروب السبحي السريع أو مزرعة الحلق هيساعد في تحديد السبب.')
          : t('If the clinician finds clear viral features, group A strep testing is usually unnecessary.','لو الطبيب لاحظ علامات فيروسية واضحة، غالبًا اختبار الميكروب السبحي مش ضروري.');
        summary((d === 2 ? t('Arrange clinical review. ','احجز كشف للمتابعة. ') : '') + advice,true);
      });
  }
  function summary(advice, otc = false, extend = otc) {
    if (advice) points.push(advice);
    page(t('Points for your visit','نقط للزيارة'));
    points.forEach(note => add('p',note));
    if (otc) {
      add('h3',t('Over-the-counter information','معلومات عن الأدوية بدون وصفة'));
      add('p',t('Ask a pharmacist whether paracetamol is suitable for pain. Check local availability, allergies, pregnancy, liver or kidney problems, body weight and other medicines first. Follow the label. Never combine products containing paracetamol.','اسأل الصيدلي هل الباراسيتامول مناسب للألم. راجع إتاحته محليًا والحساسية والحمل ومشاكل الكبد والكلى والوزن وباقي الأدوية الأول. اتّبع النشرة وما تجمعش مستحضرين فيهم باراسيتامول.'));
    }
    add('p',t('Prescription decisions require a clinician. Show them this screen. No request has been sent.','قرار الدواء بوصفة للطبيب. ورّيه الشاشة دي. مفيش طلب اتبعت.'));
    const notes = add('ul','');
    answers.slice(1).forEach(([q,a]) => add('li',q+' — '+a,notes));
    if (extend) {
      action(t('Compare an existing lab interval','قارن نتيجة تحليل موجودة'),report);
      action(t('Review a radiograph','راجع صورة أشعة'),viewer);
      action(t('Medicine status by country','تصنيف الدواء حسب البلد'),()=>medicines(()=>summary('',otc,true)));
    }
    action(t('Prepare a private review note','جهّز مذكرة مراجعة خاصة'),
      ()=>reviewNote(()=>summary('',otc,extend)),true);
    const warning = add('small',t('Printing includes your answers. Use a private device and destination.','الطباعة تشمل إجاباتك. استخدم جهاز ووجهة طباعة خاصة.'));
    warning.className = 'screen-only';
    action(t('Print or save a clinician copy locally','اطبع أو احفظ نسخة للطبيب على جهازك'),()=>window.print());
  }
  function readNote() {
    page(t('Review a local visit note','مراجعة مذكرة زيارة محلية'));
    add('p',t('Open a patient-selected visit-note.txt here only. It may be edited or incomplete. Verify the original information independently. Nothing enters the clinical queue.','افتح ملف visit-note.txt اللي اختاره المريض هنا فقط. ممكن يكون متعدّل أو ناقص. راجع المعلومات الأصلية بنفسك. مفيش حاجة بتدخل قائمة المراجعة الطبية.'));
    const file=add('input','',add('label',t('Visit note · TXT','مذكرة الزيارة · TXT')));
    file.type='file';
    file.accept='.txt,text/plain';
    file.autocomplete='off';
    const out=add('pre','');
    out.className='note-preview';
    out.dir='auto';
    let ticket=0;
    dispose=()=>{ticket++;out.textContent='';};
    file.onchange=async()=>{
      const current=++ticket;
      out.textContent='';
      const f=file.files[0];
      file.value='';
      if (!f) return;
      try {
        if (f.size>65536) throw Error();
        const note=await f.text();
        if (current!==ticket) return;
        if (!isVisitNote(note)) throw Error();
        out.textContent=note;
      } catch {
        if (current===ticket) out.textContent=t('Choose an exported visit note up to 64 KiB.','اختار مذكرة مصدّرة حجمها لحد ٦٤ كيلوبايت.');
      }
    };
    action(t('Close and clear','إغلاق ومسح'),start);
  }
  function reviewNote(back,medicine) {
    page(t('Prepare a review note','تحضير مذكرة للمراجعة'));
    const title=t('Patient-prepared note · no diagnosis or prescription','مذكرة أعدّها المريض · بدون تشخيص أو وصفة');
    const clinician=t('Licensed clinician','طبيب مرخّص');
    const pharmacist=t('Pharmacist','صيدلي');
    const dentist=t('Dentist','طبيب أسنان');
    const reason=medicine ? (medicine.status==='Rx'
      ? t('Review the need for this prescription-only medicine and alternatives. No prescription requested automatically.','مراجعة الحاجة للدواء اللي بيتصرف بوصفة والبدائل. مفيش طلب وصفة تلقائي.')
      : t('Check this non-prescription product for allergies, interactions and duplicate ingredients before use.','مراجعة الحساسية والتداخلات وتكرار المواد الفعّالة قبل استخدام المنتج غير الوصفي.'))
      : t('Please review the reported history and decide what further examination or tests would change care.','برجاء مراجعة التاريخ المذكور وتحديد الكشف أو الفحوص اللي هتغيّر الخطة.');
    const fixed = medicine ? [medicine.product,medicine.code+' · '+medicine.status+' · '+medicine.citation,reason] : [reason];
    const destination = add('select','',add('label',t('Prepared for · no sending','المذكرة موجّهة إلى · بدون إرسال')));
    const roles = medicine?.status==='Rx' ? [clinician] : medicine ? [pharmacist,clinician] : [clinician,dentist];
    roles.forEach(role=>destination.add(new Option(role,role)));
    destination.value=roles[0];
    add('p',t('Choose which details to include. The saved text stays outside this page after reset. Keep the file private. No image, file name, search text or contact information is included.','اختار التفاصيل اللي عايز تضيفها. الملف المحفوظ بيفضل موجود بعد المسح. احفظه في مكان خاص. مفيش صورة أو اسم ملف أو نص بحث أو بيانات اتصال في المذكرة.')).className='screen-only';
    const checks=[];
    const entries=answers.slice(1).map(([q,a])=>q+' — '+a);
    if (!medicine) entries.push(...points);
    if (entries.length) {
      const box=add('fieldset','');
      box.className='screen-only';
      add('legend',t('Optional details','تفاصيل اختيارية'),box);
      for (const text of entries) {
        const row=add('label','',box);
        const check=add('input','',row);
        check.type='checkbox';
        check.autocomplete='off';
        check.checked=false;
        add('span',text,row);
        checks.push(check);
      }
    }
    const preview=add('pre','');
    preview.className='note-preview';
    preview.setAttribute('aria-live','polite');
    const refresh=()=>{
      const selected=entries.filter((_,i)=>checks[i].checked);
      preview.textContent=[title,destination.value,...fixed,...selected,
        t('Self-reported information may be incomplete. Verify original records, allergies and current medicines.','المعلومات من المستخدم وقد تكون ناقصة. راجع المستندات الأصلية والحساسية والأدوية الحالية.')].join('\n\n');
    };
    destination.onchange=refresh;
    checks.forEach(check=>check.onchange=refresh);
    refresh();
    action(t('Save this preview as text','احفظ المعاينة دي كملف نصي'),()=>{
      refresh();
      const blob=new Blob(['\uFEFF',preview.textContent],{type:'text/plain;charset=utf-8'});
      if (blob.size>65536) {
        preview.textContent=t('Select fewer details or print this note.','اختار تفاصيل أقل أو اطبع المذكرة.');
        return;
      }
      const url=URL.createObjectURL(blob);
      try {
        const link=document.createElement('a');
        link.href=url;
        link.download='visit-note.txt';
        link.click();
      } finally {setTimeout(()=>URL.revokeObjectURL(url),1000);}
    },true);
    action(t('Print the preview','اطبع المعاينة'),()=>window.print());
    action(t('Back without sending','رجوع بدون إرسال'),back);
  }
  function medicines(back,initialCountry='EG') {
    page(t('Medicine label examples','أمثلة لتصنيفات الأدوية'));
    add('p',t('Reference only. Match country, product, strength and form. These are label strengths, not doses. Availability and rules can change. Unlisted items have unknown status here.','مرجع فقط. طابق البلد والمنتج والتركيز والشكل. الأرقام تركيزات وليست جرعات. التوافر والقواعد ممكن تتغير. أي منتج مش مذكور تصنيفه هنا غير معروف.'));
    const rows = [
      ...egyptOTC.map(([page,product])=>['EG',product,'OTC','EDA · June 2026 · p.'+page,
        'https://edaegypt.gov.eg/media/3sahxlf0/%D9%82%D8%A7%D8%A6%D9%85%D8%A9-%D8%A7%D9%84%D8%A3%D8%AF%D9%88%D9%8A%D8%A9-%D8%BA%D9%8A%D8%B1-%D8%A7%D9%84%D9%88%D8%B5%D9%81%D9%8A%D8%A9-%D9%8A%D9%88%D9%86%D9%8A%D9%88-2026_.pdf#page='+page]),
      ['US', 'Tylenol Extra Strength · Acetaminophen 500 mg · film-coated tablet', 'OTC', 'DailyMed · NDC 50580-108', 'https://www.dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=3f653262-b931-7d42-e063-6394a90adddd'],
      ['US', 'Amoxicillin 500 mg · capsule', 'Rx', 'DailyMed · NDC 72789-254', 'https://www.dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=18a4f555-a537-4c40-9bb2-dc3bd782fa27']
    ];
    const country = add('select','',add('label',t('Country of supply','بلد الصرف')));
    country.add(new Option(t('Egypt','مصر'),'EG'));
    country.add(new Option(t('United States','الولايات المتحدة'),'US'));
    const search=add('input','',add('label',t('Brand or ingredient in English · do not enter personal details','اسم المنتج أو المادة بالإنجليزية · بدون بيانات شخصية')));
    Object.assign(search,{type:'search',autocomplete:'off',maxLength:80,spellcheck:false,dir:'ltr'});
    const count=add('p','');
    count.setAttribute('role','status');
    action(t('Back','رجوع'),back);
    const output = add('div','');
    output.className='medicine-list';
    search.oninput = country.onchange = () => {
      const tokens=(search.value||'').trim().toLowerCase().split(/\s+/);
      const available=rows.filter(([code])=>code===country.value);
      const results=available.filter(([,product])=>tokens.every(token=>product.toLowerCase().includes(token)));
      count.textContent=results.length ? results.length+' / '+available.length+t(' selected labels · verify the exact pack',' من المنتجات المختارة · طابق العبوة بدقة') :
        t('No match here. Status unknown. Check with your pharmacist.','لا توجد مطابقة هنا. التصنيف غير معروف. راجع الصيدلي.');
      output.replaceChildren();
      for (const [,product,status,citation,url] of results) {
        add('h3',product,output).dir = 'ltr';
        add('p',status === 'Rx' ? t('Rx · Prescription only. Discuss with a licensed prescriber.','Rx · بوصفة فقط. راجع طبيب مرخّص.') :
          t('OTC · Non-prescription. Ask a pharmacist about suitability.','OTC · بدون وصفة. راجع الصيدلي للتأكد من الملاءمة.'),output);
        const review=add('button',status==='Rx'
          ? t('Prepare prescriber review','جهّز مراجعة للطبيب')
          : t('Prepare pharmacist check','جهّز مراجعة للصيدلي'),output);
        review.setAttribute('aria-label',review.textContent+' · '+product);
        const code=country.value;
        review.onclick=()=>reviewNote(()=>medicines(back,code),{product,code,status,citation});
        add('a',citation,output).href = url;
      }
    };
    country.value=initialCountry;
    country.onchange();
    add('p',t('Acetaminophen and paracetamol are the same ingredient. Do not combine products containing it. US classifications do not establish status in Egypt.','أسيتامينوفين وباراسيتامول نفس المادة. ما تجمعش منتجات بتحتوي عليها. التصنيف الأمريكي مش دليل على التصنيف المصري.'));
    add('a',t('Atlas product identifiers · separate reference','معرّفات المنتجات في أطلس · مرجع منفصل')).href='/homzdoctor/medicine-reference/';
  }
  function viewer() {
    page(t('View an existing radiograph','عرض صورة أشعة موجودة'));
    add('p',t('Choose a de-identified PNG or JPEG export only, up to 12 MiB and 16 megapixels. Remove names and visible identifiers first. No upload or automatic interpretation. Preview may be resampled. Use the original for clinical review.','اختار نسخة PNG أو JPEG لحد ١٢ ميجابايت و١٦ ميجابكسل بعد إزالة الأسماء والبيانات الظاهرة. من غير رفع أو تفسير تلقائي. المعاينة ممكن تتصغّر. استخدم الأصل للمراجعة الطبية.'));
    const file = add('input','',add('label',t('Local file','صورة على جهازك')));
    file.type = 'file';
    file.accept = 'image/jpeg,image/png';
    file.autocomplete = 'off';
    const status = add('p','');
    status.setAttribute('role','status');
    const canvas = add('canvas','');
    canvas.setAttribute('aria-label',t('Radiograph preview','معاينة الأشعة'));
    const controls = add('div','');
    canvas.hidden = controls.hidden = true;
    let bitmap, revision=0;
    const quality=add('p','',controls);
    quality.className='quality';
    quality.setAttribute('role','status');
    function inspectPreview() {
      // Inspect the unadjusted full-frame preview once, never a user-adjusted crop.
      const ctx=canvas.getContext('2d');
      if (!ctx.getImageData) return;
      const stats=previewMetrics(ctx.getImageData(0,0,canvas.width,canvas.height).data);
      if (!stats) {
        quality.textContent=t('No opaque pixels to inspect. Check the original export.','مفيش بكسلات معتمة للفحص. راجع التصدير الأصلي.');
        return;
      }
      const checks=[];
      if (stats.span<32) checks.push(t('narrow tonal range','نطاق درجات ضيق'));
      if (stats.extremes>=50) checks.push(t('many near-black or near-white pixels','نسبة كبيرة قريبة من الأسود أو الأبيض'));
      if (Math.min(bitmap.width,bitmap.height)<512) checks.push(t('small image dimensions','أبعاد صورة صغيرة'));
      const metrics=t('Preview · brightness P5–P95','المعاينة · السطوع من المئين ٥ إلى ٩٥')+
        ' '+stats.low+'–'+stats.high+'/255 · '+stats.extremes.toFixed(1)+'% '+
        t('near black or white.','قريبة من الأسود أو الأبيض.');
      quality.textContent=[metrics,checks.join(' · '),
        t('Technical indicators only. Borders can affect them. They cannot establish diagnostic quality or the need for repeat imaging.','مؤشرات تقنية بس. الحواف ممكن تأثر عليها. ما تحدّدش صلاحية الصورة للتشخيص أو الحاجة لإعادة الأشعة.')].filter(Boolean).join(' ');
    }
    function clear() {
      revision++;
      quality.textContent='';
      if (bitmap) bitmap.close();
      bitmap = null;
      canvas.width = 0;
      canvas.hidden = controls.hidden = true;
    }
    dispose = clear;
    function slider(label,min,max,initial) {
      const input = add('input','',add('label',label,controls));
      Object.assign(input,{type:'range',min,max,value:initial,dir:'ltr',oninput:draw});
      return input;
    }
    const zoom = slider(t('Zoom (%)','تكبير (%)'),100,500,100);
    const left = slider(t('Horizontal position when zoomed','تحريك أفقي بعد التكبير'),0,100,50);
    const top = slider(t('Vertical position when zoomed','تحريك رأسي بعد التكبير'),0,100,50);
    const brightness = slider(t('Brightness','الإضاءة'),30,200,100);
    const contrast = slider(t('Contrast','التباين'),30,250,100);
    function draw() {
      if (!bitmap) return;
      const ctx = canvas.getContext('2d');
      const crop = viewport(bitmap.width,bitmap.height,zoom.value/100,+left.value,+top.value);
      ctx.drawImage(bitmap,...crop,0,0,canvas.width,canvas.height);
      if (+brightness.value === 100 && +contrast.value === 100) return;
      const data=ctx.getImageData(0,0,canvas.width,canvas.height);
      const a=brightness.value/100, b=contrast.value/100;
      for(let i=0;i<data.data.length;i++) if (i%4!==3) data.data[i]=(data.data[i]*a-128)*b+128;
      ctx.putImageData(data,0,0);
    }
    function defaults() {
      zoom.value = brightness.value = contrast.value = 100;
      left.value = top.value = 50;
      draw();
    }
    const resetView=add('button',t('Reset view','رجّع العرض الأصلي'),controls);
    resetView.onclick=defaults;
    function choice(label,options) {
      const select=add('select','',add('label',label,controls));
      select.add(new Option('—',''));
      options.forEach(item=>select.add(new Option(item,item)));
      return select;
    }
    const region=choice(t('Region','المنطقة'),[t('Teeth or jaw','أسنان أو فك'),t('Chest','صدر'),t('Bone or joint','عظم أو مفصل'),t('Other','أخرى')]);
    const result=choice(t('What does the written report say?','إيه المكتوب في التقرير؟'),[
      t('No report or unclear','مفيش تقرير أو غير واضح'),t('Finding described','ملاحظة مذكورة'),
      t('No finding reported','لا توجد ملاحظات بالتقرير'),t('Limited quality or incomplete','الجودة محدودة أو الفحص ناقص'),
      t('Urgent review requested','مطلوب مراجعة عاجلة')]);
    const followUp=choice(t('Next step in the formal report','الخطوة المذكورة في التقرير'),[
      t('Not stated','غير مذكورة'),t('Compare prior studies','المقارنة بفحوص سابقة'),t('Additional views requested','مطلوب صور إضافية'),
      t('Specialist review','مراجعة مختص')]);
    const save=add('button',t('Add report note without image','أضف ملاحظة التقرير بدون الصورة'),controls);
    save.onclick=()=>{
      if (!bitmap || !region.value || !result.value) {
        status.textContent=t('Choose a region and report entry.','اختار المنطقة وحالة التقرير.');
        status.focus();
        return;
      }
      answers.push([t('Radiograph report · user entry','تقرير الأشعة · إدخال المستخدم'),region.value+' — '+result.value]);
      if (quality.textContent) answers.push([t('Automatic preview check','فحص آلي للمعاينة'),quality.textContent]);
      if (followUp.value) answers.push([t('Report follow-up','متابعة حسب التقرير'),followUp.value]);
      const urgent = result.selectedIndex===5;
      if (urgent) points.length = 0;
      summary(urgent ? t('Follow the urgent report instructions now. Do not delay for more tests.','اتّبع تعليمات التقرير العاجلة فورًا من غير انتظار فحوص تانية.') :
        t('Take the original image and formal report to review. Ask if the view covers the symptomatic area and whether comparison with earlier images would change the next step.','خد الصورة الأصلية والتقرير للمراجعة. اسأل هل الأشعة شاملة مكان الأعراض وهل المقارنة بصور أقدم هتغيّر الخطوة الجاية.'),false,!urgent);
    };
    status.tabIndex=-1;
    file.onchange=async()=>{
      clear();
      const ticket=revision;
      region.value=result.value=followUp.value='';
      const f=file.files[0];
      file.value='';
      if (!f) {status.textContent='';return;}
      status.textContent=t('Opening locally…','فتح على الجهاز…');
      try {
        if (f.size>12*1024*1024) throw Error();
        const header=imageHeader(new Uint8Array(await f.arrayBuffer()));
        if (ticket!==revision) return;
        if (!header || header.type!==f.type) throw Error();
        const decoded=await createImageBitmap(f);
        if (ticket!==revision) {decoded.close();return;}
        bitmap=decoded;
        const scale=Math.min(1,1200/Math.max(bitmap.width,bitmap.height));
        canvas.width=Math.max(1,Math.round(bitmap.width*scale));
        canvas.height=Math.max(1,Math.round(bitmap.height*scale));
        defaults();
        inspectPreview();
        canvas.hidden=controls.hidden=false;
        status.textContent=bitmap.width+' × '+bitmap.height+' px';
      } catch {
        if (ticket!==revision) return;
        clear();
        status.textContent=t('Cannot preview. Check size, format and image dimensions.','تعذّر عرض الصورة. راجع الحجم والصيغة والأبعاد.');
      }
    };
    action(t('Cancel viewing','إلغاء العرض'),()=>points.length ? summary('',false,true) : topics());
  }
  function report() {
    page(t('Read a two-sided lab interval','قارن بمدى تحليل له حد أدنى وأقصى'));
    add('p',t('Use exact numbers from one report only. No < or > results. Follow critical alerts immediately. A value in range does not rule out illness.','استخدم أرقام دقيقة من نفس التقرير فقط من غير علامات أكبر أو أصغر. اتّبع تعليمات النتائج الحرجة فورًا. وجود النتيجة داخل المدى لا ينفي المرض.'));
    function field(label,options) {
      const node = add(options ? 'select':'input','',add('label',label));
      node.autocomplete = 'off';
      if (options) options.forEach(v => node.add(new Option(v || '—',v)));
      else {node.inputMode = 'decimal';node.maxLength = 20;node.dir = 'ltr';}
      return node;
    }
    const name = field(t('Test','التحليل'),['',...Object.keys(allowed)]);
    const units = ['',...Object.values(allowed).flat()];
    const unit = field(t('Result unit','وحدة النتيجة'), units);
    const rangeUnit = field(t('Reference unit','وحدة المدى'),units);
    const numbers = [t('Result','النتيجة'),t('Lower limit','أقل قيمة'),t('Upper limit','أعلى قيمة')].map(label=>field(label));
    const message = add('p','');
    message.setAttribute('role','alert');
    action(t('Compare','قارن'),()=>{
      const result = compareReport(name.value,unit.value,rangeUnit.value,numbers.map(n=>n.value));
      if (!result) {
        message.textContent = t('Check both units, test and limits. Use a decimal point, no separators or qualifiers.','راجع الوحدتين والتحليل والحدود. استخدم نقطة عشرية من غير فواصل أو علامات.');
        return;
      }
      const [v,l,h] = result.values;
      answers.push([name.value, v+' '+unit.value+' ('+l+'–'+h+')']);
      summary([t('Below','أقل من'),t('Within','داخل'),t('Above','أعلى من')][result.flag+1] +
        t(' the printed interval. This comparison cannot determine urgency or diagnosis. Ask whether symptoms, medicines or timing affect the result.',' المدى المكتوب. المقارنة لا تحدد درجة الاستعجال أو التشخيص. اسأل عن تأثير الأعراض والأدوية وتوقيت التحليل على النتيجة.'),false,true);
    },true);
  }
  el('language').onclick = () => { ar = !ar; start(); };
  el('reset').onclick = start;
  window.addEventListener('pagehide',start);
  start();
}

// Accept only common still-image headers; bound dimensions before calling a decoder.
export function imageHeader(bytes) {
  const u16 = i => bytes[i] * 256 + bytes[i+1];
  const u32 = i => u16(i) * 65536 + u16(i+2);
  const shape = (width,height,type) => width>0 && height>0 && width<=8192 && height<=8192 &&
    width*height <= 16000000 ? {width,height,type} : null;
  if (bytes.length>=33 && u32(0)===0x89504e47 && u32(4)===0x0d0a1a0a &&
      u32(8)===13 && u32(12)===0x49484452) return shape(u32(16),u32(20),'image/png');
  if (u16(0)!==0xffd8) return null;
  for (let i=2; i+9<bytes.length && bytes[i]===255;) {
    const marker=bytes[i+1], len=u16(i+2);
    if (len<2 || i+2+len>bytes.length || marker===218 || marker===217) return null;
    if ([192,193,194].includes(marker) && len>=8) return shape(u16(i+7),u16(i+5),'image/jpeg');
    i+=len+2;
  }
  return null;
}
export function viewport(width,height,zoom,x,y) {
  const w = width / zoom, h = height / zoom;
  return [(width-w)*x/100,(height-h)*y/100,w,h];
}

// EDA June 2026 non-prescription list. One-based PDF page, exact identity fields only.
export const egyptOTC = [
  [1,"Nerhafluks 20 mg Famotidine Oro-dispersible Film 20 mg"],
  [1,"Rani-F Famotidine Effervescent granules 0.02 gm"],
  [1,"Antopral 20 mg Pantoprazole Gastro-resistant Coated Tablets 20 mg"],
  [1,"Delpanto 20 mg Pantoprazole Enteric Film Coated Tablet 20 mg"],
  [2,"Perloc 20 mg Pantoprazole Delayed Release Enteric Coated Tablets 20 mg"],
  [2,"Healsec 20 mg Omeprazole Hard gelatin capsules containing enteric coated pellets 20 mg"],
  [2,"Napizole 20 mg Omeprazole Hard gelatin capsules containing enteric coated pellets 20 mg"],
  [2,"Esomeprazole -Eva Pharma Esomeprazole Enteric Coated Tablet 20 mg"],
  [2,"Esomeprazole Eva Pharma 20 mg Esomeprazole Delayed Release Granules for Oral Suspension 20 mg"],
  [4,"Rasecasec Racecadotril Hard Gelatin Capsules 100 mg"],
  [4,"Imodium Instants Loperamide Hydrochloride Oro-dispersible tablets 2 mg"],
  [4,"Lactulose HEK Lactulose Oral syrup 67 g / 100 ml"],
  [4,"Duphalac® Lactulose Syrup 667 mg / ml"],
  [4,"Egycusate Docusate Sodium Oral Syrup 20 mg / 5 ml"],
  [5,"Mebefac Mebeverine Hydrochloride Sustained Release Film Coated Tablets 200 mg"],
  [5,"Duspatalin Retard Mebeverine Hydrochloride Modified release capsules 200 mg"],
  [5,"Spasmomen Otilonium Bromide Film Coated Tablets 40 mg"],
  [5,"Buscopan® Hyoscine – N – Butyl Bromide Sugar Coated Tablets 10 mg"],
  [5,"Spasulance Simethicone Oro-dispersible film 62.5 mg"],
  [5,"Flaticon Simethicone Oral Strip 62.5 mg"],
  [7,"Trimcopent Triamcinolone Acetonide Micronized Metered Nasal Spray 55 mcg/spray"],
  [7,"Flixonase Fluticasone Propionate micronized Nasal Spray 0.05 mg"],
  [7,"Ticanase Fluticasone Propionate (D90 NMT 45 µm) Nasal Spray 50 mcg"],
  [7,"Avamys Fluticasone Furoate micronized Nasal Spray 27.5 mcg"],
  [7,"Otrivin 0.1% Xylometazoline Hydrochloride Nasal drops 1 mg / ml"],
  [8,"Otrivin 0.05% Xylometazoline Hydrochloride Nasal Drops 0.5 mg /1ml"],
  [8,"Otrivin 0.1% Xylometazoline Hydrochloride Adult Nasal Spray 0.10%"],
  [8,"Normifrin Oxymetazoline HCl Nasal spray 0.5 mg/1 ml"],
  [8,"Oxymet 0.05% Oxymetazoline HCl Nasal Drops 0.5 mg/1 ml"],
  [8,"Oxymet 0.025% Oxymetazoline HCl Nasal Drops 0.25 mg /1 ml"],
  [9,"Levohistam Levocetirizine Dihydrochloride Film Coated Tablets 5 mg"],
  [9,"Xaltec Levocetirizine Dihydrochloride Tablets 5 mg"],
  [9,"Levohistam Levocetirizine Dihydrochloride Syrup 5mg/10ml"],
  [9,"Levohistam Levocetirizine Dihydrochloride Oral drops 5mg/1ml"],
  [9,"Lergicare 5 mg / ml Levocetirizine Dihydrochloride Oral Drops, Solution 5 mg / 1ml"],
  [9,"Lergicare Levocetirizine Dihydrochloride Oral Solution 2.5 mg / 5 ml"],
  [9,"Lergicare Levocetirizine Dihydrochloride Film Coated Tablets 5 mg"],
  [9,"Levoctivan Levocetirizine Dihydrochloride Film Coated Tablets 5 mg"],
  [9,"Levoctivan Levocetirizine Dihydrochloride Oral Solution 2.5 mg/5 ml"],
  [9,"Levcet Levocetirizine Dihydrochloride Melt in mouth tablets 5 mg"],
  [9,"Levcet® Levocetirizine Dihydrochloride Oral solution 2.5 mg / 5 ml"],
  [9,"Floracerta Levocetirizine Dihydrochloride Oro-dispersible Tablet 5 mg"],
  [10,"Histazine-1 Cetirizine dihydrochloride Tablets 10 mg"],
  [10,"Histazine-1 Cetirizine dihydrochloride Syrup 5 mg / 5 ml"],
  [10,"Zyrtec Cetirizine dihydrochloride Oral Solution 1 mg / 1ml"],
  [10,"Zyrtec Cetirizine dihydrochloride Oral drops 10 mg / 1ml"],
  [10,"Alerid Cetirizine dihydrochloride Film coated tablets 10 mg"],
  [10,"Claritine Loratadine (micronized) Chewable Tablets 5 mg"],
  [10,"Claritine Cool Mint Loratadine (micronized) Chewable Tablets 10 mg"],
  [10,"Claritine Loratadine Syrup 1 mg/ 1ml"],
  [11,"Claritine Loratadine Micronized D90 ≤ 10 µm Tablets 10 mg"],
  [11,"Mosedin Loratadine micronized Tablets 10 mg"],
  [11,"Mosedin® Loratadine (Micronized) Oral Syrup 5 mg/5ml"],
  [11,"Deslorat Desloratadine Film coated tablets 5 mg"],
  [11,"DESA Desloratadine Film Coated Tablets 5 mg"],
  [11,"Deslorat Desloratadine Syrup 2.5 mg / 5 ml"],
  [11,"Allerfen 120 mg Fexofenadine Hydrochloride Film Coated Tablets 120 mg"],
  [11,"Allerfen® 60 mg Fexofenadine Hydrochloride Film Coated Tablets 60 mg"],
  [11,"Telfast 180 mg Fexofenadine Hydrochloride Film Coated Tablets 180 mg"],
  [11,"Telfast 120 mg Fexofenadine Hydrochloride Film Coated Tablets 120 mg"],
  [11,"Telfast Fexofenadine Hydrochloride Oral suspension 30 mg / 5 ml"],
  [11,"Vanvast Fexofenadine Hydrochloride Oral Suspension 30 mg /5 ml"],
  [11,"Allerfen180 mg Fexofenadine Hydrochloride Film Coated Tablets 180 mg"],
  [12,"Ebastine-Borg Ebastine Film Coated Tablets 10 mg"],
  [12,"Evastine Ebastine Film Coated Tablets 10 mg"],
  [14,"Sinecod Butamirate Citrate Oral Syrup 0.15% W/V"],
  [14,"Tussistop Levodropropizine Syrup 30 mg/5ml"],
  [15,"Tussistop Levodropropizine Tablets 60 mg"],
  [15,"Omegacough Levodropropizine Syrup 30 mg/5ml"],
  [15,"Ivyronc Ivy leaf extract powder (Hedera helix L) Syrup 36 mg / 5 ml"],
  [17,"Ketofan Ketoprofen Topical Gel 2.5 gm /100 gm"],
  [18,"Stopadol Paracetamol Caplet 500 mg"],
  [18,"Stopadol 1000 mg Paracetamol Tablets 1000 mg"],
  [18,"Panadol Advance Paracetamol Film Coated Tablets 500 mg"],
  [18,"Paragesic Paracetamol Tablets 500 mg"],
  [19,"Mashparadol Paracetamol Tablets 1000 mg"],
  [20,"Doliprane Paracetamol Tablets 1000 mg"],
  [20,"Arkadolow 500 mg Paracetamol Film Coated Tablets 500 mg"],
  [20,"Arkadolow 1000 mg Paracetamol Tablets 1000 mg"],
  [20,"Fevano Paracetamol Syrup 200 mg/5ml"],
  [21,"Libradiclan Diclofenac Sodium Medicated Plaster 140 mg"],
  [21,"Voltaren Diclofenac Sodium Topical Emulgel 1 gm /100 gm"],
  [21,"Dolphin Diclofenac Sodium Topical Gel 3 gm/100 gm"],
  [22,"Flector EP Diclofenac epolamine Topical Gel 10 mg/1 gm"],
  [22,"Aspricarlo Acetylsalicylic Acid Chewable Tablets 81 mg"],
  [22,"Daktarin® Miconazole Nitrate Topical Cream 20 mg"],
  [22,"Daktarin® Miconazole Oral gel 20 mg / 1 gm"],
  [22,"Kenzo Ketoconazole Shampoo 2 gm /100 gm"],
  [24,"Melacryst Melatonin 1.5 mg Oro-dispersible film 1.5 mg"],
  [24,"Melacryst 3 mg Melatonin Oro-dispersible Film 3 mg"],
  [25,"Minoxigrow Minoxidil Topical Foam 5 gm/100 ml"],
  [25,"Performa Extra Strength Minoxidil Topical Aerosol Foam 50 mg/1 gm"],
  [25,"Performa Extra Strength 5% Minoxidil Topical Solution 5 gm /100 ml"],
  [25,"Regaine 2% Minoxidil Topical Solution 20 mg / ml"],
  [25,"Adapalene Adapalene Topical gel 1 mg / 1 gm"],
  [25,"Marpalene Adapalene Topical cream 1 mg / 1 gm"],
  [29,"Norpregna Ulipristal Acetate Tablets 30 mg"],
];


// Descriptive statistics of the exported preview, not an X-ray exposure model.
export function previewMetrics(bytes) {
  if (!bytes || !bytes.length || bytes.length%4) return null;
  const histogram=new Uint32Array(256);
  let n=0, extremes=0;
  for (let i=0;i<bytes.length;i+=4) {
    if (bytes[i+3]!==255) continue;
    const level=Math.round(bytes[i]*0.2126 + bytes[i+1]*0.7152 + bytes[i+2]*0.0722);
    histogram[level]++;
    n++;
    if (level<=4 || level>=251) extremes++;
  }
  if (!n) return null;
  function percentile(p) {
    let sum=0;
    for (let level=0;level<256;level++) {
      sum+=histogram[level];
      if (sum>=Math.ceil(n*p)) return level;
    }
    return 255;
  }
  const low=percentile(0.05),high=percentile(0.95);
  return {low,high,span:high-low,extremes:100*extremes/n};
}

export function isVisitNote(text) {
  const title=text.replace(/^\uFEFF/,'').split(/\r?\n/,1)[0];
  return ['Patient-prepared note · no diagnosis or prescription','مذكرة أعدّها المريض · بدون تشخيص أو وصفة'].includes(title) &&
    text.trim().length>title.length && !/[\u0000\u202a-\u202e\u2066-\u2069]/u.test(text);
}
