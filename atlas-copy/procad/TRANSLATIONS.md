# ProCAD: three sentences waiting for translation

Three messages on the ProCAD page are in English in six of the eight languages the site builds. English
and Arabic are written; Spanish, German, French, Russian, Hindi and Chinese carry the English sentence
as a placeholder so the page shows a real sentence rather than a blank.

The test `tests/atlas-copy-catalogue.test.mjs` names them in `PROCAD_TRANSLATION_PENDING`. It fails in
both directions: if a translation arrives, it fails until the list is shortened, and if a key loses its
English or Arabic copy it fails too. So this file and that list cannot drift apart silently.

| key | where it appears | English | Arabic |
| --- | --- | --- | --- |
| `badfile` | When a file a person picked cannot be read. Shown in the status line under the form. | That file could not be read. | مش قدرنا نقرا الملف ده. |
| `example` | After the example mesh is reloaded, in the status line. | Example mesh restored. | مثال المجسم رجع. |
| `loaded` | After a mesh loads: the file's name and how many triangles it has. `{name}` is the file name, `{n}` is a count. | {name}: {n} triangles | {name}: عدد {n} مثلث |

Two things a translator needs to know:

- **Placeholders are literal.** `{name}` and `{n}` must appear in the translation exactly as written, or
  the page shows a brace instead of the file name and the number.
- **`loaded` counts something.** Arabic needed the count-noun form («عدد {n} مثلث») rather than a plural,
  because a plural ending would be wrong for most numbers. The same care is worth taking in the other six.

To land a translation: put the sentence in that language's `I18N['procad']` in its module
(`scripts/atlas_es.py`, `atlas_de.py`, `atlas_fr.py`, `atlas_ru.py`, `atlas_hi.py`, `atlas_zh.py`), run
`python3 scripts/build-copy-catalogue.py`, remove that language from the key's list in
`PROCAD_TRANSLATION_PENDING`, and run the tests.
