# Soft tissue: what is in the library, and why fat and fascia are not

Library v3.0.1, 25 December 2026. Mina widened the library from bone to the whole body on
24 December: muscles, soft tissue and the external surface form join the bones. This note
records what that produced and what it could not.

## What ships

| Set | Count | Source | Licence |
|---|---|---|---|
| Muscles | 411 | BodyParts3D 4.0, IS-A tree (`isa_BP3D_4.0_obj_99.zip`), 99% polygon reduction | CC BY 4.0 |
| Skin surface | 1 | same archive, FMA7163 | CC BY 4.0 |

Each row carries its FMA id, the source concept name it was named from, its region and its
side. The muscle archive is not committed: `scripts/fetch-muscle-geometry.py` downloads the
release, takes exactly the 412 meshes the index names and verifies every one against the
SHA-256 in the index.

## Fat and fascia: not in the library, and why

- **BodyParts3D 4.0** publishes no adipose or fascia meshes. Its full IS-A archive (2,234
  OBJ files) was downloaded and searched: it carries bones, cartilages, muscles, vessels,
  nerves, organs and one skin surface, and nothing for fat, fascia or the integument beyond
  that surface.
- **Z-Anatomy** was checked as a lead and does not hold up, for two independent reasons.
  Its licence is **CC BY-SA 4.0**, share-alike: adding its meshes would force the library's
  own terms to share-alike, which is a decision for Mina and not for an agent. And its model
  files carry no fat, fascia or integument at all: the nine systems it ships are
  CardioVascular, Joints, LymphoidOrgans, MuscularSystem, NervousSystem, References,
  Regions, SkeletalSystem and VisceralSystem. The 324 paths whose names mention fat or fascia
  are description text, not meshes.
- **The Dundee Sketchfab set** is single-surface captures of primary teeth, not soft tissue.
- **NIH 3D** and the MDPI paediatric-dentistry paper hold no soft-tissue geometry.

So "soft tissue" in this library means the muscle set and the skin surface. Fat and fascia
are absent, and no geometry was invented to fill the gap. This search is closed, not pending:
do not reopen it without a new source that is openly licensed, share-alike free and actually
carries the meshes.

## Arabic names, and how they were checked

All 412 rows carry an Arabic name. It is a translation of the source concept, not a sourced
glossary: Wikidata holds Arabic labels for only 6 of the 412 FMA ids, and an Arabic Wikipedia
term check measured wording overlap rather than correctness, so it was not treated as
validation.

What was done instead: the 248 distinct base terms were exported with their FMA id, English
name, our Arabic and a confidence flag, and translated again **blind** by a different model
that saw only the English column. The two lists were then diffed on the English string.

- **188 of 248 agreed exactly**, 9 more differed only in word order, 51 genuinely differed.
- Of the 24 clinician-risk terms (laryngeal muscles, levator ani parts, intertransversarius
  and rotator group, cardiac papillary muscles), **20 of 24 agreed**.

The disagreements were resolved by one rule, set by Mina: where the independent version is
the term an Arabic medical curriculum teaches, take it, because a clinician should read the
words they were taught; where ours carries a distinction theirs loses, keep ours.

- Taken from the independent version: aryepiglotticus, the two lumbar intertransversarii
  ("between the transverse processes"), longissimus (الطولى), supraspinatus, infraspinatus
  and subscapularis (تحت الشوكية), the interossei (بين العظام), innermost intercostal,
  tensor fasciae latae (اللفافة العريضة), levator and tensor veli palatini (شراع الحنك),
  splenius (الطحالية), mylohyoid (الفكية اللامية), gracilis (الرقيقة), pectineus (المشطية),
  sternocleidomastoid (الخشائية), and the word-order and adjective-form differences.
- Kept ours: cervical rotator (المدورة العنقية), the three colonic taeniae (ours says
  للقولون), and gastrocnemius (ours says التوأمية الربلية, keeping it distinct from the
  gemelli where the independent version relies on the head).
- The three terms the translator left bracketed keep the Latin beside the Arabic
  (platysma, supinator, flexor accessorius); the side for those sits in the side field.

The side is marked in the Arabic where the name is side-neutral, agreeing with the noun's
gender; where the source name already contains the side, or the term carries a Latin
synonym, the side field carries it instead.
