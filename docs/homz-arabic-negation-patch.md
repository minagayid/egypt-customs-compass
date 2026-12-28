# Held patch: a cue in front of a capability is the symptom, not a denial of it

Base `dba4911`, target `dba4911` + this patch. Nothing here is applied: the file is in `patches/` and the working tree is clean.

## What it changes

The floor read a cue in front of an ability or a cessation as the symptom itself - `مش قادر أتنفس` (I cannot breathe) - through two sets, `ABILITY` and `NOT_STOPPED`. The same shape in other words was read as an ordinary denial, so the phrase carrying it went quiet, and the clause-scope it opened also swallowed the symptom word beside it. 31 of 1,049 Arabic phrases never fired.

The patch adds a third set, `CAPABILITY`: words that name a capability or a state of responsiveness - knowing how (`عارف`), opening (`بيفتح`), helping (`بيفيدني`, `نافع`), remembering (`فاكر`), waking (`صاحي`, `بيفيق`), responding (`بيرد`), concentrating (`مركز`), consciousness (`واعي`), relief (`بيرتاح`) - and the cue check now treats them the way it already treated `قادر` and `وقف`.

**Which construction, and why not stripping the cue.** The cue is not removed and no phrase is rewritten. A denial is recognised by *what it denies*: if the word behind the cue is a capability or a state, the cue denies the capability, not the symptom the phrase names, and it does not open a scope over the clause. Stripping `مش` would have made real denials fire - `مفيش شايف دبل` (no double vision) would read as double vision - and the audit test that checks every phrase stays silent inside a denial is exactly what caught the first version of this set doing that.

## Measurement, before and after

| measurement | before | after |
| --- | --- | --- |
| Arabic phrases tested | 1049 | 1049 |
| Arabic phrases that never fire | 31 | 10 |
| Sentence suite: escalated | 0 | 0 |
| Sentence suite: de-escalated | 0 | 0 |
| Bilingual case pairs the floor agrees on | 3 of 6 | 3 of 6 |

The escalation property, checked by data rather than asserted: 21 phrases start firing, 21 stop firing, and no phrase that fired before stops firing. Over the 2147 sentences in the suite, 0 moved up and 0 moved down.

## Phrases that start firing, by rule

Each one is the same clinical sign its rule already carries, in the words that were being read as a denial. The source for every phrase is its rule's source, recorded in `docs/homz-floor-sources.md`.

| rule | phrase |
| --- | --- |
| `angina-not-relieved-by-rest` | مش بيرتاح |
| `asthma-not-responding` | مش بيفيد |
| `asthma-not-responding` | مش بيفيدني |
| `asthma-not-responding` | مش نافع |
| `dental-airway` | الفك مش بيفتح |
| `dental-airway` | بقي مش بيفتح |
| `dental-airway` | مش بيفتح بقي |
| `dental-bleeding` | مش عارف أوقف |
| `dental-bleeding` | مش عارف أوقفه |
| `dental-bleeding-continuing` | مش عارف أوقفه |
| `dental-bleeding-continuing` | مش عارف اوقف |
| `dental-bleeding-continuing-signs` | مش عارف أوقفه |
| `dental-bleeding-continuing-signs` | مش عارف اوقف |
| `dental-swelling-with-trismus` | الفك مش بيفتح |
| `dental-swelling-with-trismus` | بقي مش بيفتح |
| `drowsy-few-words` | مش صاحي |
| `head-injury-risk` | مش فاكر |
| `limp-unresponsive-with-fever` | مش بيرد |
| `limp-unresponsive-with-fever` | مش بيفيق |
| `limp-unresponsive-with-fever` | مش صاحي |
| `sepsis-signs` | مش مركز |

## Still silent, and why

| rule | phrase | why it is still silent |
| --- | --- | --- |
| `angina-not-relieved-by-rest` | مش بيروح بالراحة | `بيروح` is not in the set; adding it was not attempted |
| `asthma-not-responding` | مش جايب نتيجة | `جايب` is not in the set; adding it was not attempted |
| `dental-bleeding` | النزيف مش واقف | cue followed by `واقف`, which is already in `NOT_STOPPED`; the same construction that works elsewhere does not here - cause not found |
| `dental-bleeding` | مش واقف | as above |
| `head-injury` | مش شايف كويس | `شايف` leads `شايف دبل` (double vision) in another rule, so treating it as a capability would make a denial of double vision fire; deliberately left out |
| `sepsis-signs` | مش واعي | `واعي` is in the new set and it still does not fire - the same puzzle as above |
| `severe-breathlessness-speech` | مش قادر أطلع كلام | `قادر` is already in `ABILITY`; the same puzzle as `مش واقف` - cause not found |
| `stroke-signs` | كلامه مش واضح | as above |
| `stroke-signs` | كلامها مش واضح | the cue sits inside the phrase, not in front of it, so it denies the clarity the phrase names - a different construction, not attempted |
| `testicular-pain-sudden` | من غير مقدمات | an absence idiom that means sudden onset ("without warning"); `غير` is a cue and the phrase is not a symptom |

## Tests, both ways

| file | before the patch | after the patch |
| --- | --- | --- |
| `homz-redflag-audit` | 8 pass, 0 fail | 8 pass, 0 fail |
| `homz-negation-capability` (new, in the patch) | does not exist | 3 pass, 0 fail |
| `homz-dental-redflags` | 20 pass, 0 fail | 20 pass, 0 fail |
| `homz-arabic-parity` | 8 pass, 0 fail | 8 pass, 0 fail |
| `homz-arabic-matcher-gaps` | 5 pass, 0 fail | 5 pass, 0 fail |
| `homz-arabic-phrase-audit` | 2 pass, 0 fail | 1 pass, 1 fail - the fixture records 31 and the patch makes 10, which is the record doing its job; landing the patch means updating the fixture with `HOMZ_ARABIC_AUDIT_UPDATE=1` |
| `homz-sentence-corpus` | 0 pass, 1 fail | 0 pass, 1 fail - the same failure both ways: two sentences in the suite are not in the snapshot yet (new test names from this run), not a level move |

## The two numbers

**How many of the 31 are airway, breathing, bleeding or stroke: 20 of 31.** Airway 5 (dental-airway 3, dental-swelling-with-trismus 2), breathing 5 (severe-breathlessness-speech 1, asthma-not-responding 4), bleeding 8 (dental-bleeding 4, its continuing signs 2, continuing 2), stroke 2. The other 11 are sepsis 2, head injury 2, limp-unresponsive-with-fever 3, angina-not-relieved 2, drowsy-few-words 1, testicular-pain-sudden 1.

**What pair agreement would be if all 31 fired: 3 of 6, the same as now.** None of the 10 phrases that remain silent appears in any of the six Arabic case texts, and the three cases that still disagree disagree over words the negation machinery was never suppressing - `ألم في الصدر` for chest pain, `اتشد` for a drooped face, standard Arabic for continuing bleeding after an extraction. So the defect is real for the phrases it silences and it costs nothing on these six cases; what it costs is a floor that answers routine to `مش عارف أوقف` said about a bleeding socket.

## What is not in this patch

The modern-standard-Arabic lexicon extension is a separate patch with its own before-and-after, as instructed. The three unexplained silences (`مش واقف`, `مش قادر أطلع كلام`, `مش واعي`) are named here rather than guessed at.
