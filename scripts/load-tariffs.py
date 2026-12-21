"""Load one jurisdiction's official tariff schedule into a checked data store.

    python3 scripts/load-tariffs.py US --out data/tariffs/us --effective-from 2026-01-01
    python3 scripts/load-tariffs.py CA --out data/tariffs/ca
    python3 scripts/load-tariffs.py EU --out data/tariffs/eu --latest
    python3 scripts/load-tariffs.py GB --out data/tariffs/gb --chapters 01,02

Every run writes ``index.json`` (release metadata, licence, attribution, counts, per-chapter
checksums) and one file per HS chapter into ``chapters/``. Nothing is published from here:
the site build reads the store and the sources page shows the attribution.

The US schedule's effective date is required, because the official export does not carry it.
The Canadian and EU files carry their own dates, and the loader uses those.
"""
import argparse
import re
from datetime import date
from pathlib import Path
from sys import exit as exit_process
from urllib.request import Request, urlopen

from tariff_loaders import au, canada, eu_cn, eu_taric, uk_bulk, uk_tariff, us_hts
from tariff_loaders.base import JURISDICTIONS, LoaderError, read_store, write_store

GB_BULK_URL = ("https://data.api.trade.gov.uk/v1/datasets/uk-tariff-2021-01-01/versions/{version}"
               "/reports/measures-on-declarable-commodities/data?format=csv&download")
TARIC_DAILY = "https://ec.europa.eu/taxation_customs/dds2/taric/daily_publications.jsp?Lang=en"
TARIC_DOWNLOAD = ("https://ec.europa.eu/taxation_customs/dds2/taric/taric_management.jsp"
                  "?publicationDate={stamp}&message=extract")


def fetch_bytes(url, timeout=300):
    request = Request(url, headers={"User-Agent": us_hts.USER_AGENT, "Accept": "*/*"})
    with urlopen(request, timeout=timeout) as response:  # noqa: S310 - fixed official hosts
        return response.read()


def latest_taric(fetcher=fetch_bytes):
    page = fetcher(TARIC_DAILY).decode("utf-8", "replace")
    stamps = re.findall(r"publicationDate=(\d{4}-\d{2}-\d{2} \d{2}:\d{2})", page)
    if not stamps:
        raise LoaderError("could not find a publication date on the TARIC daily updates page")
    stamp = max(stamps)
    return stamp, fetcher(TARIC_DOWNLOAD.format(stamp=stamp.replace(" ", "%20")))


def run(args):
    if args.jurisdiction == "US":
        payload = Path(args.from_file).read_bytes() if args.from_file else fetch_bytes(us_hts.EXPORT_URL)
        revision = args.revision or (us_hts.current_release().get("description", "HTSUS")
                                     if not args.from_file else "HTSUS")
        if not args.effective_from:
            raise LoaderError("--effective-from is required for the US schedule: the export does not "
                              "carry the date the revision took effect")
        return us_hts.load(payload, effective_from=args.effective_from, as_of_date=args.as_of,
                           revision=revision, currency=args.currency)
    if args.jurisdiction == "CA":
        payload = Path(args.from_file).read_bytes() if args.from_file else fetch_bytes(canada.WORKBOOK_URL)
        return canada.load(payload, as_of_date=args.as_of, revision=args.revision or canada.REVISION)
    if args.jurisdiction == "EU" and args.annex:
        # The schedule: Annex I of the Combined Nomenclature, replaced each January.
        payload = Path(args.from_file).read_text(encoding="utf-8") if args.from_file else None
        return eu_cn.load(as_of_date=args.as_of, payload=payload)
    if args.jurisdiction == "EU":
        if args.from_file:
            payload = Path(args.from_file).read_bytes()
            coverage = "file"
        else:
            stamp, payload = latest_taric()
            coverage = f"daily-extract:{stamp}"
        return eu_taric.load(payload, as_of_date=args.as_of, coverage=coverage,
                             published_on=args.published_on)
    if args.jurisdiction == "AU":
        chapters = [int(part.strip()) for part in (args.chapters or "").split(",") if part.strip()] or None
        if args.from_file:
            html_text = Path(args.from_file).read_text(encoding="utf-8")
            found, _skipped = au.parse_chapter(html_text, chapter=(chapters or [1])[0], as_of_date=args.as_of)
            release = au.load([], as_of_date=args.as_of)[0]
            return release, found
        return au.load(chapters, as_of_date=args.as_of, sleep_seconds=1.0,
                       progress=lambda chapter, n: print(f"  chapter {chapter:02d}: {n} lines", flush=True))
    if args.jurisdiction == "GB":
        # The bulk report is the whole schedule in one file, versioned by the publisher. The
        # API crawl stays for a scoped check of a chapter or two, but a full load comes from
        # the download: the unauthenticated API will not serve fifteen thousand requests.
        if args.from_file and str(args.from_file).lower().endswith(".csv"):
            if not args.bulk_version:
                raise LoaderError("--bulk-version is required with the bulk report: the store has to say "
                                  "which version of the tariff it holds")
            return uk_bulk.load(args.from_file, as_of_date=args.as_of, version=args.bulk_version,
                                source_url=GB_BULK_URL.format(version=args.bulk_version))
        chapters = [part.strip().zfill(2) for part in (args.chapters or "01").split(",") if part.strip()]
        return uk_tariff.load(chapters, as_of_date=args.as_of, max_requests=args.max_requests)
    raise LoaderError(f"no loader wired for {args.jurisdiction}")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("jurisdiction", choices=["US", "GB", "EU", "CA", "AU"])
    parser.add_argument("--out", type=Path, required=True, help="Store directory, e.g. data/tariffs/us")
    parser.add_argument("--effective-from", help="Date the loaded revision took effect (YYYY-MM-DD); US only")
    parser.add_argument("--as-of", default=date.today().isoformat(), help="Date we observed the source")
    parser.add_argument("--revision", help="Override the publisher's revision label")
    parser.add_argument("--currency", default="USD", help="Currency for specific duties (US only)")
    parser.add_argument("--from-file", type=Path, help="Read a saved payload instead of fetching")
    parser.add_argument("--latest", action="store_true", help="EU: take the newest daily publication")
    parser.add_argument("--annex", action="store_true",
                        help="EU: load Annex I of the Combined Nomenclature (the schedule) instead of a daily TARIC extract")
    parser.add_argument("--chapters", help="GB: comma-separated chapter numbers to crawl")
    parser.add_argument("--max-requests", type=int, default=4000, help="GB: request budget for the crawl")
    parser.add_argument("--bulk-version", help="GB: the bulk download version the CSV came from, e.g. v4.0.1690")
    parser.add_argument("--limit", type=int, help="Stop after N published lines (smoke runs only)")
    parser.add_argument("--published-on", default=None,
                        help="EU only: the publication date the extract was taken for, as the store prints it")
    parser.add_argument("--keep-lines", action="store_true", help="Also write one flat lines.json")
    args = parser.parse_args(argv)

    try:
        release, lines = run(args)
        if args.limit:
            lines = lines[:args.limit]
        index = write_store(args.out, release, lines, keep_lines=args.keep_lines)
    except LoaderError as error:
        print(f"load failed: {error}")
        return 2

    read_store(args.out)  # proves the checksums and counts agree before we call it done
    counts = index["counts"]
    print(f"{args.jurisdiction} {index['release']['id']}: {counts['lines']} lines "
          f"({', '.join(f'{k} {v}' for k, v in sorted(counts['by_method'].items()))}) -> {args.out}")
    print(f"licence: {JURISDICTIONS[args.jurisdiction]['licence']}")
    return 0


if __name__ == "__main__":
    exit_process(main())
