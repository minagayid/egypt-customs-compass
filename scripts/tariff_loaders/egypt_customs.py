"""Load the Egyptian Customs Authority's published tariff from the crawled parts.

The authority publishes the tariff as a paginated lookup, not as a file, so the rows come
from scripts/crawl-egypt-tariff.py: one JSONL file per HS chapter in data/tariffs/eg/parts.
Each line carries an Arabic description and the taxes the authority prints beside it, in the
form "ضريبة الوارد :  5%" and "ضريبة قيمه مضافه :  14% (...)".

The lookup states no effective date for a line, and this loader will not invent one: every
line takes the date the authority was read as its effective date, and says so in its
eligibility note and its legal citation. A reader then sees a date that is true rather than
a date that is plausible.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

from .base import LoaderError, TariffLine, release_record, validate_lines, write_store

JURISDICTION = "EG"
DUTY_LABEL = "ضريبة الوارد"
VAT_LABEL = "ضريبة قيمه مضافه"
PERCENT = re.compile(r"(\d+(?:\.\d+)?)\s*%")
ZERO_WORDS = ("صفر", "معفى", "معفي")


def _tax(parts, label):
    for text in parts:
        if label in text:
            return text.split(":", 1)[1].strip() if ":" in text else ""
    return None


def _rate(text, what, code):
    if text is None:
        return None
    match = PERCENT.search(text)
    if match:
        return {"method": "ad_valorem", "rate_bps": int(round(float(match.group(1)) * 100)),
                "raw_rate_text": text}
    if any(word in text for word in ZERO_WORDS) and "%" not in text:
        return {"method": "ad_valorem", "rate_bps": 0, "raw_rate_text": text}
    if not text.strip():
        raise LoaderError(f"{code}: {what} printed with no value")
    return {"method": "other", "raw_rate_text": text}


def load_parts(parts_dir: Path, read_on: str) -> list:
    """Every line of every crawled chapter as tariff rows, duty and VAT separately."""
    files = sorted(parts_dir.glob("chapter-*.jsonl"))
    if not files:
        raise LoaderError(f"no crawled parts in {parts_dir}")
    lines = []
    vat_only = []
    no_rate = []
    for path in files:
        for raw in path.read_text(encoding="utf-8").splitlines():
            if not raw.strip():
                continue
            row = json.loads(raw)
            code = str(row["national_code"]).replace("/", "")
            if not code.isdigit() or len(code) != 10:
                raise LoaderError(f"{path.name}: {row['national_code']!r} is not a ten-digit line")
            if row.get("refused"):
                raise LoaderError(f"{path.name}: line {row['national_code']} was refused "
                                  f"({row['refused']}); re-crawl before loading")
            taxes = row.get("taxes_ar") or []
            duty = _rate(_tax(taxes, DUTY_LABEL), "import duty", code)
            vat = _rate(_tax(taxes, VAT_LABEL), "VAT", code)
            if duty is None and vat is None:
                no_rate.append(code)
                duty = {"method": "other",
                        "raw_rate_text": "no duty or VAT printed by the authority"}
            elif duty is None:
                vat_only.append(code)
            note = ("Read from the authority's lookup on " + read_on +
                    ", which prints no per-line effective date; this is the date it was read.")
            citation = (f"Egyptian Customs Authority tariff lookup, line {row['national_code']} "
                        f"(read {read_on})")
            for component, parsed in (("duty", duty), ("vat", vat)):
                if parsed is None:
                    continue
                lines.append(TariffLine(
                    jurisdiction=JURISDICTION, national_code=code,
                    label_en=row.get("short_description_ar") or row.get("description_ar") or "",
                    label_ar=row.get("description_ar") or "",
                    direction="import", regime="mfn", origin_scope="as-published",
                    component=component, method=parsed["method"],
                    rate_bps=parsed.get("rate_bps"), raw_rate_text=parsed["raw_rate_text"],
                    eligibility_note=note, effective_from=read_on, legal_citation=citation,
                ))
    load_parts.vat_only = vat_only
    load_parts.no_rate = no_rate
    return lines


def build(parts_dir: Path, out_dir: Path, provenance: dict, read_on: str) -> dict:
    lines = validate_lines(load_parts(parts_dir, read_on), JURISDICTION)
    release = release_record(
        JURISDICTION, title="Egyptian Customs Authority tariff",
        as_of_date=read_on, schedule_effective_from=read_on,
        source_url=provenance["publisher_url"], publisher=provenance["publisher"],
        reuse_status="official-document",
    )
    release["label_en"] = provenance["label_en"]
    release["label_ar"] = provenance["label_ar"]
    release["coverage"] = "full-schedule"
    vat_only = getattr(load_parts, "vat_only", [])
    no_rate = getattr(load_parts, "no_rate", [])
    release["notes"] = (
        f"{len(vat_only)} lines print VAT only, with no import duty entry; no duty is claimed for them. "
        + (f"{len(no_rate)} lines print no duty and no VAT; they are carried with no rate claimed. "
           if no_rate else "")
        + "Agreement rates, table tax and the fee lines the authority prints beside a line are not loaded yet.")
    return write_store(out_dir, release, lines)
