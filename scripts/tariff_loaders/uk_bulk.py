"""Load the UK Trade Tariff from HMRC's published bulk download.

Source: data.api.trade.gov.uk, dataset uk-tariff-2021-01-01, one version per day, and within
a version the "measures on declarable commodities" report as CSV. No key, no login, Open
Government Licence v3.0.

Why this and not the API: the public JSON API rate-limits automated clients and asks for a
registered key. A full schedule is roughly 15,000 to 20,000 commodity requests, which the
unauthenticated API will not serve. The bulk report is the same data in one file, and it
carries the version it belongs to, so the store can say which day's version it holds.

The columns are the authority's: commodity code and description, measure type, duty
expression, effective start and end dates, geographical area, regulation. A row whose duty
expression is empty or "#NA" is a measure with no duty printed, and it is counted, not
published.
"""
from __future__ import annotations

import csv
from io import TextIOWrapper

from .base import LoaderError, TariffLine, check_effective_from, parse_rate, release_record, validate_lines
from .uk_tariff import regime_for

COLUMNS = (
    "commodity__code", "commodity__description", "measure__type__description",
    "measure__duty_expression", "measure__effective_start_date", "measure__effective_end_date",
    "measure__geographical_area__description", "measure__regulation__id", "id",
)
EMPTY = {"", "#NA", "N/A", "nan"}


def _clean(value) -> str:
    text = str(value or "").strip()
    return "" if text in EMPTY else text


def load(stream, *, as_of_date: str, version: str, source_url: str):
    """Stream the report and return (release, lines).

    ``stream`` is a path or a binary file object; the file is read as UTF-8 with the header
    row the publisher writes."""
    check_effective_from(as_of_date, "as_of_date")
    if hasattr(stream, "read"):
        text = TextIOWrapper(stream, encoding="utf-8", newline="")
        close = False
    else:
        text = open(stream, encoding="utf-8", newline="")
        close = True
    skipped = {"no_duty_text": 0, "unnamed_measure_type": 0, "no_effective_date": 0, "no_code": 0,
               "ended_before_read": 0, "second_measure_same_key": 0}
    lines: list[TariffLine] = []
    seen = set()
    try:
        reader = csv.DictReader(text)
        missing = [name for name in COLUMNS if name not in (reader.fieldnames or [])]
        if missing:
            raise LoaderError(f"UK bulk report is missing {missing}; the publisher changed the columns")
        for row in reader:
            code = "".join(c for c in _clean(row.get("commodity__code")) if c.isdigit())
            if not code:
                skipped["no_code"] += 1
                continue
            description = _clean(row.get("measure__type__description"))
            mapping = regime_for(description)
            if not mapping:
                skipped["unnamed_measure_type"] += 1
                continue
            duty = _clean(row.get("measure__duty_expression"))
            if not duty:
                skipped["no_duty_text"] += 1
                continue
            effective = _clean(row.get("measure__effective_start_date"))[:10]
            if len(effective) != 10:
                skipped["no_effective_date"] += 1
                continue
            # A measure that ended before the day we read the file is history, not a rate.
            ended = _clean(row.get("measure__effective_end_date"))[:10]
            if len(ended) == 10 and ended < as_of_date:
                skipped["ended_before_read"] += 1
                continue
            regime, scope, component, evidence = mapping
            area = _clean(row.get("measure__geographical_area__description"))
            parsed = parse_rate(duty, currency="GBP")
            line = TariffLine(
                jurisdiction="GB", national_code=code,
                label_en=_clean(row.get("commodity__description")), label_ar=None,
                direction="import", regime=regime,
                origin_scope=(area or scope) if regime == "preferential" else scope,
                component=component, method=parsed["method"],
                rate_bps=parsed.get("rate_bps"), amount_minor=parsed.get("amount_minor"),
                currency=parsed.get("currency"), unit=parsed.get("unit"),
                raw_rate_text=parsed["raw_rate_text"],
                eligibility_note=parsed.get("eligibility_note"),
                origin_evidence_required=evidence, effective_from=effective,
                legal_citation=f"UK Trade Tariff {version}, commodity {code}, "
                                f"{description}" + (f", {_clean(row.get('measure__regulation__id'))}"
                                                    if _clean(row.get("measure__regulation__id")) else ""),
            )
            if line.key() in seen:
                skipped["second_measure_same_key"] += 1
                continue
            seen.add(line.key())
            lines.append(line)
    finally:
        if close:
            text.close()

    if not lines:
        raise LoaderError(f"UK bulk report produced no publishable lines; skipped {skipped}")
    release = release_record("GB", title="UK Trade Tariff", as_of_date=as_of_date,
                             schedule_effective_from=min(line.effective_from for line in lines),
                             source_url=source_url)
    release["coverage"] = "full-schedule"
    # Preferences go to their own file per chapter; see write_store().
    release["store_layout"] = "split-preferential"
    release["bulk_version"] = version
    release["skipped"] = skipped
    release["notes"] = (
        f"Read from the published bulk download, version {version}: the whole schedule in one file, "
        "not a crawl. Duties come from each measure's own duty expression; a measure whose type the "
        "loader does not name, or whose duty expression is empty, is counted rather than published.")
    return release, validate_lines(lines, "GB")
