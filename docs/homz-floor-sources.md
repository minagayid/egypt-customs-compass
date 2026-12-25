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
| dental-spreading-infection | emergency | facial or jaw swelling **and** a fever | systemic illness without the word fever (chills, shivering, lethargy, dehydration), which SDCEP also counts as Emergency | sourced, with a wording gap: SDCEP's "acute systemic illness" is wider than "fever" |
| dental-abscess-swelling | emergency | an abscess **and** facial or cheek swelling | an abscess with swelling described without the words "abscess" or "swelling" | sourced — SDCEP Emergency (significant worsening swelling) |
| dental-swelling-spreading | emergency | swelling that closes the eye, spreads down the neck, or is under the tongue | the same swelling described anatomically ("under my chin", "down my throat") without those phrases | sourced — SDCEP Emergency; airway risk |
| dental-bleeding | emergency | post-extraction bleeding that will not stop | bleeding the person controls with pressure but which restarts later | sourced — SDCEP Emergency: post-extraction bleeding the patient cannot control |
| dental-bleeding-continuing-signs | emergency | continuing post-extraction bleeding **and** swelling, fever, or difficulty swallowing or breathing | the same signs described separately in a different sentence the matcher does not join | sourced — SDCEP Emergency |
| dental-jaw-fracture | emergency | a broken jaw, or a hard blow to the jaw | a fracture after a fall the person does not connect to the jaw | sourced — SDCEP Emergency (trauma) |
| dental-avulsion | emergency | a tooth that came out on its own | a tooth loosened or moved but not out | sourced — SDCEP Emergency (dentoalveolar injury) |
| dental-abscess | urgent | the word abscess | an abscess described as "a gumboil" or "pus" without the word | sourced — SDCEP Urgent: dental and soft-tissue infection without systemic effect |
| dental-swelling-local | urgent | swelling around a tooth or gum **and** pain or an abscess | swelling with no pain mentioned | sourced — SDCEP Urgent |
| dental-swelling-face | urgent | facial, cheek or jaw swelling **and** a tooth problem | swelling the person attributes to something else (sinus, injury) | sourced, but see the disagreement section: SDCEP would put a *worsening* swelling at Emergency |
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
| chest-pain | urgent | the words chest pain | whether the pain is exertional, new, or burning; it does not grade severity at all | sourced as a symptom, but **quieter than the NHS page**, which puts "chest pain that does not go away" at 999 — see the disagreement section |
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
unresponsive, you need to call 999 or 112 … and start CPR straight away").

| rule | level | catches | cannot catch | status |
| --- | --- | --- | --- | --- |
| bleeding | emergency | heavy bleeding, blood in vomit, or black stool | bleeding described as "coffee ground vomit" without the word blood, or rectal bleeding described only as "blood on the paper" | sourced — NHS vomiting blood; the black-poo criterion is in the source |
| bleeding-uncontrolled | urgent | bleeding that will not stop | where the bleeding is from, and how much has been lost | **no source verified.** It is first-aid common sense rather than a published triage recommendation, and it is quieter than it should be: uncontrolled bleeding is a 999 call in every first-aid source, and this rule says urgent |
| consciousness | emergency | loss of consciousness or a seizure | near-fainting, or a seizure described as "a fit" in a dialect the phrase list does not carry | sourced — SJA CPR for unresponsive; seizure alone is a 999 criterion in the NHS headache list |
| head-injury | urgent | head injury **and** vomiting, drowsiness or passing out | the NICE risk factors that are not in the phrase list: anticoagulants, any seizure, focal deficit, suspected skull fracture, amnesia, high-energy injury | sourced but **materially narrower than NICE NG232**, which puts several of those at emergency-department assessment regardless of vomiting or drowsiness |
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
| testicular-pain-sudden | emergency | sudden pain in a testicle | torsion described as "ache" that came on over an hour | sourced — NHS testicle pain, sudden severe pain is A&E or 999 |
| suicide-risk | emergency | thoughts of suicide or self-harm | intent expressed indirectly, or a plan described without those words | sourced — NHS urgent mental health: life at risk is 999 |

## Where the published guidance disagrees with a rule

This is the part worth reading twice. Nothing below was changed; it is reported as found.

1. **`chest-pain` is urgent, and the NHS puts chest pain that does not go away at 999.** The
   rule exists so that a bare "my chest hurts" does not scream emergency, and the
   `chest-pain-with-features` rule catches the dangerous version. But a person who writes
   "chest pain since this morning, it will not go away" and mentions nothing else gets
   **urgent** from the floor, where the NHS page they would read says call 999. This is the
   single largest gap in the table and it is deliberate; it should be a decision rather than
   an accident.
2. **`bleeding-uncontrolled` is urgent with no source behind it.** Every first-aid source
   treats bleeding that will not stop as a 999 call. The rule is quieter than the sources
   and it cites none of them.
3. **`head-injury` is urgent, and NICE NG232 lists risk factors that make it an emergency
   department assessment** — anticoagulants, any seizure, any focal deficit, a suspected
   skull fracture, amnesia, a high-energy injury — none of which the phrase list carries.
   A person on warfarin who bangs their head and mentions neither vomiting nor drowsiness
   gets urgent here.
4. **`abdominal-rigid` and `cant-keep-fluids` have no published source** and are our
   judgement. Both are plausible, neither is citable as written.
5. **`dental-swelling-face` is urgent, while SDCEP puts "oro-facial swelling that is
   significant and worsening" at Emergency.** The emergency dental rules catch the versions
   that mention an abscess, fever, airway or spreading; a worsening swelling described
   plainly can land at urgent.
6. **`dental-spreading-infection` requires the word "fever", while SDCEP's Emergency
   category says "acute systemic illness (e.g. chills, extreme shivering, increasing
   temperature, dehydration, lethargy)".** Chills and shivering are not in the phrase list.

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
