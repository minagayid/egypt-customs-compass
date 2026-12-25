// The two decisions waiting for the reviewing doctor, kept as data so the page, the seed script and
// the tests read the same questions rather than three copies of them.
export const DECISIONS = [
  {
    id: 'post-extraction-bleeding',
    ref: '#65',
    question_en: 'Persistent bleeding after a tooth extraction: should the page raise the emergency bar, or say "care today", when the person only describes it as still bleeding?',
    question_ar: 'نزيف مستمر بعد خلع ضرس: الصفحة ترفع شريط الطوارئ، ولا تقول «رعاية النهاردة»، لما الشخص يوصفها إنها لسه بتنزف بس؟',
    options: [
      { value: 'emergency', label_en: 'Emergency bar: bleeding that has not stopped needs care now', label_ar: 'شريط طارئ: نزيف لسه ما وقفش محتاج رعاية دلوقتي' },
      { value: 'today_care', label_en: '"Care today": same day, not an emergency call', label_ar: '«رعاية النهاردة»: نفس اليوم، مش طوارئ' },
      { value: 'depends_on_wording', label_en: 'Depends on the wording: keep the split and write the rule', label_ar: 'حسب الصيغة: سيب الفرق واكتب القاعدة' },
    ],
    decision: null,
    history: [],
  },
  {
    id: 'real-review-path',
    ref: '#18',
    question_en: 'A case written on the public page is not stored and has no id, so no doctor can review it. What should the tool do about that?',
    question_ar: 'الحالة اللي بتتكتب على الصفحة العامة مش بتتخزن وملهاش معرّف، فمفيش دكتور يقدر يراجعها. الأداة تعمل إيه في الحالة دي؟',
    options: [
      { value: 'say_it_plainly', label_en: 'Say plainly that the public page cannot be reviewed', label_ar: 'قولها صريحة إن الصفحة العامة مش بتتراجع' },
      { value: 'clinic_only', label_en: 'Review exists only on a clinic deployment', label_ar: 'المراجعة موجودة بس على نسخة العيادة' },
      { value: 'build_storage', label_en: 'Build storage so a public case can be reviewed', label_ar: 'ابني تخزين عشان الحالة العامة تتراجع' },
    ],
    decision: null,
    history: [],
  },
];
