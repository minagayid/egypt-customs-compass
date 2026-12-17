"""Load the EU TARIC extract published by DG Taxation and Customs Union.

Source: the official daily publication, a ZIP of spreadsheets, no key, no login
(taric_management.jsp?publicationDate=...&message=extract). The full database extraction is
published separately through CIRCABC; this loader accepts either file set, because both use
the same sheets.

Licence: Commission reuse policy (Decision 2011/833/EU, standard licence CC BY 4.0), reuse
with acknowledgement.

A TARIC measure is only published when its measure type is named in
data/reference/taric-measure-types.json, because the extract gives a numeric type code and
nothing else. An unnamed type is counted and skipped, never guessed at, and the release
records that it came from a daily extract rather than the full database.
"""
from __future__ import annotations

from datetime import datetime
from io import BytesIO
from json import loads
from pathlib import Path
from zipfile import ZipFile

import re

from .base import LoaderError, TariffLine, check_effective_from, parse_rate, release_record, validate_lines

MEASURE_TYPES = Path(__file__).resolve().parents[2] / "data" / "reference" / "taric-measure-types.json"


def load_measure_types(path: Path = MEASURE_TYPES) -> dict:
    if not path.exists():
        return {}
    return loads(path.read_text(encoding="utf-8")).get("measure_types", {})


def _iso(value) -> str | None:
    """TARIC writes dd/mm/yyyy HH:MM."""
    if isinstance(value, datetime):
        return value.date().isoformat()
    text = str(value or "").strip()
    if len(text) >= 10 and text[2] == "/" and text[5] == "/":
        try:
            return datetime.strptime(text[:10], "%d/%m/%Y").date().isoformat()
        except ValueError:
            return None
    return None


# TARIC specific-duty units, as published in the DUTY field.
UNITS = {"DTN": ("100 kg", 100), "HLT": ("hl", 1), "KGM": ("kg", 1), "LTR": ("l", 1),
         "M2": ("m2", 1), "M3": ("m3", 1), "GRM": ("g", 1), "TNE": ("t", 1)}


def parse_taric_duty(text: str, currency: str = "EUR") -> dict:
    """TARIC writes conditions and specific duties in its own shapes.

    A DUTY value that starts with "Cond:" is a condition set, not a rate, and is refused
    here so the caller can count it. "12.5 EUR DTN" is a specific duty per 100 kg.
    """
    raw = " ".join(str(text or "").split())
    if not raw:
        raise LoaderError("empty TARIC duty")
    if raw.lower().startswith("cond:"):
        raise LoaderError("conditional measure, not a rate")
    match = re.match(r"^(\d+(?:\.\d+)?)\s*(EUR|EUC)\s*([A-Z0-9/]+)$", raw)
    if match:
        amount = float(match.group(1))
        unit_code = match.group(3).split("/")[0]
        unit, factor = UNITS.get(unit_code, (unit_code.lower(), 1))
        return {"method": "per_unit", "amount_minor": int(round(amount * 100 * factor)),
                "currency": currency, "unit": unit, "raw_rate_text": raw}
    return parse_rate(raw, currency=currency)


def digits(value) -> str:
    return "".join(c for c in str(value or "") if c.isdigit())


def _sheet(book, prefix: str):
    for name in book.sheetnames:
        if name.startswith(prefix):
            return book[name]
    raise LoaderError(f"TARIC extract has no {prefix}* sheet")


def _records(sheet):
    rows = sheet.iter_rows(values_only=True)
    header = [str(cell or "").strip() for cell in next(rows)]
    for row in rows:
        yield dict(zip(header, row))


def load(payload, *, as_of_date: str, measure_types: dict | None = None,
         coverage: str = "daily-extract", source_url: str | None = None,
         published_on: str | None = None):
    check_effective_from(as_of_date, "as_of_date")
    measure_types = measure_types if measure_types is not None else load_measure_types()
    if not measure_types:
        raise LoaderError(
            "the TARIC measure-type map is empty (data/reference/taric-measure-types.json). "
            "Fill it from the TARIC measure-type reference before loading the EU: the extract "
            "gives only numeric type codes, and publishing a rate under the wrong type would "
            "be worse than publishing nothing.")
    try:
        from openpyxl import load_workbook
    except ImportError:  # pragma: no cover - environment guard
        raise LoaderError("the EU loader needs openpyxl (pip install openpyxl)") from None

    stream = BytesIO(payload) if isinstance(payload, (bytes, bytearray)) else payload
    archive = ZipFile(stream)
    names = archive.namelist()
    measures_name = next((n for n in names if n.startswith("Measures_")), None)
    goods_name = next((n for n in names if n.startswith("Goods_Nomenclature_")), None)
    if not measures_name or not goods_name:
        raise LoaderError(f"TARIC extract is missing its sheets: {names}")
    measures_book = load_workbook(BytesIO(archive.read(measures_name)), read_only=True, data_only=True)
    goods_book = load_workbook(BytesIO(archive.read(goods_name)), read_only=True, data_only=True)

    labels: dict[str, str] = {}
    for record in _records(_sheet(goods_book, "Goods_Nomenclature")):
        if str(record.get("LANG_COD") or "").strip().upper() != "EN":
            continue
        code = digits(record.get("GOODS CODE"))
        text = str(record.get("DESCR_TEXT") or "").replace("<br>", " ")
        text = " ".join(text.split())
        if code and text:
            labels[code] = text

    lines: list[TariffLine] = []
    skipped = {"unnamed_measure_type": 0, "no_duty_text": 0, "no_effective_date": 0,
               "code_length": 0, "no_description_in_extract": 0, "second_measure_same_key": 0,
               "conditional_measure": 0}
    seen: set = set()
    for record in _records(_sheet(measures_book, "Measures")):
        if str(record.get("PUBLISH") or "").strip().upper() == "DELETE":
            continue
        code = digits(record.get("GOODS CODE"))
        if len(code) not in (8, 10):
            skipped["code_length"] += 1
            continue
        type_id = str(record.get("MEAS_TYP_ID") or "").strip()
        mapping = measure_types.get(type_id)
        if not mapping:
            skipped["unnamed_measure_type"] += 1
            continue
        duty = str(record.get("DUTY") or "").strip()
        if not duty:
            skipped["no_duty_text"] += 1
            continue
        effective = _iso(record.get("START_DATE"))
        if not effective:
            skipped["no_effective_date"] += 1
            continue
        try:
            parsed = parse_taric_duty(duty, currency="EUR")
        except LoaderError:
            skipped["conditional_measure"] += 1
            continue
        label = labels.get(code)
        if not label:
            # A daily extract carries only the descriptions that changed that day. A missing
            # description is counted, not invented: the code is the identifier the user typed.
            skipped["no_description_in_extract"] += 1
        lines.append(TariffLine(
            jurisdiction="EU", national_code=code, label_en=label, label_ar=None,
            direction="import", regime=mapping.get("regime", "taric-measure"),
            origin_scope=mapping.get("origin_scope") or str(record.get("GEOGR_AREA") or "").strip(),
            component=mapping.get("component", "duty"), method=parsed["method"],
            rate_bps=parsed.get("rate_bps"), amount_minor=parsed.get("amount_minor"),
            currency=parsed.get("currency"), unit=parsed.get("unit"),
            raw_rate_text=parsed["raw_rate_text"], eligibility_note=parsed.get("eligibility_note"),
            origin_evidence_required=int(mapping.get("origin_evidence_required", 0)),
            effective_from=effective,
            legal_citation=f"TARIC {record.get('REGULATION') or ''} measure type {type_id}".strip(),
        ))
        # The extract can carry several measures that share our key (quota order numbers,
        # additional codes). The first is kept and the rest are counted, never merged.
        if lines[-1].key() in seen:
            lines.pop()
            skipped["second_measure_same_key"] += 1
        else:
            seen.add(lines[-1].key())

    if not lines:
        raise LoaderError(f"TARIC extract produced no publishable lines; skipped {skipped}")
    stamp = (published_on or as_of_date).strip()
    release = release_record("EU", title=f"EU TARIC extract {as_of_date}", as_of_date=as_of_date,
                             schedule_effective_from=min(line.effective_from for line in lines),
                             source_url=source_url)
    release["coverage"] = (f"daily-extract:{stamp}" if published_on and coverage == "file" else coverage)
    release["skipped"] = skipped
    # The label travels with the store, so a set of published measures can never be read as the
    # tariff: any page that shows one of these rates has to show this sentence with it.
    iso = stamp[:10]
    parts = iso.split("-")
    en_date = ar_date = iso
    if len(parts) == 3 and all(p.isdigit() for p in parts):
        months_en = ("January February March April May June July August September October "
                     "November December").split()
        months_ar = ("يناير فبراير مارس أبريل مايو يونيو يوليو أغسطس سبتمبر أكتوبر نوفمبر ديسمبر").split()
        day, month = int(parts[2]), int(parts[1])
        if 1 <= month <= 12:
            en_date = f"{day} {months_en[month - 1]} {parts[0]}"
            ar_date = f"{day} {months_ar[month - 1]} {parts[0]}"
    release["label_en"] = (f"Measures published on {en_date}, taking effect from "
                           f"{release['schedule_effective_from']}. This is the day's publication, "
                           "not the rates in force.")
    release["label_ar"] = (f"تدابير منشورة في {ar_date}، سارية من "
                           f"{release['schedule_effective_from']}. ده منشور اليوم، مش الرسوم السارية.")
    release["notes"] = ("Loaded from the official TARIC daily publication extract. It carries the "
                        "measures published that day, which are future-dated because EU regulations "
                        "start on the first of a coming month; it carries no third-country (MFN) duty "
                        "and is not a snapshot of the tariff on any date. Measure types not named in "
                        "data/reference/taric-measure-types.json are counted in skipped, not published.")
    return release, validate_lines(lines, "EU")
