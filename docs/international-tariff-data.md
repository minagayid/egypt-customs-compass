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
| EG | Egyptian Customs Authority, public tariff lookup | Paginated table, crawled a chapter at a time | Egyptian IP Law No. 82 of 2002, Article 141: official documents are not protected | amended by decree |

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

The US and Egyptian stores are committed, and the build reads them from the repository: those
two are the countries the site carries today. A deployment that wants a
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

## The Egyptian store

Egypt publishes its tariff as a paginated lookup, not as a file: `customs.gov.eg/Services/Tarif`
gives ten lines a page for a chapter, and each line's detail is a small JSON document behind a
POST. `scripts/crawl-egypt-tariff.py` reads it a chapter at a time, one request a second over
one kept-alive connection, banking each chapter to `data/tariffs/eg/parts`; `scripts/load-egypt-tariff.py`
turns the parts into the store. Both are separate from the build: the build reads the committed
store and never touches the authority's site.

Three things the next crawl will meet again:

- **Chapter 95 answers HTTP 500 on every page of its own listing.** The search box does answer
  for a heading inside it, so the crawler falls back to searching `95NN` for each of the ninety
  nine headings and pages each one. A chapter is not unreadable because its listing is broken.
- **A search page holds ten rows, and a heading can have more.** Heading 9506 hid eleven lines
  behind its first page; every searched heading now pages until it runs out.
- **The listing is slow, four to six seconds a page**, and there is no page-size parameter to
  raise it. A full crawl is about 10,300 requests and takes hours, not minutes.

The lookup prints no effective date for a line, so the loader will not invent one: each line
carries the date it was read, and says so. It also prints VAT for every line but duty for not
every line: 28 lines print VAT only and 8 print neither. Those carry no rate claimed rather
than a zero. Agreement rates, table tax and the fee lines printed beside a line are not loaded
yet, and the store's own notes say so.

The UK API throttles. A full schedule is roughly one request per heading, one per commodity
and one per measure, so the loader paces itself, backs off on 429, and stops at its request
budget. Run it as a scoped, slow job, not inside a build.

## What the site shows

`site/tariffs.js` reads `data/tariffs/index.json` and one chapter file per lookup. The page
shows, for every rate: the regime, the origin scope, the effective date, the legal citation,
and the release's attribution, licence and as-of date. A ten-digit query on a schedule that
sets the duty at eight digits is answered by that eight-digit parent line, named as such. A
country without a store, or a chapter that is not loaded, says so.

## A late answer cannot paint another market's line

Every market change starts a new generation. The chapter read and the currency read carry the
generation and the market or the currency they were asked for, are aborted when the market
moves, and return without painting when they arrive after it. A card is bound to the market,
the code and the currency it was read under; `boundCurrent()` compares that record against the
page as it is now, and Add is live only while it still matches. This landed in 9126cde.

The guard was also sent as a patch on 18 December (`customs-stale-response-guard-785c054a`),
and that patch carries one hunk this tree does not have: a check in the worksheet-export
handler that shuts the export while the card is stale. It was superseded deliberately, not
lost. The worksheet keeps one key per market and every row records its own market, currency
and schedule, so the export cannot carry anything from a stale card; Add is shut and the add
handler re-checks the binding, which is the only way a row can enter the worksheet. Shutting
the export would remove something a reader wants for a risk that no longer exists. Mina
confirmed on 21 December that the export stays as it is. Do not re-apply that hunk.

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
