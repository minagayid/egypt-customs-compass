# Pages file budget: where the 20,000-file ceiling is, and what gives first

Measured 24 December 2026 on the bundle built at commit 0c3639a (`atlas.zip`).

| | |
|---|---|
| Files in the deployment | **15,035** |
| Ceiling (Cloudflare Pages, files per deployment) | 20,000 |
| Headroom | **4,965 files (24.8%)** |
| Uncompressed | 1,003.6 MB |
| Compressed as served | 96.1 MB |

The ceiling is a count, not a size. The site is nowhere near a size problem; it is one large
addition away from a count problem.

## Where the files are

| Path | Files | Uncompressed |
|---|---|---|
| `data/` | 14,169 | 909.8 MB |
| `assets/` | 326 | 43.9 MB |
| `functions/` | 101 | 0.5 MB |
| `install/` (the Android APK page) | 40 | 22.8 MB |
| eight locale trees | ~270 | ~4 MB |
| everything else | ~130 | ~2 MB |

`data/` is 94% of the count. Inside it the tariff stores dominate: one JSON file per chapter
per country, and Canada alone publishes a preferred-tariff file per chapter (the largest single
file in the deployment is `data/tariffs/ca/chapters/ch-84.pref.json` at 10.6 MB).

## What would eat the headroom

- A ninth locale: about 32 files per locale today, so roughly +32.
- Another country's tariff store: 30 to 100 files, depending on chapters.
- More anatomy: the library ships one `.obj` per structure, 304 today. A whole-body expansion,
  or per-structure LOD variants, multiplies by the structure count - 1,000 structures would be
  +700 files, and two LODs each would be +1,700.
- A second packaged app under `install/`.

## The plan, in the order it gets used

1. **At 17,000 files (3,000 headroom left): pack the per-chapter tariff stores.** Each country
   becomes one archive plus a small index the function reads, the same way the archived stores
   are already unpacked at build time by `scripts/tariff-store-archive.py`. That takes `data/`
   from 14,169 files to a few hundred and is the single largest lever.
2. **At 18,000: one file per structure stops for the anatomy library.** Meshes move into a
   packed archive with an index, or to object storage served by URL; the page already reads a
   manifest, so the change is in the loader, not the viewer.
3. **At 19,000: stop adding locales and projects** until one of the above has run. A locale is
   cheap; a project with data files is not.

## The rule that keeps this from being rediscovered

Any change that adds more than 200 files states the new total in its commit message, so the
number is read at the moment it moves rather than a month later. The count is cheap to take:
`python3 scripts/build-atlas.py atlas.zip && python3 -c "import zipfile;print(len([i for i in zipfile.ZipFile('atlas.zip').infolist() if not i.is_dir()]))"`.
