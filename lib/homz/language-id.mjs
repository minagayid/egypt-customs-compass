// Which language is this sentence in? A character-trigram identifier, built to answer the one
// question the fixed warning-pattern list cannot: the list reads English and Arabic, and a
// sentence in anything else screens to "routine, nothing matched", which is a check that could
// not read the words pretending to be a clean result.
//
// The guard next door answers "is this definitely not English or Arabic?" from a short word list,
// so a French sentence carrying none of those words is called readable. This module answers the
// other way round: what does the text look like, measured by the character sequences it is made of,
// compared with samples of each language the site serves. It is deliberately not a word list and
// not a model: no network, no dependency, no per-request cost, and the same answer for the same
// text on every isolate.
//
// What it can and cannot do is stated here rather than discovered later:
//   - It separates languages on text long enough to have a character profile, which for these
//     samples means roughly fifteen characters or more.
//   - A three-word phrase can score well for the wrong language, and a phrase written without
//     diacritics loses the strongest Latin-script evidence there is. Both are reported as low
//     confidence rather than resolved.
//   - It does not decide what to do about a low-confidence answer. That is the caller's policy:
//     this module says what it measured and how sure it is, and nothing else.

/* Sample text per language. These are the profile the identifier compares against, so they are
   kept in the open where a reviewer can read them and replace them with better samples. Each is
   ordinary prose and ordinary symptom descriptions, because that is what the site receives. */
export const SAMPLES = Object.freeze({
  en: `my knee hurts when i go up the stairs and it has been like this for two weeks
       i have had a sore throat since yesterday and a mild fever in the evening
       the pain started after i lifted something heavy at work
       i am taking medicine for blood pressure and i feel dizzy when i stand up
       my child has a rash on the arms and it is very itchy at night
       i cannot sleep because of the cough and my chest feels tight
       she has been vomiting since this morning and cannot keep water down
       the swelling in my ankle went down after i rested it for a day
       i have a headache behind my eyes and bright light makes it worse
       my tooth aches when i drink something cold and the gum is tender
       i feel short of breath when i walk quickly up the hill
       the doctor told me to come back if the fever did not go away
       i have been feeling tired for a month and i lost some weight
       my back pain gets worse when i sit for a long time
       there is a burning feeling when i pass urine`,
  ar: `ركبتي بتوجعني لما بطلع السلم وده بقاله اسبوعين
       عندي التهاب في الزور من امبارح وحرارة خفيفة بالليل
       الوجع بدا بعد ما شلت حاجة تقيلة في الشغل
       باخد دوا للضغط وبحس بدوخة لما اقف
       ابني عنده طفح في ايديه وبيهرش جدا بالليل
       مش قادر انام من الكحة وصدري بيتقفل
       بترجع من الصبح ومش قادرة تحتفظ بالميه
       الورم في كعب رجلي خف بعد ما ارتحت يوم
       عندي صداع ورا عيني والنور القوي بيزوده
       ضرسي بيوجعني لما اشرب حاجة ساقعة واللثة حساسة
       نفسي بيتقطع لما امشي بسرعة في الطلعة
       الدكتور قالي ارجع لو الحرارة ما نزلتش
       حاسس بتعب من شهر ونقصت شوية وزن
       ضهري بيوجعني اكتر لما اقعد كتير
       فيه حرقة لما بدخل الحمام`,
  fr: `mon genou me fait mal quand je monte les escaliers et cela dure depuis deux semaines
       j ai une angine depuis hier avec une petite fievre le soir
       la douleur a commence apres avoir porte quelque chose de lourd au travail
       je prends un medicament pour la tension et j ai des vertiges quand je me leve
       mon enfant a des boutons sur les bras et cela gratte beaucoup la nuit
       je ne peux pas dormir a cause de la toux et ma poitrine est serree
       elle vomit depuis ce matin et ne garde pas l eau
       le gonflement de la cheville a diminue apres un jour de repos
       j ai mal derriere les yeux et la lumiere forte aggrave la douleur
       ma dent me fait souffrir quand je bois quelque chose de froid
       je suis essouffle quand je marche vite en montant
       le medecin m a dit de revenir si la fievre ne passait pas
       je me sens fatigue depuis un mois et j ai perdu du poids
       mon dos me fait mal quand je reste assis longtemps
       cela brule quand je vais aux toilettes`,
  de: `mein knie tut weh wenn ich die treppe hinauf gehe und das seit zwei wochen
       ich habe seit gestern halsschmerzen und abends leichtes fieber
       der schmerz begann nachdem ich bei der arbeit etwas schweres gehoben habe
       ich nehme ein medikament gegen den blutdruck und mir wird schwindelig beim aufstehen
       mein kind hat einen ausschlag an den armen und nachts juckt es sehr
       ich kann wegen des hustens nicht schlafen und meine brust ist eng
       sie erbricht seit heute morgen und behalt kein wasser bei sich
       die schwellung am knochel ist nach einem tag ruhe zuruckgegangen
       ich habe kopfschmerzen hinter den augen und helles licht macht es schlimmer
       mein zahn schmerzt wenn ich etwas kaltes trinke und das zahnfleisch ist empfindlich
       mir fehlt die luft wenn ich schnell den berg hinauf gehe
       der arzt sagte ich soll wiederkommen wenn das fieber nicht verschwindet
       ich fuhle mich seit einem monat mude und habe etwas gewicht verloren
       mein rucken schmerzt wenn ich lange sitze
       es brennt wenn ich zur toilette gehe`,
  es: `me duele la rodilla cuando subo las escaleras y llevo asi dos semanas
       tengo dolor de garganta desde ayer y un poco de fiebre por la noche
       el dolor empezo despues de levantar algo pesado en el trabajo
       tomo medicina para la tension y me mareo cuando me levanto
       mi hijo tiene granos en los brazos y le pica mucho por la noche
       no puedo dormir por la tos y siento el pecho apretado
       ella vomita desde esta manana y no retiene el agua
       la hinchazon del tobillo bajo despues de descansar un dia
       tengo dolor detras de los ojos y la luz fuerte lo empeora
       me duele la muela cuando bebo algo frio y la encia esta sensible
       me falta el aire cuando camino rapido cuesta arriba
       el medico me dijo que volviera si la fiebre no se iba
       me siento cansado desde hace un mes y he perdido peso
       me duele la espalda cuando estoy sentado mucho tiempo
       siento ardor cuando voy al bano`,
  it: `mi fa male il ginocchio quando salgo le scale e va avanti da due settimane
       ho mal di gola da ieri e un po di febbre la sera
       il dolore e iniziato dopo aver sollevato qualcosa di pesante al lavoro
       prendo una medicina per la pressione e mi gira la testa quando mi alzo
       mio figlio ha delle macchie sulle braccia e di notte gli prudono molto
       non riesco a dormire per la tosse e sento il petto stretto
       lei vomita da stamattina e non tiene l acqua
       il gonfiore alla caviglia e diminuito dopo un giorno di riposo
       ho mal di testa dietro gli occhi e la luce forte lo peggiora
       mi fa male il dente quando bevo qualcosa di freddo e la gengiva e sensibile
       mi manca il fiato quando cammino veloce in salita
       il medico mi ha detto di tornare se la febbre non passava
       mi sento stanco da un mese e ho perso un po di peso
       mi fa male la schiena quando sto seduto a lungo
       sento bruciore quando vado in bagno`,
  tr: `merdiven cikarken dizim agriyor ve iki haftadir boyle
       dun den beri bogazim agriyor ve aksamlari hafif atesim var
       agri is yerinde agir bir sey kaldirdiktan sonra basladi
       tansiyon icin ilac kullaniyorum ve ayaga kalkinca basim donuyor
       cocugumun kollarinda dokuntu var ve geceleri cok kasiniyor
       oksurukten uyuyamiyorum ve gogsum sikisiyor
       bu sabahtan beri kusuyor ve suyu tutamiyor
       ayagimdaki sislik bir gun dinlendikten sonra indi
       gozlerimin arkasinda bas agrisi var ve parlak isik kotulestiriyor
       soguk bir sey ictigimde disim agriyor ve dis etim hassas
       yokusu hizli cikarken nefesim kesiliyor
       doktor ates gecmezse geri gelmemi soyledi
       bir aydir kendimi yorgun hissediyorum ve biraz kilo kaybettim
       uzun sure oturunca sirtim agriyor
       tuvalete giderken yanma hissediyorum`,
  ur: `جب میں سیڑھیاں چڑھتا ہوں تو گھٹنے میں درد ہوتا ہے اور یہ دو ہفتوں سے ہے
       کل سے گلے میں خراش ہے اور شام کو ہلکا بخار ہوتا ہے
       کام پر بھاری چیز اٹھانے کے بعد درد شروع ہوا
       میں بلڈ پریشر کی دوا لیتا ہوں اور کھڑے ہونے پر چکر آتا ہے
       میرے بچے کے بازوؤں پر ددانے ہیں اور رات کو بہت خارش ہوتی ہے
       کھانسی کی وجہ سے سو نہیں سکتا اور سینہ تنگ محسوس ہوتا ہے
       وہ صبح سے قے کر رہی ہے اور پانی بھی نہیں رکھ پا رہی
       ٹخنے کی سوجن ایک دن آرام کے بعد کم ہو گئی
       آنکھوں کے پیچھے سر میں درد ہے اور تیز روشنی سے بڑھ جاتا ہے
       ٹھنڈا پانی پینے پر دانت میں درد ہوتا ہے اور مسوڑھا نرم ہے
       تیز چڑھائی پر سانس پھول جاتا ہے
       ڈاکٹر نے کہا کہ بخار نہ اترے تو واپس آنا
       ایک مہینے سے تھکاوٹ محسوس کرتا ہوں اور وزن کم ہوا ہے
       زیادہ دیر بیٹھنے پر کمر میں درد ہوتا ہے
       پیشاب کرتے وقت جلن محسوس ہوتی ہے`,
  fa: `وقتی از پله بالا می روم زانویم درد می کند و دو هفته است که اینطور است
       از دیروز گلودرد دارم و شبها تب خفیف دارم
       درد بعد از بلند کردن یک چیز سنگین در محل کار شروع شد
       برای فشار خون دارو می خورم و وقتی بلند می شوم سرم گیج می رود
       بچه من روی بازوهایش دانه دارد و شبها خیلی خارش می کند
       به خاطر سرفه نمی توانم بخوابم و سینه ام تنگ است
       او از صبح استفراغ می کند و آب را هم نگه نمی دارد
       ورم مچ پا بعد از یک روز استراحت کم شد
       پشت چشمهایم درد دارم و نور شدید آن را بدتر می کند
       وقتی چیز سرد می خورم دندانم درد می کند و لثه ام حساس است
       وقتی تند از سربالایی بالا می روم نفسم می گیرد
       دکتر گفت اگر تب برطرف نشد برگردم
       یک ماه است که خسته هستم و کمی وزن کم کرده ام
       وقتی زیاد می نشینم کمرم درد می کند
       موقع ادرار کردن سوزش دارم`,
  hi: `जब मैं सीढ़ियाँ चढ़ता हूँ तो मेरे घुटने में दर्द होता है और यह दो हफ्ते से है
       कल से गले में खराश है और शाम को हल्का बुखार आता है
       काम पर भारी चीज उठाने के बाद दर्द शुरू हुआ
       मैं ब्लड प्रेशर की दवा लेता हूँ और खड़े होने पर चक्कर आता है
       मेरे बच्चे की बाहों पर दाने हैं और रात में बहुत खुजली होती है
       खांसी के कारण मैं सो नहीं पाता और सीना तंग लगता है
       वह सुबह से उल्टी कर रही है और पानी भी नहीं रख पा रही
       टखने की सूजन एक दिन आराम के बाद कम हो गई
       आँखों के पीछे सिर में दर्द है और तेज रोशनी से बढ़ जाता है
       ठंडा पीने पर दांत में दर्द होता है और मसूड़ा नरम है
       तेज चढ़ाई पर सांस फूल जाती है
       डॉक्टर ने कहा कि बुखार न उतरे तो वापस आना
       एक महीने से थकान महसूस होती है और वजन कम हुआ है
       ज्यादा देर बैठने पर कमर में दर्द होता है
       पेशाब करते समय जलन होती है`,
});

/* Trigram vector of a piece of text. Triples only, and that is a decision with evidence behind it:
   adding pairs raises the score of short phrases and, on the sample in
   tests/homz-language-id-evidence.mjs, turns one short Spanish phrase into a confident Italian one.
   A confident wrong answer is the failure this module exists to avoid, so the pairs are not used and
   short text is reported as low confidence instead. Letters only, lowercase, one space between words and a space
   at each word edge, so word-initial and word-final sequences count. */
export function trigrams(text) {
  const cleaned = String(text == null ? '' : text)
    .toLowerCase()
    .normalize('NFC')
    .replace(/[^\p{L}]+/gu, ' ')
    .trim();
  if (!cleaned) return new Map();
  const padded = ' ' + cleaned.replace(/ /g, '  ') + ' ';
  const counts = new Map();
  for (let i = 0; i + 3 <= padded.length; i += 1) {
    const gram = padded.slice(i, i + 3);
    counts.set(gram, (counts.get(gram) || 0) + 1);
  }
  return counts;
}

function unit(counts) {
  let total = 0;
  for (const value of counts.values()) total += value * value;
  const norm = Math.sqrt(total) || 1;
  const out = new Map();
  for (const [gram, value] of counts) out.set(gram, value / norm);
  return out;
}

function cosine(a, b) {
  let dot = 0;
  const [small, large] = a.size <= b.size ? [a, b] : [b, a];
  for (const [gram, value] of small) {
    const other = large.get(gram);
    if (other) dot += value * other;
  }
  return dot;
}

const PROFILES = new Map();
function profile(language) {
  if (!PROFILES.has(language)) PROFILES.set(language, unit(trigrams(SAMPLES[language])));
  return PROFILES.get(language);
}

export const LANGUAGES = Object.freeze(Object.keys(SAMPLES));

/* Cosine similarity a sentence needs before its best language is called an answer rather than a
   guess. Chosen by reading the scores in tests/homz-language-id.test.mjs, not by fitting them: at
   0.30 the long samples in every language land well clear, and short phrases fall below it, which
   is the honest outcome for a three-word phrase. */
export const THRESHOLD = 0.30;

/* How far the best language has to be ahead of the second before the answer counts as decided.
   0.06, not 0.02, and the margin is what stops a readable sentence being refused as another language.
   At 0.02 a dental sentence ("swelling under my jaw and a broken tooth") came within a hair of the
   floor for German, and on the 0.25 floor tried the same day it cleared it at 0.265 against 0.197 for
   English and came back with no level at all - a dental emergency unscreened. At 0.30 with 0.06 the
   same sentence is left to the pattern list, and the French, German, Spanish and mixed sentences in
   the suite are still refused.
   The floor stays 0.30 for the same reason: 0.25 bought recall on the held-out band (fr 21/23 against
   20/23, de 21/21 against 19/21, ru 20/23 against 14/23) and cost two English false refusals, and a
   false refusal costs a person their screening while a missed locale costs a label.
   tests/fixtures/homz-guard-refusals.json holds the record: 18 of 2,167 suite sentences refused, every
   one French, German, Spanish or mixed, none English. */
export const MIN_MARGIN = 0.06;

/* What the text looks like. Returns the ranking, the best language, its score and the margin over
   the runner-up. `confident` is this module's own claim about its answer, not a decision. */
export function identifyLanguage(text) {
  const vector = unit(trigrams(text));
  const ranked = LANGUAGES
    .map((language) => ({ language, score: Number(cosine(vector, profile(language)).toFixed(4)) }))
    .sort((a, b) => b.score - a.score);
  const best = ranked[0];
  const second = ranked[1] || { language: null, score: 0 };
  const margin = Number((best.score - second.score).toFixed(4));
  return {
    language: best.language,
    score: best.score,
    runnerUp: second.language,
    runnerUpScore: second.score,
    margin,
    confident: best.score >= THRESHOLD && margin >= MIN_MARGIN,
    ranked,
  };
}

/* The two questions the guard needs answered, kept separate so a caller can apply its own policy:
   what language is this, and does it read as one the pattern list handles. */
export function readsAs(text, languages = ['en', 'ar']) {
  const result = identifyLanguage(text);
  return { ...result, readable: result.confident && languages.includes(result.language) };
}
