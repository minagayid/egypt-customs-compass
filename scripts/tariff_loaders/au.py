"""Australia: the Working Tariff, Schedule 3 of the Customs Tariff Act 1995.

The Australian Border Force publishes the Working Tariff as HTML, one page per
chapter of Schedule 3, and that is what this loader reads:

    https://www.abf.gov.au/importing-exporting-and-manufacturing/
        tariff-classification/current-tariff/schedule-3/section-<roman>/chapter-<nn>

Each page carries tables of the schedule's rows: an eight-digit reference
number, an optional two-digit statistical code, a description, the rate, and a
link to the tariff concession orders for that line. Statistical sub-rows carry
only the two-digit code and a description, and take their rate from the line
above unless they print one.

What this loader does not do, and says so in the release notes:

  - It loads the general rate column only. The preferential rates for each free
    trade agreement live in Schedules 4 to 9 and are not on these pages.
  - Concessions (Schedule 4) and tariff concession orders are not loaded. The
    page prints a link to them per line; a concession is a different answer to
    the same question and needs its own source.
  - The Working Tariff prints no per-line effective date. Where a rate carries
    its own "From <date>:" phases the date of the phase in force is used, and
    where it carries none the date we read it is used and recorded as such.
    A date is never invented.

Licence: the Department of Home Affairs publishes its material under a Creative
Commons Attribution 3.0 Australia licence, attributed to the Australian
Government Department of Home Affairs. Recorded in the jurisdiction registry.
"""
from __future__ import annotations

import re
from datetime import date, datetime
from html import unescape

from .base import JURISDICTIONS, LoaderError, TariffLine, check_effective_from, release_record, validate_lines

BASE = ("https://www.abf.gov.au/importing-exporting-and-manufacturing/"
        "tariff-classification/current-tariff/schedule-3")

# Section number -> (first chapter, last chapter), read from the Schedule 3 page.
SECTIONS = {
    "i": (1, 5), "ii": (6, 14), "iii": (15, 15), "iv": (16, 24), "v": (25, 27),
    "vi": (28, 38), "vii": (39, 40), "viii": (41, 43), "ix": (44, 46), "x": (47, 49),
    "xi": (50, 63), "xii": (64, 67), "xiii": (68, 70), "xiv": (71, 71), "xv": (72, 83),
    "xvi": (84, 85), "xvii": (86, 89), "xviii": (90, 92), "xix": (93, 93), "xx": (94, 96),
    "xxi": (97, 97),
}

ROMAN = {"i": "i", "ii": "ii", "iii": "iii", "iv": "iv", "v": "v", "vi": "vi", "vii": "vii",
         "viii": "viii", "ix": "ix", "x": "x", "xi": "xi", "xii": "xii", "xiii": "xiii",
         "xiv": "xiv", "xv": "xv", "xvi": "xvi", "xvii": "xvii", "xviii": "xviii",
         "xix": "xix", "xx": "xx", "xxi": "xxi"}

MONTHS = {m: i for i, m in enumerate(
    ["january", "february", "march", "april", "may", "june", "july", "august",
     "september", "october", "november", "december"], start=1)}

ROW = re.compile(r"(?is)<tr[^>]*>(.*?)</tr>")
CELL = re.compile(r"(?is)<t[dh][^>]*>(.*?)</t[dh]>")
TAG = re.compile(r"(?s)<[^>]+>")
PHASE = re.compile(r"(?i)\bfrom\s+(\d{1,2}\s+[A-Za-z]+\s+\d{4})\s*:")
REF8 = re.compile(r"^(\d{4})\.(\d{2})\.(\d{2})$")
REF6 = re.compile(r"^(\d{4})\.(\d{2})$")
STAT = re.compile(r"^\d{2}$")


def section_of(chapter: int) -> str:
    for name, (first, last) in SECTIONS.items():
        if first <= chapter <= last:
            return name
    raise LoaderError(f"chapter {chapter} is not in Schedule 3")


def chapter_url(chapter: int) -> str:
    return f"{BASE}/section-{section_of(chapter)}/chapter-{chapter}"


def fetch_html(url: str, timeout: int = 90) -> str:
    from urllib.request import Request, urlopen
    request = Request(url, headers={"User-Agent": "atlas-workbench customs loader (one request a second)"})
    with urlopen(request, timeout=timeout) as response:  # noqa: S310 - a fixed https host
        return response.read().decode("utf-8", "replace")


def text_of(cell: str) -> str:
    return re.sub(r"\s+", " ", unescape(TAG.sub(" ", cell))).strip()


def clean_description(text: str) -> str:
    """The publisher's own words, without the schedule's typographic scaffolding.

    Schedule 3 indents each line with dashes ("--- Other", "-- Single
    loudspeakers"), ends some rows with a semicolon and pads others with
    non-breaking spaces. The dashes are the schedule's way of showing depth, not
    part of the description, and a reader on an Arabic page should not be handed
    "--- Goods, as follows:" as prose. The words themselves are never touched:
    a tariff description is the authority's text, and a rewritten one is a
    different description.
    """
    cleaned = str(text or "")
    cleaned = cleaned.replace("\u00a0", " ")
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    cleaned = re.sub(r"^[-\u2013\u2014\s]+", "", cleaned)   # leading dashes and indentation
    cleaned = re.sub(r"\s*[;:]\s*$", "", cleaned)            # a trailing separator
    return cleaned.strip()


def iso_date(value: str) -> str | None:
    """'1 July 2019' -> '2019-07-01'. None when the words are not a date."""
    match = re.match(r"(?i)^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$", str(value or "").strip())
    if not match:
        return None
    month = MONTHS.get(match.group(2).lower())
    if not month:
        return None
    try:
        return date(int(match.group(3)), month, int(match.group(1))).isoformat()
    except ValueError:
        return None


def phases(rate_text: str) -> list[tuple[str | None, str]]:
    """A rate string split into its dated phases, oldest first.

    "5% From 1 July 2018: 3.75% From 1 July 2019: Free" is three rates with two
    start dates. The first phase carries no printed date, because it applies from
    the start of the schedule; it keeps None so the caller can say so.
    """
    raw = str(rate_text or "").strip()
    if not raw:
        return []
    marks = list(PHASE.finditer(raw))
    if not marks:
        return [(None, raw)]
    out = [(None, raw[:marks[0].start()].strip())]
    for index, mark in enumerate(marks):
        end = marks[index + 1].start() if index + 1 < len(marks) else len(raw)
        out.append((iso_date(mark.group(1)), raw[mark.end():end].strip()))
    return [(when, rate) for when, rate in out if rate]


def rate_at(rate_text: str, as_of: str) -> tuple[dict, str | None, bool]:
    """The rate in force on a date, from a possibly phased rate string.

    Returns the parsed rate, the date that phase started (None when the schedule
    prints none) and whether the string carried phases at all.
    """
    series = phases(rate_text)
    if not series:
        raise LoaderError(f"no rate text: {rate_text!r}")
    if len(series) == 1 and series[0][0] is None:
        return parse_au_rate(series[0][1]), None, False
    chosen = None
    for when, rate in series:
        if when is None or when <= as_of:
            chosen = (when, rate)
    if chosen is None:
        chosen = series[0]
    return parse_au_rate(chosen[1]), chosen[0], True


AGREEMENT = re.compile(r"(?<!^)\s+(?=[A-Z]{2,4}:[^\s])")


def split_preferential(rate_text: str) -> tuple[str, list[tuple[str, str]]]:
    """Separate the general rate from the preferential rates printed beside it.

    The Working Tariff prints one cell like "5% DCS:4% DCT:5%" or "5% CA:Free":
    the general rate first, then the authority's own code for each preferential
    rate. The codes are the publisher's; this loader keeps them as written and
    does not expand them into country or agreement names, because guessing which
    agreement a two- or three-letter code stands for would put a wrong origin on
    a rate.
    """
    raw = str(rate_text or "").strip()
    parts = AGREEMENT.split(raw)
    general = parts[0].strip()
    pairs = []
    for part in parts[1:]:
        match = re.match(r"^([A-Z]{2,4}):(.+)$", part.strip())
        if match:
            pairs.append((match.group(1), match.group(2).strip()))
    return general, pairs


def parse_au_rate(text: str) -> dict:
    """One Australian rate string, exactly as printed, without rounding."""
    raw = str(text or "").strip()
    lowered = raw.lower()
    if not raw:
        raise LoaderError("empty rate text")
    if lowered == "free":
        return {"method": "exempt", "raw_rate_text": raw}
    if lowered.startswith("free"):
        note = raw[raw.lower().index("free") + 4:].strip(" ()")
        return {"method": "exempt", "raw_rate_text": raw, "eligibility_note": note or None}
    match = re.match(r"^(\d+(?:\.\d+)?)\s*%$", raw)
    if match:
        return {"method": "ad_valorem", "rate_bps": int(round(float(match.group(1)) * 100)), "raw_rate_text": raw}
    # "5%, or $1.20/kg, whichever is greater" and anything else conditional stays
    # as printed: an amount that depends on a choice is not a percentage.
    return {"method": "compound", "raw_rate_text": raw}


def parse_chapter(html_text: str, *, chapter: int, as_of_date: str, source_url: str = "") -> tuple[list[TariffLine], dict]:
    lines: list[TariffLine] = []
    skipped = {"heading_row": 0, "subheading_row": 0, "no_rate": 0, "statistical_without_parent": 0,
               "duplicate": 0, "unparsed_rate": 0}
    seen: set[tuple] = set()
    current = None  # (code8, description, rate_text)

    for table in re.findall(r"(?is)<table.*?</table>", html_text):
        for row in ROW.findall(table):
            cells = [text_of(c) for c in CELL.findall(row)]
            if not cells:
                continue
            if cells[0].lower().startswith("reference number"):
                continue
            reference = cells[0].strip()

            if REF6.match(reference):
                skipped["subheading_row"] += 1
                current = None
                continue
            if re.fullmatch(r"\d{4}", reference):
                skipped["heading_row"] += 1
                current = None
                continue

            if REF8.match(reference):
                stat = cells[1].strip() if len(cells) > 1 else ""
                description = clean_description(cells[3]) if len(cells) > 3 else ""
                rate_text = cells[4].strip() if len(cells) > 4 else ""
                digits = reference.replace(".", "")
                code = digits + stat if STAT.match(stat) else digits
                current = (digits, description, rate_text, stat)
                if not rate_text:
                    skipped["no_rate"] += 1
                    continue
                made = build_lines(code, description, rate_text, as_of_date, chapter, source_url)
                if not made:
                    skipped["unparsed_rate"] += 1
                    continue
                for line in made:
                    if line.key() in seen:
                        skipped["duplicate"] += 1
                        continue
                    seen.add(line.key())
                    lines.append(line)
                continue

            if STAT.match(reference) and len(cells) >= 4:
                # A statistical sub-row: it belongs to the eight-digit line above
                # and inherits that line's rate unless it prints its own.
                if current is None:
                    skipped["statistical_without_parent"] += 1
                    continue
                digits, parent_description, parent_rate, _ = current
                description = clean_description(cells[2]) or parent_description
                rate_text = cells[3].strip() or parent_rate
                code = digits + reference
                if not rate_text:
                    skipped["no_rate"] += 1
                    continue
                made = build_lines(code, description, rate_text, as_of_date, chapter, source_url)
                if not made:
                    skipped["unparsed_rate"] += 1
                    continue
                for line in made:
                    if line.key() in seen:
                        skipped["duplicate"] += 1
                        continue
                    seen.add(line.key())
                    lines.append(line)
    return lines, skipped


def build_lines(code: str, description: str, rate_text: str, as_of_date: str, chapter: int,
                source_url: str) -> list[TariffLine]:
    """One row of the schedule: the general rate, and the preferential rates it prints."""
    general, preferential = split_preferential(rate_text)
    out = []
    # "general-tariff" rather than "general": the general rate is the one that
    # applies to every origin, and the page has a phrase for that. Calling it
    # "general" would print "general only", which reads like a restriction.
    base_line = build_line(code, description, general, as_of_date, chapter, source_url,
                           regime="mfn", origin_scope="general-tariff")
    if base_line is not None:
        out.append(base_line)
    for scope, rate in preferential:
        line = build_line(code, description, rate, as_of_date, chapter, source_url,
                          regime="preferential", origin_scope=scope,
                          note=f"preferential rate printed by the authority under the code {scope}")
        if line is not None:
            out.append(line)
    return out


def build_line(code: str, description: str, rate_text: str, as_of_date: str, chapter: int,
               source_url: str, regime: str = "mfn", origin_scope: str = "general-tariff",
               note: str | None = None) -> TariffLine | None:
    try:
        parsed, phase_from, phased = rate_at(rate_text, as_of_date)
    except LoaderError:
        return None
    effective = phase_from or as_of_date
    citation = f"Customs Tariff Act 1995, Schedule 3, {code[:4]}.{code[4:6]}.{code[6:8]}" + (
        f".{code[8:10]}" if len(code) == 10 else "")
    if phased:
        citation += " (rate phase printed on the line)"
    else:
        citation += f" (no per-line date printed; read {as_of_date})"
    return TariffLine(
        jurisdiction="AU",
        national_code=code,
        label_en=description,
        label_ar="",
        direction="import",
        regime=regime,
        origin_scope=origin_scope,
        component="duty",
        method=parsed["method"],
        effective_from=check_effective_from(effective),
        legal_citation=citation,
        valuation_base="customs-value",
        rate_bps=parsed.get("rate_bps"),
        raw_rate_text=parsed.get("raw_rate_text"),
        eligibility_note=note or parsed.get("eligibility_note"),
    )


# Chapter 77 is reserved for possible future use in the Harmonized System and the
# Australian schedule publishes no page for it. That is the schedule's shape, not a
# gap in the crawl, so it is named rather than counted as a failure.
RESERVED_CHAPTERS = {77}


def chapters_published() -> list[int]:
    return [c for c in range(1, 98) if c not in RESERVED_CHAPTERS]


def load(chapters=None, *, as_of_date: str, fetcher=fetch_html, source_url: str | None = None,
         sleep_seconds: float = 1.0, progress=None) -> tuple[dict, list[TariffLine]]:
    """Read the chapters named, or all of Schedule 3, into one release."""
    import time

    wanted = [int(c) for c in (chapters or chapters_published())]
    lines: list[TariffLine] = []
    totals = {"heading_row": 0, "subheading_row": 0, "no_rate": 0, "statistical_without_parent": 0,
              "duplicate": 0, "unparsed_rate": 0}
    done = []
    for index, chapter in enumerate(wanted):
        url = chapter_url(chapter)
        html_text = fetcher(url)
        found, skipped = parse_chapter(html_text, chapter=chapter, as_of_date=as_of_date, source_url=url)
        lines.extend(found)
        for key, value in skipped.items():
            totals[key] = totals.get(key, 0) + value
        done.append(chapter)
        if progress:
            progress(chapter, len(found))
        if sleep_seconds and index + 1 < len(wanted):
            time.sleep(sleep_seconds)

    whole = len(done) == len(chapters_published())
    scope = "the whole of Schedule 3" if whole else f"chapters {', '.join(f'{c:02d}' for c in done)}"
    release = release_record(
        "AU",
        title=f"Australian Working Tariff, {scope}",
        as_of_date=as_of_date,
        schedule_effective_from=as_of_date,
        source_url=source_url or f"{BASE}",
        publisher=JURISDICTIONS["AU"]["authority"],
    )
    release["coverage"] = f"chapters:{','.join(f'{c:02d}' for c in done)}"
    release["complete_scope"] = whole
    release["skipped"] = totals
    release["label_en"] = ("General rate of duty only, from Schedule 3. Preferential rates for each free trade "
                           "agreement, concessions and tariff concession orders are not in this store, and the "
                           "Working Tariff prints no per-line effective date: where a rate carries its own "
                           "phase date that date is used, otherwise the date the line was read is.")
    release["label_ar"] = ("الرسم العام بس، من الجدول ٣. الرسوم التفضيلية لكل اتفاقية تجارة حرة والتنازلات وأوامر "
                           "التنازل الجمركي مش في المخزن ده، والتعريفة الأسترالية مش بتطبع تاريخ سريان لكل بند: "
                           "لو الرسم فيه تاريخ مرحلة بنستخدمه، وإلا بنستخدم تاريخ قراية البند.")
    release["notes"] = ("Loaded from the Australian Border Force's online Working Tariff, one page per chapter. "
                        "The rate column on those pages is the general rate; agreement rates are published "
                        "separately. Where a rate prints phases ('5% From 1 July 2018: 3.75% ...') the phase in "
                        "force on the date read is the one recorded, and the printed text is kept whole. "
                        "Chapter 77 is reserved in the Harmonized System and has no page in Schedule 3, so the "
                        "whole of the published schedule is 96 chapters.")
    return release, validate_lines(lines, "AU")
