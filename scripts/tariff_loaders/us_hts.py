"""Load the Harmonized Tariff Schedule of the United States (USITC).

Source: the USITC's own bulk export, one keyless request for the whole schedule.
Licence: US federal government publication, no licence agreement, no copyright claimed
in the United States. Redistribution is allowed; attribution is recorded with the release.

What this loader will not do: invent a rate. A duty-defining line (eight digits) whose
three rate columns are all empty is an error, and the Column 2 and special-program
columns are kept as published text because a program list is not a single rate.
"""
from __future__ import annotations

from json import loads
from urllib.request import Request, urlopen

from .base import (LoaderError, TariffLine, check_effective_from, parse_rate,
                   release_record, validate_lines)

EXPORT_URL = ("https://hts.usitc.gov/reststop/exportList"
              "?from=0100&to=9999&format=JSON&styles=false")
RELEASE_URL = "https://hts.usitc.gov/reststop/currentRelease"
USER_AGENT = "customs-compass-loader/1.0 (+https://atlasworkbench.pages.dev/)"

# (column, regime, origin_scope, origin evidence required)
COLUMNS = (
    ("general", "mfn", "normal-trade-relations", 0),
    ("special", "preferential", "special-program", 1),
    ("other", "column-2", "non-normal-trade-relations", 0),
)


def fetch(url: str, timeout: int = 300) -> bytes:
    request = Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    with urlopen(request, timeout=timeout) as response:  # noqa: S310 - fixed official host
        return response.read()


def current_release(timeout: int = 60) -> dict:
    """The revision label the USITC is publishing right now, for the citation."""
    payload = loads(fetch(RELEASE_URL, timeout=timeout).decode("utf-8"))
    if not payload.get("description"):
        raise LoaderError("USITC currentRelease did not return a revision description")
    return payload


def digits(value) -> str:
    return "".join(character for character in str(value or "") if character.isdigit())


def _clean(text) -> str:
    return " ".join(str(text or "").split()).rstrip(":").strip()


def load(payload, *, effective_from: str, as_of_date: str, revision: str | None = None,
         source_url: str = EXPORT_URL, currency: str = "USD"):
    """Return (release, lines) for one HTS export payload.

    effective_from is the date the revision took effect. The USITC export does not carry
    it, so it is required and validated rather than guessed from the download time.
    """
    check_effective_from(effective_from)
    check_effective_from(as_of_date, "as_of_date")
    rows = loads(payload.decode("utf-8")) if isinstance(payload, (bytes, bytearray)) else payload
    if not isinstance(rows, list) or not rows:
        raise LoaderError("HTS export is empty or not a list")

    revision = revision or "HTSUS"
    ancestors: dict[int, str] = {}
    lines: list[TariffLine] = []
    missing_rates: list[str] = []
    skipped = {"chapter_99_no_rate": 0, "statistical_no_own_rate": 0}
    for row in rows:
        if not isinstance(row, dict):
            raise LoaderError("HTS export contains a non-object row")
        code = digits(row.get("htsno"))
        try:
            indent = int(row.get("indent") or 0)
        except (TypeError, ValueError):
            raise LoaderError(f"row {row.get('htsno')!r} has a non-numeric indent") from None
        description = _clean(row.get("description"))
        if len(code) < 8:
            if description:
                ancestors[indent] = description
                for deeper in [key for key in ancestors if key > indent]:
                    del ancestors[deeper]
            continue
        if len(code) not in (8, 10):
            raise LoaderError(f"unexpected HTS code length for {row.get('htsno')!r}")

        path = [ancestors[key] for key in sorted(ancestors) if key < indent] + [description]
        label = " > ".join(part for part in path if part)
        rates = {column: (row.get(column) or "").strip() for column, *_ in COLUMNS}
        if not any(rates.values()):
            # Chapter 99 holds quota, temporary and trade-remedy lines whose rate is set by
            # the notes or by another heading, so a blank row there is expected. Everywhere
            # else an eight-digit line without a rate is a broken extract and we stop.
            if len(code) == 8 and not code.startswith("99"):
                missing_rates.append(code)
            elif len(code) == 8:
                skipped["chapter_99_no_rate"] += 1
            else:
                skipped["statistical_no_own_rate"] += 1
            continue

        for column, regime, scope, evidence in COLUMNS:
            text = rates[column]
            if not text:
                continue
            parsed = parse_rate(text, currency=currency)
            lines.append(TariffLine(
                jurisdiction="US", national_code=code, label_en=label, label_ar=None,
                direction="import", regime=regime, origin_scope=scope,
                component="duty", method=parsed["method"],
                rate_bps=parsed.get("rate_bps"), amount_minor=parsed.get("amount_minor"),
                currency=parsed.get("currency"), unit=parsed.get("unit"),
                raw_rate_text=parsed["raw_rate_text"],
                eligibility_note=parsed.get("eligibility_note"),
                origin_evidence_required=evidence,
                effective_from=effective_from,
                legal_citation=f"{revision}, HTSUS {row.get('htsno')}",
            ))

        additional = _clean(row.get("additionalDuties"))
        if additional:
            lines.append(TariffLine(
                jurisdiction="US", national_code=code, label_en=label, label_ar=None,
                direction="import", regime="additional-duty", origin_scope="as-published",
                component="duty", method="other", raw_rate_text=additional,
                eligibility_note="Additional duties as published in the HTS row; not included in the general rate.",
                origin_evidence_required=0, effective_from=effective_from,
                legal_citation=f"{revision}, HTSUS {row.get('htsno')} additional duties",
            ))

    if missing_rates:
        raise LoaderError(
            "duty-defining HTS lines with no rate in any column (refusing to publish a blank rate): "
            + ", ".join(missing_rates[:20]))

    release = release_record(
        "US", title=f"US Harmonized Tariff Schedule ({revision})", as_of_date=as_of_date,
        schedule_effective_from=effective_from, source_url=source_url)
    release["skipped"] = skipped
    release["notes"] = (
        "Chapter 99 lines without a rate of their own are counted, not published: their rate comes "
        "from the notes or from another heading. Statistical suffixes inherit their parent line's rate.")
    return release, validate_lines(lines, "US")
