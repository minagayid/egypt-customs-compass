"""European Union: the Combined Nomenclature's conventional duty rates.

The rates come from Annex I to Council Regulation (EEC) No 2658/87 as replaced
each year by a Commission implementing regulation, published in the Official
Journal. For 2026 that is Commission Implementing Regulation (EU) 2025/1926 of
22 September 2025, OJ L, 2025/1926, 31.10.2025, in force from 1 January 2026.
The act is fetched from the Publications Office's Cellar service as XHTML, which
carries the annex as tables:

    https://publications.europa.eu/resource/celex/32025R1926

Each row of those tables is a CN code, its description and its conventional rate
of duty, with a supplementary unit where one applies.

What this loader does not do, and says so in the release notes:

  - It loads the conventional (most-favoured-nation) duty only. Anti-dumping and
    countervailing duties, tariff quotas, suspensions and preferential rates
    under each agreement are TARIC measures, not Annex I, and are not here.
  - VAT is not here at all: it is national, set by each member state, and no
    union dataset carries it.
  - The annex is replaced every January. The year of the annex is in the release
    and in every line's citation, because a rate without its legal vintage is a
    rate nobody can check.

Licence: Commission reuse policy, Decision 2011/833/EU, standard licence CC BY
4.0, with acknowledgement. Recorded in the jurisdiction registry.
"""
from __future__ import annotations

import re
from html import unescape

from .base import LoaderError, TariffLine, check_effective_from, release_record, validate_lines

CELLAR = "https://publications.europa.eu/resource/celex/32025R1926"

# The regulation whose annex this is. Changing the year means changing these
# four values together, and the citation on every line follows from them.
ANNEX = {
    "year": 2026,
    "celex": "32025R1926",
    "regulation": "Commission Implementing Regulation (EU) 2025/1926 of 22 September 2025",
    "oj": "OJ L, 2025/1926, 31.10.2025",
    "effective_from": "2026-01-01",
}

ROW = re.compile(r"(?is)<tr[^>]*>(.*?)</tr>")
CELL = re.compile(r"(?is)<t[dh][^>]*>(.*?)</t[dh]>")
TAG = re.compile(r"(?s)<[^>]+>")
CODE = re.compile(r"^(\d{4})(?:\s?(\d{2}))?(?:\s?(\d{2}))?(?:\s?(\d{2}))?$")
# The annex's rate column carries the number only: the "%" is in the column
# heading, and a specific duty brings its own currency and unit with it. So a
# bare number is a percentage, and anything with a currency in it is not.
PERCENT = re.compile(r"^(\d+(?:[.,]\d+)?)\s*%?$")
DASHES = re.compile(r"^[-\u2013\u2014\s]+")


def fetch_html(url: str = CELLAR, timeout: int = 180) -> str:
    from urllib.request import Request, urlopen
    request = Request(url, headers={
        "Accept": "application/xhtml+xml",
        "Accept-Language": "eng",
        "User-Agent": "atlas-workbench customs loader",
    })
    with urlopen(request, timeout=timeout) as response:  # noqa: S310 - a fixed https host
        return response.read().decode("utf-8", "replace")


def text_of(cell: str) -> str:
    return re.sub(r"\s+", " ", unescape(TAG.sub(" ", cell))).strip()


def clean_description(text: str) -> str:
    cleaned = re.sub(r"\s+", " ", str(text or "")).strip()
    cleaned = DASHES.sub("", cleaned)
    return cleaned.strip()


def code_of(text: str) -> str | None:
    """A CN code as digits, or None when the cell is not a code.

    The annex prints them as "8518 30 00", "8518 30" or "8518"; the store keys on
    the digits so a lookup by 8-digit code works whichever way it is written.
    """
    match = CODE.match(str(text or "").strip())
    if not match:
        return None
    digits = "".join(part for part in match.groups() if part)
    return digits if len(digits) >= 4 else None


def parse_rate(text: str) -> dict:
    raw = str(text or "").strip()
    if not raw:
        raise LoaderError("empty rate")
    lowered = raw.lower().replace("\u00a0", " ")
    if lowered.startswith("free"):
        note = raw[4:].strip(" ()") or None
        return {"method": "exempt", "raw_rate_text": raw, "eligibility_note": note}
    if "\u20ac" in raw or "eur" in lowered:
        return {"method": "compound", "raw_rate_text": raw}
    match = PERCENT.match(lowered)
    if match:
        value = float(match.group(1).replace(",", "."))
        return {"method": "ad_valorem", "rate_bps": int(round(value * 100)), "raw_rate_text": raw}
    # "12,5 % + 15,4 €/100 kg", "€ 0,4 /kg", "see Annex 1" and anything else
    # conditional stays exactly as printed.
    return {"method": "compound", "raw_rate_text": raw}


def citation(code: str) -> str:
    shown = f"{code[0:4]} {code[4:6]}" + (f" {code[6:8]}" if len(code) >= 8 else "")
    return (f"Combined Nomenclature {ANNEX['year']}, Annex I to Regulation (EEC) No 2658/87 as replaced by "
            f"{ANNEX['regulation']}, {ANNEX['oj']}, code {shown}")


def parse_annex(html_text: str, *, as_of_date: str) -> tuple[list[TariffLine], dict]:
    lines: list[TariffLine] = []
    skipped = {"not_a_code": 0, "no_rate": 0, "unparsed_rate": 0, "duplicate": 0, "short_code": 0}
    seen: set[str] = set()
    for table in re.findall(r"(?is)<table.*?</table>", html_text):
        for row in ROW.findall(table):
            cells = [text_of(c) for c in CELL.findall(row)]
            if len(cells) < 3:
                continue
            code = code_of(cells[0])
            if not code:
                skipped["not_a_code"] += 1
                continue
            description = clean_description(cells[1])
            rate_text = cells[2]
            unit = cells[3] if len(cells) > 3 else ""
            if not rate_text.strip():
                skipped["no_rate"] += 1
                continue
            if len(code) not in (8, 10) and len(code) < 8:
                # Only a subheading that carries its own rate is a line; a heading
                # with no rate of its own is the parent of lines that do.
                skipped["short_code"] += 1
                continue
            try:
                parsed = parse_rate(rate_text)
            except LoaderError:
                skipped["unparsed_rate"] += 1
                continue
            if code in seen:
                skipped["duplicate"] += 1
                continue
            seen.add(code)
            lines.append(TariffLine(
                jurisdiction="EU",
                national_code=code,
                label_en=description,
                label_ar="",
                direction="import",
                regime="mfn",
                origin_scope="erga-omnes",
                component="duty",
                method=parsed["method"],
                effective_from=check_effective_from(ANNEX["effective_from"]),
                legal_citation=citation(code),
                valuation_base="customs-value",
                rate_bps=parsed.get("rate_bps"),
                raw_rate_text=parsed.get("raw_rate_text"),
                unit=(unit if unit and unit not in ("\u2014", "-") else None),
                eligibility_note=parsed.get("eligibility_note"),
            ))
    return lines, skipped


def load(*, as_of_date: str, payload: bytes | str | None = None, fetcher=fetch_html) -> tuple[dict, list[TariffLine]]:
    html_text = payload.decode("utf-8", "replace") if isinstance(payload, bytes) else (payload or fetcher())
    lines, skipped = parse_annex(html_text, as_of_date=as_of_date)
    release = release_record(
        "EU",
        title=f"Combined Nomenclature {ANNEX['year']}, conventional duty",
        as_of_date=as_of_date,
        schedule_effective_from=ANNEX["effective_from"],
        source_url=CELLAR,
        publisher="European Commission, DG Taxation and Customs Union",
    )
    release["coverage"] = "full-schedule"
    release["complete_scope"] = True
    release["skipped"] = skipped
    release["annex"] = {"year": ANNEX["year"], "celex": ANNEX["celex"], "regulation": ANNEX["regulation"], "oj": ANNEX["oj"]}
    release["label_en"] = ("The conventional (most-favoured-nation) duty rate from Annex I of the Combined "
                           f"Nomenclature {ANNEX['year']}, in force from 1 January {ANNEX['year']}. Anti-dumping "
                           "duties, quotas, suspensions and agreement rates are TARIC measures and are not in "
                           "this store; VAT is national and is not in any union dataset.")
    release["label_ar"] = (f"الرسم التقليدي (الدولة الأولى بالرعاية) من الملحق الأول للتعريفة المشتركة {ANNEX['year']}، "
                           "الساري من ١ يناير. رسوم مكافحة الإغراق والحصص والتعليق وأسعار الاتفاقيات تدابير في تاريك "
                           "ومش في المخزن ده؛ وضريبة القيمة المضافة وطنية ومش في أي مجموعة بيانات أوروبية.")
    release["notes"] = ("Parsed from the XHTML of the Official Journal act on the Publications Office Cellar "
                        "service. Only rows carrying their own rate are kept: a heading that has no rate of its "
                        "own is the parent of the lines that do. The year of the annex is in every line's "
                        "citation, because the annex is replaced each January.")
    return release, validate_lines(lines, "EU")
