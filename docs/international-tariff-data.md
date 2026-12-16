# International tariff data: sources, licences and what we will not publish

Customs Compass used to describe one country. This page records where the rates for other
countries come from, what each licence allows, and the rule the site follows: a rate is shown
with its publisher, its effective date and its licence, and a country with no loaded schedule
says so instead of showing an HS6 number we may not publish.

## Loaders

One loader per jurisdiction, one contract (`scripts/tariff_loaders/base.py`). Each returns a
release record and tariff lines, and the shared checks refuse to emit a line without an
effective date or a rate it cannot express exactly.

| Jurisdiction | Source | Access | Licence | Update |
| --- | --- | --- | --- | --- |
| US | Harmonized Tariff Schedule, USITC | Bulk JSON export, no key | US federal government publication, no copyright claimed (17 U.S.C. 105) | revisions through the year |
| CA | Customs Tariff 2026, CBSA | One workbook download | Open Government Licence - Canada | annual edition with amendments |
| GB | UK Trade Tariff, HMRC | Public JSON API, no key for bounded queries | Open Government Licence v3.0 | daily |
| EU | TARIC extract, DG TAXUD | Official daily ZIP; full database via CIRCABC | Commission reuse policy, Decision 2011/833/EU, standard licence CC BY 4.0 | daily |
| EG | Egyptian Customs Authority | Portal lookup, no bulk export | Not stated by the publisher; internal reference only | amended by decree |

### What we do not use, and why

- **WTO IDB/CTS** (applied and bound rates for about 150 economies at HS6): publication is
  allowed for analytical work with WTO acknowledgement, but re-dissemination "which goes
  beyond the purpose of publication of analytical work" needs the WTO Secretariat's prior
  approval, and publication is capped at HS6 without each member's written permission. A
  public rate lookup is re-dissemination, so this needs a permission letter, not a build.
- **UNCTAD TRAINS** (same universe, plus preferential regimes, via WITS): free to use, but the
  terms forbid disseminating the data or parts of it in other dissemination tools without
  written permission.
- **UN Comtrade**: UN copyright, internal use only, no re-dissemination without UNSD
  permission.
- **ITC Market Access Map / Access2Markets non-EU tariffs**: both rest on "Mendel", a
  commercial provider.

## Before a build

The generated stores are not committed except the US schedule. A deployment that wants a
country in the selector runs its loader, then the manifest, before the site is built:

```bash
python3 scripts/load-tariffs.py US --out data/tariffs/us --effective-from 2026-01-01
python3 scripts/build-tariff-manifest.py
```

Without a store the selector still lists the country and says no schedule is loaded, which is
the intended answer rather than a failure.

## Running a loader

```bash
python3 scripts/load-tariffs.py US --out data/tariffs/us --effective-from 2026-01-01
python3 scripts/load-tariffs.py CA --out data/tariffs/ca
python3 scripts/load-tariffs.py EU --out data/tariffs/eu --latest
python3 scripts/load-tariffs.py GB --out data/tariffs/gb --chapters 01,02
python3 scripts/build-tariff-manifest.py
```

The US schedule needs `--effective-from`: the official export does not carry the date the
revision took effect, so the loader asks rather than assuming the download date is that day.
Canada and the EU carry their own dates, and the loader uses those per line.

The TARIC extract carries a numeric measure type and nothing else, so a type has to be named
before its rate can be published; an unnamed type is counted in `skipped`, never guessed.
`data/reference/taric-measure-types.json` names 103 (third country duty), 142 (tariff
preference) and 143 (preferential tariff quota), and nothing else: 145 and 146 carry a
condition string rather than a rate, 488 and 490 carry a value per unit, and 564 and 724 are
controls. The labels were read from HMRC's published measure-type list, which uses the shared
TARIC code space, because DG TAXUD's own reference sits behind CIRCABC and CIRCABC refuses
unauthenticated access; the file records that provenance and is the only place to change it.

A daily extract is a delta. Loaded from today's publication it yields the preference changes
of that day (154 lines), not the 27-country schedule; the release records
`coverage: daily-extract:<stamp>` and the site shows it. A full EU store needs the TARIC full
database extraction from CIRCABC, which is a manual download.

The UK API throttles. A full schedule is roughly one request per heading, one per commodity
and one per measure, so the loader paces itself, backs off on 429, and stops at its request
budget. Run it as a scoped, slow job, not inside a build.

## What the site shows

`site/tariffs.js` reads `data/tariffs/index.json` and one chapter file per lookup. The page
shows, for every rate: the regime, the origin scope, the effective date, the legal citation,
and the release's attribution, licence and as-of date. A ten-digit query on a schedule that
sets the duty at eight digits is answered by that eight-digit parent line, named as such. A
country without a store, or a chapter that is not loaded, says so.

## Open items

- Replace the measure-type labels in `data/reference/taric-measure-types.json` with DG TAXUD's
  own list when CIRCABC can be reached, and download the full TARIC database extraction so the
  EU store is a schedule rather than a day's delta.
- A WTO (and UNCTAD) written-permission request for HS6 publication, if the global baseline is
  wanted later.
- HMRC's 2026 developer portal may gate the public Trade Tariff API; re-check before relying
  on a key-free crawl.
- Egypt remains the only jurisdiction with a hand-checked sample rather than a loaded
  schedule; its portal publishes no bulk export and states no reuse licence.
