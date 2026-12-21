"""Load the Canadian Customs Tariff from the CBSA workbook.

Source: one official workbook per revision, no key, no login.
Licence: Open Government Licence - Canada, which allows copying, modifying and
publishing, including commercially, with attribution.

The workbook carries a rate column per trade agreement, so each column becomes its own
regime with the agreement as the origin scope. Rates we cannot express exactly are kept
as published text. A duty line without its own rate effective date is an error.
"""
from __future__ import annotations

from datetime import date, datetime
from io import BytesIO

from .base import LoaderError, TariffLine, check_effective_from, parse_rate, release_record, validate_lines

WORKBOOK_URL = ("https://www.cbsa-asfc.gc.ca/trade-commerce/tariff-tarif/2026/01-99/"
                "01-99-2026-3-eng.xlsx")
REVISION = "Customs Tariff 2026"
# Columns that are not a trade-agreement rate.
NOT_RATES = {"TARIFF", "EFF_DATE_DESC", "CHANGE_DESC", "EFF_DATE_RATE", "CHANGE_RATE", "SUB_CHAP",
             "DESC1", "DESC2", "DESC3", "FOOTNOTE", "UOM", "CAD", "row_id"}
BASE_REGIMES = {"MFN": ("mfn", "most-favoured-nation"), "GT": ("general-tariff", "general-tariff")}


def _iso(value) -> str | None:
    if isinstance(value, datetime):
        return value.date().isoformat()
    if isinstance(value, date):
        return value.isoformat()
    if isinstance(value, str) and len(value.strip()) >= 10:
        return value.strip()[:10]
    return None


def digits(value) -> str:
    return "".join(c for c in str(value or "") if c.isdigit())


def load(payload, *, as_of_date: str, revision: str = REVISION, source_url: str = WORKBOOK_URL):
    check_effective_from(as_of_date, "as_of_date")
    try:
        from openpyxl import load_workbook
    except ImportError:  # pragma: no cover - environment guard
        raise LoaderError("the Canada loader needs openpyxl (pip install openpyxl)") from None

    book = load_workbook(BytesIO(payload) if isinstance(payload, (bytes, bytearray)) else payload,
                         read_only=True, data_only=True)
    sheet = book["Data"] if "Data" in book.sheetnames else book[book.sheetnames[0]]
    rows = sheet.iter_rows(values_only=True)
    header = [str(cell or "").strip() for cell in next(rows)]
    index = {name: position for position, name in enumerate(header)}
    for required in ("TARIFF", "DESC1", "MFN", "GT", "EFF_DATE_RATE"):
        if required not in index:
            raise LoaderError(f"Canada workbook is missing the {required} column")
    rate_columns = [name for name in header if name and name not in NOT_RATES]

    ancestors: dict[int, str] = {}
    lines: list[TariffLine] = []
    missing_dates: list[str] = []
    for row in rows:
        code = digits(row[index["TARIFF"]])
        if not code:
            continue
        description = " ".join(str(row[index[column]] or "").strip()
                                for column in ("DESC1", "DESC2", "DESC3")).strip()
        level = len(code)
        if level < 8:
            if description:
                ancestors[level] = description
                for deeper in [key for key in ancestors if key > level]:
                    del ancestors[deeper]
            continue
        if level != 8:
            continue  # statistical suffix; its duty comes from the eight-digit line
        rates = {name: str(row[index[name]] or "").strip() for name in rate_columns}
        if not any(rates.values()):
            continue
        effective = _iso(row[index["EFF_DATE_RATE"]])
        if not effective:
            missing_dates.append(code)
            continue
        label = " > ".join([ancestors[key] for key in sorted(ancestors) if key < level] + [description])
        for name, text in rates.items():
            if not text:
                continue
            regime, scope = BASE_REGIMES.get(name, ("preferential", name))
            parsed = parse_rate(text, currency="CAD")
            lines.append(TariffLine(
                jurisdiction="CA", national_code=code, label_en=label, label_ar=None,
                direction="import", regime=regime, origin_scope=scope,
                component="duty", method=parsed["method"], rate_bps=parsed.get("rate_bps"),
                amount_minor=parsed.get("amount_minor"), currency=parsed.get("currency"),
                unit=parsed.get("unit"), raw_rate_text=parsed["raw_rate_text"],
                eligibility_note=parsed.get("eligibility_note"),
                origin_evidence_required=0 if name in BASE_REGIMES else 1,
                effective_from=effective,
                legal_citation=f"{revision}, tariff item {row[index['TARIFF']]} ({name})",
            ))
    if missing_dates:
        raise LoaderError("Canada duty lines without a rate effective date: " + ", ".join(missing_dates[:20]))

    release = release_record("CA", title=f"Canada {revision}", as_of_date=as_of_date,
                             schedule_effective_from=min(line.effective_from for line in lines),
                             source_url=source_url)
    release["notes"] = ("Each trade-agreement column is its own regime. Preferential columns require "
                        "origin evidence; the workbook does not record eligibility conditions.")
    # Preferences go to their own file per chapter; see write_store().
    release["store_layout"] = "split-preferential"
    return release, validate_lines(lines, "CA")
