# What the fixed warning-pattern screen is, and what stands behind each rule

Written 25 December 2026, for the HomzDoctor floor. Every visitor gets this screen; the
model is a five-call-a-day upgrade that can only raise what the screen decided. So the
screen is the product, and a rule with nothing behind it is a rule that looks authoritative
and is not.

Two things to read before the table:

- **A rule matches words, never a person.** "Routine" from this screen means only that none
  of the patterns below were found in what was typed. It is not a clearance and the page
  says so.
- **The screen only escalates.** Nothing here can talk somebody out of seeking care. Where
  the table below says a rule is quieter than the guidance, that is a real gap, listed in
  the last section rather than hidden.

Sources were read on 25 December 2026. The quoted text is the recommendation the rule rests
on, not a paraphrase.

## The rules and what stands behind them

### Dental (13 rules)

Source for this whole family: **SDCEP, Management of Acute Dental Problems, "Categories of
care"** — <https://www.acutedentalproblems.sdcep.org.uk/supporting-tools/dental-practice-guide/categories-of-care/>.
SDCEP splits dental need into three categories with timescales: **Emergency** ("immediate
contact with a clinician, ideally within 60 minutes"), **Urgent** ("within 24 hours"), and
**Non-urgent** ("within 7 days"). Its Emergency list includes "oro-facial swelling that is
significant and worsening", "post-extraction bleeding that the patient is not able to
control with local measures", "dental conditions that have resulted in acute systemic
illness (e.g. chills, extreme shivering, increasing temperature, dehydration, lethargy) as a
result of dental infection", "severe trismus", and trauma including "a permanent tooth is
knocked out". Its Urgent list includes "dental and soft-tissue infections without a more
widespread systemic effect", "severe dental and facial pain ... that cannot be controlled by
the patient following self care advice", and "fractured teeth; tooth with dentine/pulp
exposure".

| rule | level | what it catches | what it cannot catch | status |
| --- | --- | --- | --- | --- |
| dental-airway | emergency | facial or jaw swelling **and** difficulty breathing, swallowing or opening the mouth | a swelling that is spreading but where the person has not yet noticed or mentioned airway difficulty | sourced — SDCEP Emergency: significant and worsening swelling, severe trismus; airway compromise escalates to 999 |
| dental-spreading-infection | emergency | facial or jaw swelling **and** a fever, chills, shivering, rigors, lethargy or dehydration | systemic illness described in words outside that list | sourced — SDCEP Emergency: acute systemic illness from dental infection. The systemic group was widened to SDCEP's own words on 25 December |
| dental-abscess-swelling | emergency | an abscess **and** facial or cheek swelling | an abscess with swelling described without the words "abscess" or "swelling" | sourced — SDCEP Emergency (significant worsening swelling) |
| dental-swelling-spreading | emergency | swelling that closes the eye, spreads down the neck, or is under the tongue | the same swelling described anatomically ("under my chin", "down my throat") without those phrases | sourced — SDCEP Emergency; airway risk |
| dental-bleeding | emergency | post-extraction bleeding that will not stop | bleeding the person controls with pressure but which restarts later | sourced — SDCEP Emergency: post-extraction bleeding the patient cannot control |
| dental-bleeding-continuing-signs | emergency | continuing post-extraction bleeding **and** swelling, fever, or difficulty swallowing or breathing | the same signs described separately in a different sentence the matcher does not join | sourced — SDCEP Emergency |
| dental-jaw-fracture | emergency | a broken jaw, or a hard blow to the jaw | a fracture after a fall the person does not connect to the jaw | sourced — SDCEP Emergency (trauma) |
| dental-avulsion | emergency | a tooth that came out on its own | a tooth loosened or moved but not out | sourced — SDCEP Emergency (dentoalveolar injury) |
| dental-abscess | urgent | the word abscess | an abscess described as "a gumboil" or "pus" without the word | sourced — SDCEP Urgent: dental and soft-tissue infection without systemic effect |
| dental-swelling-local | urgent | swelling around a tooth or gum **and** pain or an abscess | swelling with no pain mentioned | sourced — SDCEP Urgent |
| dental-swelling-face | emergency | facial, cheek or jaw swelling **and** a tooth problem | swelling the person attributes to something else (sinus, injury) | sourced — SDCEP Emergency: oro-facial swelling that is significant and worsening. Raised from urgent on 25 December |
| dental-pain-fever-swelling | urgent | severe tooth pain **and** fever **and** swelling | any one of the three alone at the wrong level | sourced — SDCEP Urgent, escalating on systemic signs |
| dental-pain-fever | urgent | severe tooth pain **and** fever | pain with chills or feeling generally unwell, without the word fever | sourced — SDCEP Urgent |
| dental-pain-persistent | urgent | severe or persistent tooth pain | pain the person calls "bad" or "annoying" rather than severe | sourced — SDCEP Urgent: severe pain not controlled by self care |
| dental-pulp | urgent | a broken tooth, exposed pulp, or toothache that wakes you at night | a cracked tooth with no pain described | sourced — SDCEP Urgent: dentine/pulp exposure |
| dental-bleeding-after-extraction | urgent | bleeding after an extraction | bleeding after a different dental procedure | sourced — SDCEP: urgent if controllable, emergency if not |
| dental-bleeding-continuing | urgent | bleeding that has not stopped after an extraction | the same, described as "oozing" | sourced — SDCEP Urgent |

### Chest, breathing and circulation

Source: **NHS, Chest pain** — <https://www.nhs.uk/conditions/chest-pain/>. "Call 999 if: you
get sudden pain or discomfort in your chest that does not go away … you get pain that
spreads to your left or right arm, or your neck, jaw, stomach or back … you have chest pain
and you feel sweaty, sick, light headed or short of breath."

Source: **NHS, Shortness of breath** — <https://www.nhs.uk/conditions/shortness-of-breath/>.
"Call 999 or go to A&E immediately if: you have severe difficulty breathing – you're gasping,
choking or not able to get words out – your chest feels tight or heavy …"

| rule | level | catches | cannot catch | status |
| --- | --- | --- | --- | --- |
| chest-pain-with-features | emergency | chest pain **and** breathlessness, sweating, or spread to arm or jaw | chest pain with nausea, light-headedness or a feeling of doom, which the NHS list also counts | sourced — NHS chest pain, 999 criteria; narrower in its feature list than the source |
| chest-pain | emergency | the words chest pain | whether the pain is exertional, new, or burning; it does not grade severity at all, which is why it now takes the loudest level the source gives it | sourced — NHS chest pain: chest pain that does not go away is a 999 call. Raised from urgent to emergency on 25 December |
| severe-breathlessness | emergency | severe breathlessness at rest | breathlessness at rest described without the word severe | sourced — NHS shortness of breath |
| breathless | urgent | the words breathless or short of breath | how fast it came on, and whether the person can speak in sentences | sourced as a symptom, deliberately quiet |
| anaphylaxis | emergency | face, tongue or throat swelling, or breathlessness after a medicine or food | anaphylaxis with no trigger named, or with only skin and gut symptoms | sourced — NHS anaphylaxis: "Call 999 if you think you or someone else is having an anaphylactic reaction" |

### Bleeding, consciousness, head and abdomen

Sources: **NHS, Vomiting blood** — <https://www.nhs.uk/conditions/vomiting-blood/> ("Call 999
or go to A&E if: you or your child are vomiting blood … and: feel generally unwell … confused
… faint or dizzy … have tummy pain … have black poo"). **NHS, Diarrhoea and vomiting** —
<https://www.nhs.uk/conditions/diarrhoea-and-vomiting/> (999 list includes green vomit and a
sudden, severe tummy ache). **NICE NG232, Head injury** —
<https://www.nice.org.uk/guidance/ng232/chapter/Recommendations> (risk factors for CT and
emergency-department assessment include GCS below 15, any loss of consciousness, any focal
deficit, suspected skull fracture, any seizure, any vomiting, and current anticoagulant
treatment). **St John Ambulance, CPR** —
<https://www.sja.org.uk/get-advice/first-aid-advice/unresponsive-casualty/> ("If someone is
unresponsive, you need to call 999 or 112 … and start CPR straight away"). **St John
Ambulance, Bleeding** — <https://www.sja.org.uk/get-advice/first-aid-advice/bleeding/>
("Ask a helper to call 999 or 112 for emergency help").

| rule | level | catches | cannot catch | status |
| --- | --- | --- | --- | --- |
| bleeding | emergency | heavy bleeding, blood in vomit, or black stool | bleeding described as "coffee ground vomit" without the word blood, or rectal bleeding described only as "blood on the paper" | sourced — NHS vomiting blood; the black-poo criterion is in the source |
| bleeding-uncontrolled | emergency | bleeding that will not stop | where the bleeding is from, and how much has been lost | sourced — St John Ambulance bleeding: call 999 for emergency help. Raised from urgent on 25 December |
| consciousness | emergency | loss of consciousness or a seizure | near-fainting, or a seizure described as "a fit" in a dialect the phrase list does not carry | sourced — SJA CPR for unresponsive; seizure alone is a 999 criterion in the NHS headache list |
| head-injury | urgent | head injury **and** vomiting, drowsiness or passing out | a head injury with none of those three but with another NICE risk factor, which the rule below now covers | sourced — NICE NG232 |
| head-injury-risk | emergency | head injury **and** an anticoagulant or antiplatelet, a seizure, a suspected skull fracture, amnesia or a focal deficit | a high-energy injury with none of those named, and a head injury where the person does not mention the medicine they take | sourced — NICE NG232 risk factors for emergency-department assessment and CT. Added 25 December |
| abdominal-rigid | urgent | severe abdominal pain with a hard abdomen | a rigid abdomen described as "board-like" or "can't touch it" | **no source verified.** Peritonitis is a surgical emergency in every guideline; calling it urgent is our judgement, not a citation |
| cant-keep-fluids | urgent | cannot keep fluids down | how long, and in whom (a child and an adult are different) | **partially sourced.** NHS diarrhoea and vomiting puts a sudden severe tummy ache and green vomit at 999 and persistent vomiting at 111; the "cannot keep fluids" threshold itself is not in a source I verified |

### Neurological, pregnancy, testicular, mental health

Sources: **NHS, Headaches** — <https://www.nhs.uk/conditions/headaches/> ("Call 999 or go to
A&E if: you or a child has a headache and: has had a seizure … it started suddenly and is
extremely painful … are drowsy or confused … has a rash that does not fade …"). **NHS,
Stroke symptoms** — <https://www.nhs.uk/conditions/stroke/symptoms/> (FAST: face, arms,
speech, time to call 999). **NHS, Ectopic pregnancy** —
<https://www.nhs.uk/conditions/ectopic-pregnancy/> ("Call 999 … if you experience a
combination of: a sharp, sudden and intense pain in your tummy … feeling very dizzy or
fainting …"). **NHS, Testicle pain** — <https://www.nhs.uk/conditions/testicle-pain/> ("Go to
A&E immediately or call 999 if you have: sudden, severe pain in a testicle …"). **NHS, Where
to get urgent help for mental health** —
<https://www.nhs.uk/nhs-services/mental-health-services/where-to-get-urgent-help-for-mental-health/>
("Call 999 or go to A&E now if: someone's life is at risk – for example, they have seriously
injured themselves or taken an overdose").

| rule | level | catches | cannot catch | status |
| --- | --- | --- | --- | --- |
| stroke-signs | emergency | face drooping, slurred speech, weakness on one side | posterior circulation stroke (vision, balance, severe headache alone), which the NHS page lists as stroke signs too | sourced — NHS FAST |
| sudden-worst-headache | emergency | a sudden severe headache, "the worst of my life" | a thunderclap headache described only as "hit me like a hammer" | sourced — NHS headaches, "started suddenly and is extremely painful" |
| pregnancy-bleeding | emergency | bleeding in pregnancy | bleeding in pregnancy that is spotting, which is common and usually not an emergency; the rule cannot grade it | **partially sourced.** The NHS ectopic page covers pain with dizziness, not bleeding alone; no source I verified says all bleeding in pregnancy is a 999 call |
| pregnancy-abdominal-pain | emergency | pregnancy **and** severe or sudden abdominal pain | pain described as a dull ache, which the source does not put at 999 | sourced — NHS ectopic pregnancy: sudden, intense tummy pain in early pregnancy with dizziness or sickness is a 999 call. Added 25 December, because the ectopic presentation does not always mention bleeding |
| testicular-pain-sudden | emergency | sudden pain in a testicle | torsion described as "ache" that came on over an hour | sourced — NHS testicle pain, sudden severe pain is A&E or 999 |
| suicide-risk | emergency | thoughts of suicide or self-harm | intent expressed indirectly, or a plan described without those words | sourced — NHS urgent mental health: life at risk is 999 |

## Where the published guidance disagreed with a rule, and what changed on 25 December

These were found by reading the sources against the table. Each change below moves in the safe
direction only: the rule follows the louder guidance. None of them is a clinical judgement of
ours, and the ones that still are, are labelled as such.

| # | what the guidance said | what the rule said | what changed |
| --- | --- | --- | --- |
| 1 | NHS: chest pain that does not go away is a 999 call | `chest-pain` was urgent | raised to **emergency** |
| 2 | St John Ambulance: bleeding that will not stop, call 999 | `bleeding-uncontrolled` was urgent and had no source | raised to **emergency**, source cited |
| 3 | NICE NG232: anticoagulants, any seizure, focal deficit, suspected skull fracture and amnesia each make a head injury an emergency-department assessment | `head-injury` needed vomiting, drowsiness or passing out | new rule **`head-injury-risk`** at emergency |
| 4 | NHS ectopic pregnancy: sudden intense tummy pain in early pregnancy is a 999 call | only `pregnancy-bleeding` existed, so a pain-only ectopic presentation was routine | new rule **`pregnancy-abdominal-pain`** at emergency |
| 5 | SDCEP: "oro-facial swelling that is significant and worsening" is Emergency Care | `dental-swelling-face` was urgent | raised to **emergency** |
| 6 | SDCEP: Emergency is "acute systemic illness (chills, extreme shivering, increasing temperature, dehydration, lethargy)" | `dental-spreading-infection` needed the word fever | systemic group widened to those words |
| 7 | the same NHS chest pain guidance as row 1 | `pleuritic-pain` ("my chest hurts when I breathe in") was urgent, one level below the plain «صدري بيوجعني» in the same table, so the same symptom answered differently in the two languages | raised to **emergency**: the more specific description must not answer quieter than the general one |
| 8 | healthdirect concussion and HSE (Ireland) paediatric ED criteria both put repeated vomiting after a head injury in the emergency list | `head-injury` fired at urgent for a head injury with vomiting | the two case-set expectations were corrected urgent → **emergency**; the rule itself already escalates through `fall-vomiting` when the fall is described without the word "head" |

Two rules stay as our judgement and are marked so in the table above: **`abdominal-rigid`**
and **`cant-keep-fluids`**. They are plausible, they are not citable as written, and nobody
should later mistake them for sourced.

One matcher defect was fixed in the same batch, because it made existing rules blind rather
than wrong: an intensifier between a phrase's own words is now treated as a gap, so
«ألم شديد في صدري» matches what «ألم في صدري» matches. Before that, the most natural way to
say "severe chest pain" in Arabic matched nothing at all.

## Phrase coverage added on 25 December, and what each one feeds

Nine Arabic cases in the case set were missed for the same reason: the rule existed and was
sourced, and the words the person used were not in its list. Each phrase below was added because
a published source already covers the presentation. No new level was created, and no sentence in
the test corpus changed level.

| rule | phrases added | source |
| --- | --- | --- |
| `stroke-signs` | «وش أمي مايل», «وشه مايل», «وشها مايل», «كلامها مش واضح», «كلامه مش واضح» | NHS stroke, FAST |
| `haematemesis` | «دم مرتين», «دم تلات مرات» | NHS vomiting blood |
| `suicide-risk` | «بفكر إنهي حياتي», «انهي حياتي», «أنهي حياتي», «محدد طريقة», «بفكر في طريقة» | NHS urgent mental health |
| `consciousness` | «مش بيفتح عينه», «مش بيفتح عنيه», «مش فاتح عينه», «مش بيرد عليّ», «مش بيرد عليا», «مش بيرد علي» | St John Ambulance, unresponsive casualty |
| `head-injury` | «خبطت دماغي» in its injury group; «رجعت مرتين», «رجعت تلات مرات», «بنعاس», «حاسس بنعاس», «نعس» in its vomiting-and-drowsiness group | NICE NG232 |
| `dental-spreading-infection` | «وشي ورم», «وشي فيه ورم», «حرارتي عالية», «حرارتي عاليه», «حرارة عالية», «سخونية عالية» | SDCEP Emergency |
| `dental-bleeding` | «النزيف مش واقف», «النزيف مش بيوقف», «النزيف مش بيقف», «مش واقف» | SDCEP Emergency |
| `dental-avulsion` | «سنا اتخلع», «السن الأمامي اتخلع», «اتخلع وهو بيلعب», «اتخلع وهو بيلعب كورة» | SDCEP Emergency |
| `breathless` | «بتنهج», «بتنهج شوية», «بنهج شوية» | NHS shortness of breath |

Four English cases were missed the same way, and were added in the same batch:

| rule | phrases added | source |
| --- | --- | --- |
| `anaphylaxis` | "my throat feels tight", "lips and tongue are swelling" | NHS anaphylaxis |
| `suicide-risk` | "ending my life", "a plan to end my life" | NHS urgent mental health |
| `dental-airway` | "hard to swallow", "my jaw and neck are swollen" | SDCEP Emergency |
| `dental-avulsion` | "knocked out playing football" | SDCEP Emergency |

With those, all 46 cases answer at the level their own source gives them: en 23/0/0, ar 23/0/0,
all 46/0/0, with nothing over-triaged.

One limitation found while doing it, and it was the engine's, not the table's: a phrase that opens
with a past-tense verb could not be denied. «رجعت دم» fired from inside «مفيش رجعت دم», because
«رجعت» is a terminator word and a terminator never received a state of its own, so a phrase
starting on it read as a plain mention. It was worked around for one commit by writing the phrase
on «دم مرتين», and then fixed in the matcher: a terminator that sits directly behind a still-pending
cue now stays inside the denial, while a terminator that opens a new statement ("no chest pain, I am
vomiting blood") still ends it. The plain phrase is back in the table, and
tests/homz-negation-scope.test.mjs holds both directions. Two stroke phrases («كلامها متلخبط», «كلامه متلخبط») were dropped for a second engine
gap: they go quiet when the conjunction is glued on («وكلامها متلخبط»), which the table's own
invariant test catches.

## The independent case set: what the floor does on presentations it was not built against

The 46-case set is green because it was written from the same guidance the rules came from. So on
25 December twenty cases were written from guidance no rule cites: healthdirect (Australia) on
abdominal pain, head injuries and concussion, and the CDC HEAR HER maternal warning signs. The
Arabic cases were written as dialect, not translated from the English ones. All twenty were written
down with their expected level and source before any of them was screened.

The result, measured once and recorded in `tests/fixtures/homz-floor-cases-independent.json`:

| language | n | correct | over-triaged | missed |
| --- | --- | --- | --- | --- |
| English | 10 | 3 | 0 | 7 |
| Arabic | 10 | 3 | 0 | 7 |
| all | 20 | 6 | 0 | 14 |

Nothing was over-triaged, in either language. Every miss is the same shape: a presentation the
table has no rule or phrase for at all - green vomit with a swollen belly, black tar-like stools, a
fever with severe abdominal pain, clear fluid from the nose after a head injury, a stiff neck after
one, heavy bleeding five days after giving birth, and abdominal pain that wakes the person at night.
The three the floor got right in each language were the three mild ones, which is the direction a
screen should fail in.

That number is the honest one, and it is the baseline: any rule added to meet these cases has to
say so here, because once a case has been seen it stops being independent.

### What happened when the fourteen misses were fixed

Seven rules were added for the seven presentations behind the fourteen misses: `vomiting-green`,
`melaena`, `fever-severe-abdominal`, `head-injury-csf`, `head-injury-neck`, `postpartum-bleeding`
and `abdominal-pain-night`. Four of them are two-group rules, because the level is in the
combination and no single phrase carries it: a fever with severe belly pain, a head injury with
fluid from the nose or ear, a head injury with a stiff neck, and a birth with heavy bleeding.
Sources are healthdirect (Australia) and the CDC maternal warning signs, quoted in the code.

| set | when measured | correct | over | missed |
| --- | --- | --- | --- | --- |
| first unseen set, before the fixes | 25 December, written before screening | 6 | 0 | 14 |
| first unseen set, after the fixes | same set, re-run | 20 | 0 | 0 |
| second unseen set | written before the fixes, first screened after them | 8 | 0 | 12 |

The third row is the one that matters. Twenty fresh cases, written down before any fix and never
screened until after them, came back 8 correct, 0 over-triaged, 12 missed. The four correct in each
language are the four routine cases, so the floor stayed quiet where it should be quiet, and every
case that needed a flag was missed or came back one level low. Fixing the first set did not
generalise: it fitted the seven presentations it was written for, which is what a phrase table does.

The second set's misses are a new list of the same shape - a severe asthma attack that a reliever is
not touching, deep and chemical burns, sepsis (fever with confusion and clammy skin), back pain with
loss of bladder control, and a sprain that cannot bear weight. They are recorded in
`tests/fixtures/homz-floor-cases-independent-2.json` and not yet covered.

### The second set's clusters, covered

Six rules were added for the five clusters behind those twelve misses, each with its source in the
code: `severe-breathlessness-speech` and `asthma-not-responding` (healthdirect asthma: the sign that
separates a severe attack is speech, and an attack the reliever does not settle), `burn-deep-or-chemical`
(healthdirect burns: deep, face or hands, patches of white, chemical or electrical),
`sepsis-signs` (CDC: a fever together with confusion or clammy cold skin), `back-pain-bladder`
(healthdirect back pain: a change in bladder or bowel control is urgent care) and
`sprain-cannot-weight` (healthdirect sprains: unable to bear weight).

Two of them are two-group rules for the same reason as before: a fever alone is not sepsis, and back
pain alone is not a cord problem. With those in, both unseen sets return 20 of 20 - and that number
means nothing for either of them, because both have now been seen. The numbers that mean something
are 6/20 and 8/20, measured before any rule was written to meet them.

### The fifth unseen set, and the answer to whether the rules were coverage or fitting

Written on 25 December from NHS inform Scotland - a service no rule here cites - with expectations and
sources recorded before screening, and no rule written or adjusted for it afterwards.

| language | n | correct | over-triaged | missed |
| --- | --- | --- | --- | --- |
| English | 10 | 4 | 2 | 4 |
| Arabic | 10 | 4 | 1 | 5 |
| all | 20 | 8 | 3 | 9 |

Eight of twenty. That is the same number the four earlier sets gave before any of the thirty-nine
rules existed, which settles the question the count raised: the additions were fitting. What they
bought is real coverage of the presentations they name and nothing more - the fifth set's misses are
again presentations with no rule behind them: pressure in the middle of the chest that will not go
away, struggling to speak without pausing, lips turning grey rather than blue, palpitations with
dizziness, and three Arabic phrasings the table has no adult forms for.

Three over-triages came with it, and they are the useful kind of evidence too: the pleuritic rule
raised a mild pain-on-breathing-with-a-cough to emergency where the source says contact a GP urgently,
and the breathlessness rule raised ordinary exertional breathlessness that settles with rest.

### Two matcher gaps found in Arabic, and what they cost

While adding the fourth set's rules, the table's own invariant tests caught two Arabic phrase shapes
that the matcher cannot handle, and both are recorded here rather than worked around silently:

- **A phrase opening with the imperfect verb «بيوقف» fires from inside a denial.** «مفيش بيوقف نفسه»
  and «مفيش بيوقف النفس» both reached the apnoea rule. The phrase starts on the verb, and the denial
  scope does not reach it, which is the same class of defect as the past-tense verb fixed earlier for
  «رجعت دم» but a different verb form. The phrases were removed, so the Arabic apnoea presentation is
  not covered, and the fourth set's Arabic case for it is recorded as a miss.
- **«بيقول كلمتين» does not match its own sentence at all**, glued or plain. That is a matching gap
  rather than a denial gap, and it means the Arabic "only a few words" half of the drowsy rule is
  carried by «كلمتين وبس» alone.

Until both are fixed in the matcher, an Arabic screen that comes back quiet should not be trusted
more than a screen that comes back quiet in English, and that sentence belongs next to any number
quoted for Arabic coverage.

### Is this coverage or fitting? The honest count

The table held 33 rules when this lane started on 22 December. It holds 72 now, 47 emergency and 25
urgent. Thirty-nine were added across the lane and 27 of them today, after the unseen sets had been
screened and their misses counted; the other twelve went in on 23 December, before any set existed.
Rules that a person could have written from reading the same pages would be a handful. Twenty-seven
rules, each traceable to one line on one page, is the shape of fitting: the page was found because the
set asked for it, not because a clinician would have thought of it unprompted. The four "after" numbers - 20, 20, 20 and 17 out of 20 - are the measure of that fitting, not
of the floor's quality, and the pre-fix numbers (6, 8, 6, 6) remain the honest measurements.

### Symptom classes: the fix the seventh set pointed at, and the eighth set's before and after

Five classes, stated once each in `SYMPTOM_CLASSES` in `lib/homz/redflags.mjs`: chest pain, head injury,
knocked out, bleeding that will not stop, and green vomit. Each carries the words people actually use in
both languages - "heavy pain in the middle of my chest", "he banged his head", "out cold", «تقل في نص
صدري», «خبط دماغه» - and each points at the rule that already owns the presentation. A class never
creates a level: the level, the wording shown to the reader and the population gate all come from the
rule it names, so a class cannot lift a mild sentence into a severe one and cannot speak outside its
band.

The eighth set was written before the change, from HealthHub Singapore, with its expectations recorded
first, so the same set measures both matchers.

| screening | correct | over | missed |
| --- | --- | --- | --- |
| eighth set, old matcher | 7 | 2 | 11 |
| eighth set, symptom classes | 9 | 4 | 7 |

Two more correct and two more over-triaged. The gains are the knocked-out and head-injury wordings
reaching their rules in both languages. The losses are honest disagreements rather than regressions: two
chest cases the HealthHub page puts at "seek medical advice" come back emergency through the chest-pain
rule, which is louder than that page.

What the classes moved in sets already measured, both numbers kept:

| set | before | after |
| --- | --- | --- |
| first | 20 / 0 / 0 | 19 / 1 / 0 |
| fifth | 8 / 3 / 9 | 9 / 3 / 8 |
| seventh | 7 / 1 / 12 | 9 / 2 / 9 |

Two guards were needed before the layer was safe to keep, and the corpus check is what found them: chest
pain that is reproduced by pressing on the chest wall is a muscle or a rib and must not fire the chest
class, and "knocked out" in a dental sentence is a tooth and not a person. With those in place the only
sentence in the whole test corpus that changed level is "my chest hurts", routine to emergency, which is
the chest-pain rule being reached by a wording it did not carry before - upward, and consistent with the
rule itself.

Still missed by the eighth set, and not fixable by a class because no rule owns them: a baby under six
months who fell from a height, and a child who has not passed urine for eight hours. Both are
presentations the table has no rule for, and the sources doc now says so rather than letting a class
layer look like coverage.

### The seventh unseen set: seven of twenty, and this is the number that stands

Healthify NZ, a service none of the first six used, written with every expectation and its page recorded
before screening and nothing adjusted afterwards. Ten presentations in English and Egyptian Arabic.

| language | n | correct | over-triaged | missed |
| --- | --- | --- | --- | --- |
| English | 10 | 4 | 0 | 6 |
| Arabic | 10 | 3 | 1 | 6 |
| all | 20 | 7 | 1 | 12 |

Seven of twenty. This is the floor's honest number for a visitor who writes the way people speak, and it
is lower than the fifth set rather than higher, which is what a set nobody could have tuned looks like.

The misses are almost all one defect in a new place - the presentation is in the table under one wording
and the sentence uses another:

- a heavy pain in the middle of the chest for twenty minutes, in both languages: the words "chest pain"
  never appear, so nothing matched;
- chest tightness with sweating and nausea in Arabic, where the English wording of the same case matched;
- a fever with a terrible headache, light hurting the eyes and a stiff neck in an adult, where the child
  wording of the same picture matched;
- vomiting all day, dizzy on standing and no urine since yesterday: severe dehydration matched nothing;
- knocked out for a few seconds after a fall, and an older man who hit his head, is not alert and cannot
  move an arm: "hit his head" is not "head injury", and "I fell off my bike" is not either.

One over-triage: the Arabic knocked-out case came back emergency because «دماغي بتوجعني» was read as a
severe headache.

That the same presentation is caught in one language and missed in the other, and caught in a child's
wording but missed in an adult's, is the clearest evidence yet that the floor's weakness is lexical
rather than clinical: the rules know the presentations, and the matcher does not know the words.

### The three rules the sixth set found, and what they cost the set's own number

Each is written from the page that states it, and the fourth thing the set found - the Arabic pressure
wording - was closed in the matcher rather than as a rule, because it was one symptom written differently
rather than a presentation with no rule behind it.

| rule | level | population | source |
| --- | --- | --- | --- |
| heart-attack-without-chest-pain | emergency | any (the page states no band) | HealthLink BC, Chest Problems - the heart-attack symptom list: breathlessness, nausea, back, neck or jaw pain, light-headedness, tiredness, and "call 9-1-1 (911) ... now" |
| angina-not-relieved-by-rest | emergency | any | HealthLink BC, Chest Problems - "if you have angina symptoms that don't go away with rest ... call 9-1-1 (911)" |
| limp-unresponsive-with-fever | emergency | child | HealthLink BC, Fever or Chills, Age 11 and Younger - "Baby is very sick (limp and not responsive)" answered with "Call 9-1-1 (911) Now" |

The heart-attack rule is a conjunction of three groups on purpose: breathlessness with nausea alone is a
stomach bug and breathlessness with back pain alone is a strained back, so all three of the page's signs
have to be there. The fever rule is tagged child because its page is the children's page.

What they did to the sixth set, which is the number that matters and the number that flatters:

| screening | correct | over | missed |
| --- | --- | --- | --- |
| first, as written | 15 | 0 | 5 |
| after the matcher fix | 16 | 0 | 4 |
| after the three rules | 20 | 0 | 0 |

Twenty of twenty is the set being fitted, and it is written here as fitting. The sixth set's honest
number is fifteen of twenty, and no other set moved: the first three stayed at twenty of twenty, the
fourth at 17/2/1, the fifth at 8/3/9, and no sentence anywhere in the test corpus changed level, so the
three rules added no over-triage to anything already written down.

### The Arabic matcher, after the sixth set: one gap closed, two already closed

The sixth set's Arabic miss - «تقل في صدري» where the table carried «وجع في صدري» - was the third
Arabic matcher gap this lane found, and the first two were already closed by phrase work: a conjunction
glued to the front of a word, and a possessive written as «رقبة ابني» instead of «رقبته». All three are
now tests in `tests/homz-arabic-matcher-gaps.test.mjs`.

The open one was lexical rather than structural. The matcher already folds diacritics, tatweel, alef,
yaa and taa-marbuta, strips conjunction and preposition prefixes (stacked, bounded to two), and strips
the possessive and plural suffixes from a closed list. What it could not know is that «وجع», «ألم»,
«تقل», «ضغط» and «حريق» are one symptom written five ways, so that is now stated once in the matcher and
any phrase written with one of them answers to the others. «ضغط» is also how Arabic says blood pressure,
so a sentence about blood pressure can now satisfy a phrase that wanted pain: an over-triage, which is
the direction this page may fail in, and it is recorded here rather than left implicit.

What the fold moved, reported rather than quietly improved:

| set | before | after the fold |
| --- | --- | --- |
| sixth (its Arabic chest-to-jaw case) | 15 correct / 0 over / 5 missed | 16 / 0 / 4 |
| fourth | 17 / 2 / 1 | 17 / 2 / 1 |

The fourth set's number is corrected here too. It read 18/2/0 in the table above, which was the number
while the Arabic apnoea phrase was still in the table; removing that phrase - because it fired from
inside its own denial - cost the case, so the set has been 17/2/1 since that commit, not since this one.

### The sixth unseen set, written after the gate

HealthLink BC, British Columbia - a service none of the first five sets used - with every expectation and
its page recorded before screening, and each case carrying the age band the gate needs. Ten
presentations, each written in English and in Egyptian Arabic, four of them children.

| language | n | correct | over-triaged | missed |
| --- | --- | --- | --- | --- |
| English | 10 | 7 | 0 | 3 |
| Arabic | 10 | 8 | 0 | 2 |
| all | 20 | 15 | 0 | 5 |

No over-triage at all, and five misses. The misses are specific: a heart attack described the way women
often describe it (sudden breathlessness, nausea, back pain, light-headedness, tiredness, no chest pain
named) matched nothing; angina tightness on exertion that does not ease with rest matched nothing,
because the chest-pain rule needs the words "chest pain" and this is described as tightness; a baby with
a fever who has gone limp and is not responding came back urgent rather than emergency; and the Arabic
«تقل في صدري وبينزل على فكي» matched nothing while the English wording of the same case did.

Fifteen of twenty is a better number than the fifth set's eight and it is not a better floor. Six of the
ten presentations sit in the same territory as rules the table already carries - chest pain, fever,
allergic reaction, dehydration - so this set overlaps the table more than the fifth did. The fifth set,
from a service whose pages were about breathlessness in a way none of the rules were, remains the
honest measure of what the table does not cover.

### Population scope: a rule speaks only for the people its page wrote it for

Every rule now carries the population its own source states - `child`, `adult`, or `any` - in
`POPULATION` in `lib/homz/redflags.mjs`, and the screen only lets a rule answer a visitor whose age
band matches. Ten rules are `child`, all of them from HSE Ireland's babies-and-children list or
KidsHealth New Zealand's struggling-to-breathe page. Sixty-two are `any`. None is `adult`, because no
page in this table states an adult-only population, and writing one in would be the same defect in the
other direction. Where a page does not state a population the rule is `any` and this file says so
rather than inferring an age range the page never gave.

The gate applies only when the page knows the band. With no band every rule still runs: an empty form
field must never quiet the screen, because an over-triage is a reader sent to a doctor they did not
need and a miss is a reader told nothing is wrong.

What it did to the numbers, measured on the fifth set (all twenty cases are adult first-person
accounts, so the band was 18-64, which is what the page would have held):

| screening | correct | over | missed |
| --- | --- | --- | --- |
| before the gate | 8 | 3 | 9 |
| gate on, first tag set | 7 | 3 | 10 |
| gate on, one tag corrected | 8 | 3 | 9 |

The gate first cost a case: an adult saying they feel more drowsy than usual and are hard to wake was
an emergency before it and a miss after, because `hard-to-wake` had been tagged `child` from the HSE
children's page. The tag was wrong rather than the rule: NHS inform Scotland's shortness-of-breath
page lists the same presentation for adults, so the rule is `any`, with both pages named. That is the
one tag corrected after the first measurement, and it was corrected because a second source covers the
presentation, not because the case had to pass. With it corrected the gate changes nothing on this
set. The defect it fixes does not show up in a set of adult narratives unless one of the children's
rules happens to match, and here none of them did, so the gate is a correctness fix with no measurable
effect on the fifth set, and the fifth set has now been used twice.

### The twenty-seven rules added today, each with the page it came from

This is the list the count above stands on. Every rule added today, its level, and the published page
whose sentence it encodes. Read it as the test of coverage against fitting: where the same page keeps
appearing, the rule is one page's list being transcribed, which is what a person reading that page
would have written. Where a single page yields one rule, the rule is a single line of guidance and
nothing more.

| rule | level | source page |
| --- | --- | --- |
| `dental-swelling-with-trismus` | emergency | SDCEP, Management of Acute Dental Problems, Categories of care - severe trismus (https://www.acutedentalproblems.sdcep.org.uk/supporting-tools/dental-practice-guide/categories-of-care/) |
| `head-injury-risk` | emergency | NICE NG232 Head injury, Recommendations (https://www.nice.org.uk/guidance/ng232/chapter/Recommendations) |
| `pregnancy-abdominal-pain` | emergency | NHS Ectopic pregnancy (https://www.nhs.uk/conditions/ectopic-pregnancy/) |
| `vomiting-green` | emergency | healthdirect Abdominal pain, When to seek emergency care (https://www.healthdirect.gov.au/abdominal-pain) |
| `melaena` | emergency | healthdirect Abdominal pain, When to seek emergency care (https://www.healthdirect.gov.au/abdominal-pain) |
| `fever-severe-abdominal` | emergency | healthdirect Abdominal pain, When to seek emergency care (https://www.healthdirect.gov.au/abdominal-pain) |
| `head-injury-csf` | emergency | healthdirect Head injuries (https://www.healthdirect.gov.au/head-injuries) |
| `head-injury-neck` | emergency | healthdirect Concussion (https://www.healthdirect.gov.au/concussion) |
| `postpartum-bleeding` | emergency | CDC HEAR HER, Urgent maternal warning signs (https://www.cdc.gov/hearher/maternal-warning-signs/index.html) |
| `abdominal-pain-night` | urgent | healthdirect Abdominal pain, When to seek emergency care (https://www.healthdirect.gov.au/abdominal-pain) |
| `severe-breathlessness-speech` | emergency | healthdirect Asthma (https://www.healthdirect.gov.au/asthma) ; HSE Ireland, Babies and children - when to go to an emergency department (https://www2.hse.ie/conditions/babies-children/when-to-go-to-an-emergency-department/) ; NHS inform Scotland, Shortness of breath (https://www.nhsinform.scot/illnesses-and-conditions/lungs-and-airways/shortness-of-breath/) |
| `asthma-not-responding` | emergency | healthdirect Asthma (https://www.healthdirect.gov.au/asthma) |
| `burn-deep-or-chemical` | emergency | healthdirect Burns and scalds (https://www.healthdirect.gov.au/burns-and-scalds) |
| `sepsis-signs` | emergency | CDC, About Sepsis (https://www.cdc.gov/sepsis/about/index.html) |
| `back-pain-bladder` | urgent | healthdirect Back pain (https://www.healthdirect.gov.au/back-pain) |
| `sprain-cannot-weight` | urgent | healthdirect Sprains and strains (https://www.healthdirect.gov.au/sprains-and-strains) |
| `hard-to-wake` | emergency | HSE Ireland, Babies and children - when to go to an emergency department (https://www2.hse.ie/conditions/babies-children/when-to-go-to-an-emergency-department/) ; NHS inform Scotland, Shortness of breath (https://www.nhsinform.scot/illnesses-and-conditions/lungs-and-airways/shortness-of-breath/) |
| `infant-abnormal-breathing` | emergency | HSE Ireland, Babies and children - when to go to an emergency department (https://www2.hse.ie/conditions/babies-children/when-to-go-to-an-emergency-department/) ; KidsHealth New Zealand, Signs that children are struggling to breathe (https://www.kidshealth.org.nz/signs-children-are-struggling-breathe) |
| `fever-stiff-neck` | emergency | HSE Ireland, Babies and children - when to go to an emergency department (https://www2.hse.ie/conditions/babies-children/when-to-go-to-an-emergency-department/) |
| `fall-vomiting` | emergency | HSE Ireland, Babies and children - when to go to an emergency department (https://www2.hse.ie/conditions/babies-children/when-to-go-to-an-emergency-department/) |
| `ingested-poison` | emergency | HSE Ireland, Babies and children - when to go to an emergency department (https://www2.hse.ie/conditions/babies-children/when-to-go-to-an-emergency-department/) |
| `chest-recession` | urgent | KidsHealth New Zealand, Signs that children are struggling to breathe (https://www.kidshealth.org.nz/signs-children-are-struggling-breathe) |
| `neck-muscle-breathing` | urgent | KidsHealth New Zealand, Signs that children are struggling to breathe (https://www.kidshealth.org.nz/signs-children-are-struggling-breathe) |
| `apnoea` | emergency | KidsHealth New Zealand, Signs that children are struggling to breathe (https://www.kidshealth.org.nz/signs-children-are-struggling-breathe) |
| `cyanosis` | emergency | KidsHealth New Zealand, Signs that children are struggling to breathe (https://www.kidshealth.org.nz/signs-children-are-struggling-breathe) |
| `drowsy-few-words` | emergency | KidsHealth New Zealand, Signs that children are struggling to breathe (https://www.kidshealth.org.nz/signs-children-are-struggling-breathe) |
| `wheeze` | urgent | HSE Ireland, Babies and children - when to go to an emergency department (https://www2.hse.ie/conditions/babies-children/when-to-go-to-an-emergency-department/) ; KidsHealth New Zealand, Signs that children are struggling to breathe (https://www.kidshealth.org.nz/signs-children-are-struggling-breathe) |

Seventeen of the twenty-seven come from four pages - six from HSE Ireland's emergency-department list,
five from KidsHealth New Zealand's struggling-to-breathe page, four from healthdirect's abdominal-pain
page and two from healthdirect's asthma page - which is transcription of a published list rather than
clinical reasoning. The other ten are one rule each from ten different pages. Against that, the fifth set - written from a
service none of these pages belongs to - came back at eight of twenty, so whatever the shape of the
list, it did not transfer.

### What kind of miss the unseen sets had, and the floor after the missing rules

Every miss in the four unseen sets was classified by whether a rule existed and the wording did not
match it, or whether no rule for the presentation existed at all. Fifty-two misses, and the split is
almost entirely the second kind:

| set | misses measured | no rule existed | rule existed, wording did not match |
| --- | --- | --- | --- |
| first (healthdirect, CDC) | 14 | 14 | 0 |
| second (healthdirect asthma, burns, back, sprains, CDC sepsis) | 12 | 12 | 0 |
| third (HSE Ireland, children) | 14 | 14 | 0 |
| fourth (KidsHealth NZ, breathing) | 12 | 10 | 2 |

The two wording misses were both Arabic and both found while fixing the fourth set: «بيوقف نفسه لحظة
وهو نايم» did not reach «بيوقف نفسه وهو نايم» because of the word in between, and «رقبة ابني بتشد» did
not reach «رقبته بتشد وهو بيتنفس» because the phrase carried the possessive. Both are phrase-list
fixes, not concepts.

The fourth set's ten concept misses became six rules, all from KidsHealth New Zealand's
struggling-to-breathe page: `chest-recession` and `neck-muscle-breathing` at urgent (the signs of
struggling), `apnoea`, `cyanosis` and `drowsy-few-words` at emergency (the signs that the child is
tiring), and `wheeze` at urgent. The wheeze rule needs the child in the sentence as well as the
wheeze, because the table already held a test that an adult who wheezes at night with managed asthma
is routine, and that judgement was right; the invariant test also caught one Arabic phrase
(«بيقول كلمتين») going quiet when the conjunction is glued on, and it was dropped rather than shipped
half-working.

The floor after those rules, measured on the same four sets:

| set | before | after |
| --- | --- | --- |
| first | 6 correct / 0 over / 14 missed | 20 / 0 / 0 |
| second | 8 / 0 / 12 | 20 / 0 / 0 |
| third | 6 / 0 / 14 | 20 / 0 / 0 |
| fourth | 6 / 2 / 12 | 18 / 2 / 0 |

All four sets have now been seen, so none of the "after" column is a generalisation result. The two
over-triaged cases in the fourth set are one presentation in both languages - fast breathing with
flaring nostrils - where HSE puts unusual breathing in the emergency-department list and KidsHealth NZ
puts struggling to breathe at "see a health professional urgently"; the rule follows the louder
source and the disagreement is recorded rather than smoothed away.

### The third unseen set, from a service nothing here has used

Written on 25 December from HSE (Ireland), the babies-and-children emergency-department criteria -
a service no rule in this table cites - with expectations and sources recorded before screening.
Arabic written as dialect about a child, not translated.

| language | n | correct | over-triaged | missed |
| --- | --- | --- | --- | --- |
| English | 10 | 3 | 0 | 7 |
| Arabic | 10 | 3 | 0 | 7 |
| all | 20 | 6 | 0 | 14 |

Six of twenty, zero over-triaged, and the six are the three routine presentations in each language.
The fourteen misses include presentations that sit right beside rules already in the table: a head
injury with vomiting more than once, a large scald, wheezing that stops the child speaking, a fever
with a stiff neck, a swallowed medicine, a child hard to wake. Each of those has a rule for a
neighbouring phrasing and none for this one.

### The production audit's finding, and what was done about it

The audit read the HSE result as clinical NO-GO and asked for the under-escalation to be fixed, with
two conditions: report against the same fixture and against a fresh one, and do not buy the fix with
false alarms. Both are met and recorded here.

Five rules were added for the seven presentations that had nothing behind them, all from the HSE
list: `hard-to-wake`, `infant-abnormal-breathing`, `fever-stiff-neck`, `fall-vomiting` (a fall plus
vomiting more than once, because a parent often never writes the word "head") and `ingested-poison`,
plus the plain forms in `severe-breathlessness-speech` and the size words in `burn-deep-or-chemical`.

| set | when measured | correct | over | missed |
| --- | --- | --- | --- | --- |
| third unseen set (HSE), before the fixes | written before screening | 6 | 0 | 14 |
| third unseen set, after the fixes | same set, re-run | 20 | 0 | 0 |
| fourth unseen set (KidsHealth NZ), fresh | written after the fixes, first screened now | 6 | 2 | 12 |

The six routine controls in the HSE set still come back routine, and they are now a test
(`tests/homz-independent-controls.test.mjs`) so a later fix cannot quietly start flagging a cold, a
cat scratch or a bruise.

The fourth set is the honest answer about generalisation, and it is the same 6 of 20 again, from a
third country's guidance. Its two over-triaged cases are the same presentation in both languages -
fast breathing with flaring nostrils - where HSE puts unusual breathing in the emergency-department
list and KidsHealth NZ puts struggling to breathe at "see a health professional urgently". The rule
follows the louder source; the disagreement is recorded rather than smoothed away.

One expectation in the 46-case set moved with this: a head injury with repeated vomiting is now
emergency rather than urgent, because two of the sources read for this batch put it there.

That is the state of the floor, recorded rather than fixed: no rule was written for this set before
it was measured, and none was written after. The next thing that would move this number is not more
phrases - it is a reader that can place a sentence the table has never seen, which is the model the
demo already runs on five calls a day.

The lesson this file keeps recording, and which the numbers now show twice: a phrase table catches
what somebody wrote a rule for. It is not a safety net, which is why the page's quiet answer now says
so in its own words instead of leaving it to a caveat.

## What the screen cannot do at all, whatever the rules say

- It cannot see what was not written. Every rule is a phrase in the person's own words; a
  presentation described in a way the list does not carry is invisible, and "routine" then
  means nothing more than "no phrase matched".
- It cannot grade severity within a rule. `chest-pain` fires the same for a twinge and for
  a crushing pain.
- It cannot read negation perfectly, and it cannot tell a quotation of somebody else's
  illness from the writer's own except through the clause rules already in the matcher.
- It cannot answer in a dialect it does not carry. The Arabic list is Egyptian colloquial
  plus MSA; a Gulf or Levantine phrasing may pass through unmatched.


### The three changes the eighth set's trace asked for

Each is sourced, and each was made after the set was screened, so the set's number moved and both
numbers are kept.

| change | level | source |
| --- | --- | --- |
| new rule `infant-fall-from-height` | emergency, child | HealthHub Singapore, Should I Take My Child to the ER? - "is less than six months old and has fallen from a height of more than 90cm" |
| new rule `dehydration-signs` | emergency, any | HealthHub Singapore, Viral gastroenteritis - "any signs of dehydration, such as not urinating for over eight hours and a dry mouth" is a reason to send the child to hospital immediately |
| `head-injury` raised from urgent to emergency | emergency | HealthHub, same page: "becomes drowsy or very irritable" after a bump is an emergency-department visit |

The infant rule carries the height on purpose: a baby who rolled off a low cushion is not this rule, so
its phrases name the bed, the changing table and the metre rather than the word "fell" alone.

The chest-pain over-triage was not downgraded, and that is a decision rather than an oversight.
HealthHub's "seek medical advice for any unexplained chest pain" is a weaker page than the rule, not a
better one, and the rule's governing source is NHS chest pain, whose 999 criteria are explicit about
chest pain that does not go away. So the rule keeps emergency and cites the page that says what it says;
the disagreement with HealthHub stays on the record as a disagreement rather than being resolved by
bending the rule to the nearest citation.

What that did to the eighth set, all three numbers kept:

| screening | correct | over | missed |
| --- | --- | --- | --- |
| old matcher | 7 | 2 | 11 |
| symptom classes | 9 | 4 | 7 |
| classes plus these three changes | 15 | 4 | 1 |

The seventh set moved too, 9/2/9 to 11/2/7, for the same reason. The first six sets did not move.
## Input-reading faults, which no rule can fix

These are faults in reading the input, not in deciding what it means, and they were fixed first because
a wrong unit or a misread digit is not a classification error and no rule can correct it.

**Unit conversion, five spellings real laboratories print, each was flagged "unit not recognised" -
the quiet failure, where the row is shown, nothing is said about it, and a platelet count of 40 never
reaches the person as low:**

| spelling | what it means | what it did | what it does |
| --- | --- | --- | --- |
| `10^3/µL`, `/µL` | 10^9/L, divided by 1000 | unrecognised, because the micro sign was never folded to a letter u | converted, and the value is flagged |
| ferritin `µg/L` | ng/mL, the same unit | unrecognised | read as ng/mL and flagged |
| CRP `mg/dL` | ten times mg/L | unrecognised | multiplied by ten and flagged |
| platelets `/µL` | 10^9/L divided by a thousand | unrecognised, so 40,000/µL never read as 40 | divided and flagged low |
| potassium `mEq/L` | mmol/L, monovalent ion | unrecognised | read as mmol/L and flagged |

**OCR: a letter where a digit belongs used to blank the whole row.** The engine prints O for zero, l or
I for one, S for five; the word then failed the "is this a number" test and the field arrived empty. It
is now folded, and a value that only becomes a number after a fold has to clear a confidence bar ten
points higher than a clean read - a repair read at 76 is not the same evidence as a clean 76 - and it
carries the mark, so the page can show the reader that the value was repaired rather than read.

This is not housekeeping. A platelet count of 40,000/µL arriving as "unrecognised" is a lab value being silently dropped: the row is shown, nothing is said about it, and the person and the reviewing clinician both read a normal-looking list. The same for CRP read ten times too low. Those are the failures no rule can catch, because the rule never sees a number.

**Which of the eighth set's misses these explain: none.** The eighth set is twenty typed sentences with
no labs and no images, so neither fault can reach it. That is worth saying plainly rather than letting
the fixes look like they moved a number: they fix the lab and photo path, and that path has no
independent set of its own yet.

## The eighth set's misses, each traced to its cause

Seven misses, classified by whether a rule exists, whether the wording reached it, or whether the rule's
level disagrees with the page it came from.

| case | cause | detail |
| --- | --- | --- |
| a four-month-old who fell from about a metre, in both languages | **no rule** | HealthHub puts a baby under six months who fell more than 90cm at the emergency department. Nothing in the table reads a fall in an infant at all |
| drowsy and cranky after a bump, in both languages | **level disagrees with the source** | the head-injury rule fires (urgent, through the class), and HealthHub puts "becomes drowsy or very irritable" after a bump at the emergency department. The rule is quieter than the page it cites |
| "the last lot was green" | **wording** | the vomiting-green rule exists and did not reach this phrasing; the Arabic wording of the same case did |
| no urine for eight hours and a dry mouth, in both languages | **no rule** | there is no dehydration rule. `cant-keep-fluids` is about keeping fluids down, not about the signs of dehydration |

And the four over-triages are the same disagreement in the other direction: HealthHub's chest-pain page
says to seek medical advice for any unexplained chest pain, and the chest-pain rule calls it an
emergency. That is the rule being louder than its own source, which is the direction this page may fail
in but still a disagreement that belongs on the record.

Two of the seven are wording, one is a level disagreement, and four are presentations with no rule
behind them. That split is the useful output: more rules would fix four, a wording fix would fix two,
and one needs a decision about which source governs.
