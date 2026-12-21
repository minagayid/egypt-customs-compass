"""Shared contract for jurisdiction tariff loaders.

A loader turns one official schedule into records that satisfy the staging contract in
data/schema.sql. Two rules hold for every loader, and both are enforced here rather than
in the individual loaders:

1. A line without an effective date is an error, never a guess.
2. A rate the loader cannot express exactly is kept as raw text with method 'other' or
   'compound'. Nothing is rounded, dropped or inferred, and an empty rate is an error.

The jurisdiction registry below is the only place that says where a schedule comes from
and what its licence allows. A loader may not invent either.
"""
from __future__ import annotations

import re
import unicodedata

from dataclasses import dataclass
from datetime import date, datetime, timezone
from hashlib import sha256
from json import dumps, loads
from pathlib import Path
from re import compile as re_compile

SCHEMA_VERSION = 1
LOADER_VERSION = "1.0.0"

COMPONENTS = ("duty", "vat", "table_tax", "fixed_charge", "exemption")
METHODS = ("ad_valorem", "per_unit", "compound", "exempt", "manual", "other")
DIRECTIONS = ("import", "export")
REUSE_STATUSES = ("unknown", "internal-approved", "redistributable", "official-document")

# code: the jurisdiction whose schedule this is, as the site labels it.
# redistributable: whether the licence allows us to publish the rates ourselves.
JURISDICTIONS = {
    "EG": {
        "name_en": "Egypt",
        "name_ar": "مصر",
        "authority": "Egyptian Customs Authority",
        "source_url": "https://www.customs.gov.eg/Services/Tarif",
        "access": "Official paginated lookup; no bulk export, no API, no published licence",
        "licence": ("Egyptian Intellectual Property Law No. 82 of 2002, Article 141: official documents, "
                    "whatever their source or target language, such as laws, regulations, resolutions and "
                    "decisions, are not protected. The tariff is a schedule annexed to a law, reproduced "
                    "whole in the authority's own order with no selection of ours and no claim of rights."),
        "licence_url": "https://www.wipo.int/wipolex/en/text/190001",
        "attribution": "مصلحة الجمارك المصرية (Egyptian Customs Authority)",
        "update_cadence": "amended by decree; no feed",
        "redistributable": True,
    },
    "US": {
        "name_en": "United States",
        "name_ar": "الولايات المتحدة",
        "authority": "U.S. International Trade Commission",
        "source_url": "https://hts.usitc.gov/",
        "access": "Bulk JSON export, no key (hts.usitc.gov/reststop/exportList)",
        "licence": "US federal government publication; no copyright claimed in the United States (17 U.S.C. 105). No licence agreement is required to download or reuse it.",
        "licence_url": "https://hts.usitc.gov/about",
        "attribution": "Harmonized Tariff Schedule of the United States, U.S. International Trade Commission",
        "update_cadence": "revisions through the year",
        "redistributable": True,
    },
    "GB": {
        "name_en": "United Kingdom",
        "name_ar": "المملكة المتحدة",
        "authority": "HM Revenue & Customs",
        "source_url": "https://www.trade-tariff.service.gov.uk/",
        "access": "Public JSON API, no key (bounded queries; check before bulk use)",
        "licence": "Open Government Licence v3.0: copy, adapt and publish, including commercially, with attribution.",
        "licence_url": "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/",
        "attribution": "UK Trade Tariff, HM Revenue & Customs, licensed under the Open Government Licence v3.0",
        "update_cadence": "daily",
        "redistributable": True,
    },
    "EU": {
        "name_en": "European Union",
        "name_ar": "الاتحاد الأوروبي",
        "authority": "European Commission, DG Taxation and Customs Union",
        "source_url": "https://ec.europa.eu/taxation_customs/dds2/taric/taric_consultation.jsp",
        "access": "Official daily TARIC extraction (ZIP) and daily updates; full database via CIRCABC",
        "licence": "Commission reuse policy (Decision 2011/833/EU), standard licence CC BY 4.0: reuse with acknowledgement.",
        "licence_url": "https://commission.europa.eu/legal-notice_en",
        "attribution": "TARIC, European Commission, Directorate-General for Taxation and Customs Union",
        "update_cadence": "daily",
        "redistributable": True,
    },
    "AU": {
        "name_en": "Australia",
        "name_ar": "أستراليا",
        "authority": "Australian Border Force, Department of Home Affairs",
        "source_url": "https://www.abf.gov.au/importing-exporting-and-manufacturing/tariff-classification/current-tariff",
        "access": "Online Working Tariff, one HTML page per chapter of Schedule 3, no key",
        "licence": ("Creative Commons Attribution 3.0 Australia, per the Department of Home Affairs copyright "
                    "notice; attribute the Australian Government Department of Home Affairs. Logos, the "
                    "Commonwealth Coat of Arms and third-party material are excluded."),
        "licence_url": "https://www.homeaffairs.gov.au/access-and-accountability/using-our-website/copyright-and-disclaimer",
        "attribution": "Australian Border Force Working Tariff, Australian Government Department of Home Affairs, licensed under CC BY 3.0 AU",
        "update_cadence": "consolidated current version; changed by tariff proposals and indexation, no dated feed",
        "redistributable": True,
    },
    "CA": {
        "name_en": "Canada",
        "name_ar": "كندا",
        "authority": "Canada Border Services Agency",
        "source_url": "https://www.cbsa-asfc.gc.ca/trade-commerce/tariff-tarif/menu-eng.html",
        "access": "Official Customs Tariff workbook download",
        "licence": "Open Government Licence - Canada: copy, modify and publish, including commercially, with attribution.",
        "licence_url": "https://open.canada.ca/en/open-government-licence-canada",
        "attribution": "Customs Tariff 2026, Canada Border Services Agency, licensed under the Open Government Licence - Canada",
        "update_cadence": "annual edition with amendments",
        "redistributable": True,
    },
}

ISO_DATE = re_compile(r"^\d{4}-\d{2}-\d{2}$")


def _is_iso_date(value) -> bool:
    if not ISO_DATE.match(str(value or "")):
        return False
    try:
        date.fromisoformat(str(value))
    except ValueError:
        return False
    return True
PERCENT = re_compile(r"^(\d+(?:\.\d+)?)\s*%$")
PER_UNIT = re_compile(r"^(\d+(?:\.\d+)?)\s*(¢|cents?)\s*/\s*([A-Za-z.]+)$")


class LoaderError(ValueError):
    """Raised when a schedule cannot be loaded without guessing."""


@dataclass(frozen=True)
class TariffLine:
    jurisdiction: str
    national_code: str
    label_en: str
    label_ar: str
    direction: str
    regime: str
    origin_scope: str
    component: str
    method: str
    effective_from: str
    legal_citation: str
    valuation_base: str = "customs-value"
    rate_bps: int | None = None
    amount_minor: int | None = None
    currency: str | None = None
    unit: str | None = None
    raw_rate_text: str | None = None
    eligibility_note: str | None = None
    origin_evidence_required: int = 0

    def key(self) -> tuple:
        return (self.jurisdiction, self.national_code, self.direction, self.regime,
                self.origin_scope, self.component, self.effective_from)

    def as_row(self) -> dict:
        row = {
            "jurisdiction": self.jurisdiction,
            "national_code": self.national_code,
            "label_en": self.label_en,
            "label_ar": self.label_ar,
            "direction": self.direction,
            "regime": self.regime,
            "origin_scope": self.origin_scope,
            "component": self.component,
            "method": self.method,
            "rate_bps": self.rate_bps,
            "amount_minor": self.amount_minor,
            "currency": self.currency,
            "unit": self.unit,
            "valuation_base": self.valuation_base,
            "raw_rate_text": self.raw_rate_text,
            "eligibility_note": self.eligibility_note,
            "origin_evidence_required": self.origin_evidence_required,
            "effective_from": self.effective_from,
            "legal_citation": self.legal_citation,
        }
        return row


def parse_rate(text, currency: str = "USD", unit: str = "kg") -> dict:
    """Turn one published rate string into a method plus its exact value.

    Free -> exempt. A plain percentage -> ad_valorem in basis points. A single
    specific duty -> per_unit. Anything compound, conditional or otherwise not exactly
    expressible -> 'compound' or 'other' with the original text kept.
    """
    if text is None or not str(text).strip():
        raise LoaderError("empty rate text: refusing to invent a rate")
    raw = str(text).strip()
    lowered = raw.lower()

    if lowered == "free":
        return {"method": "exempt", "raw_rate_text": raw}
    if lowered.startswith("free") and "(" in raw and raw.endswith(")"):
        return {"method": "exempt", "raw_rate_text": raw,
                "eligibility_note": raw[raw.index("(") + 1:-1].strip()}

    match = PERCENT.match(raw)
    if match:
        value = float(match.group(1))
        return {"method": "ad_valorem", "rate_bps": int(round(value * 100)), "raw_rate_text": raw}

    match = PER_UNIT.match(raw)
    if match:
        value = float(match.group(1))
        return {"method": "per_unit", "amount_minor": int(round(value * 100)),
                "currency": currency, "unit": match.group(3).strip(".").lower() or unit,
                "raw_rate_text": raw}

    if "%" in raw or "¢" in raw or "cents" in lowered:
        return {"method": "compound", "raw_rate_text": raw}

    return {"method": "other", "raw_rate_text": raw}


def check_effective_from(value: str, what: str = "effective_from") -> str:
    if not _is_iso_date(value):
        raise LoaderError(f"{what} must be an ISO date (YYYY-MM-DD); got {value!r}")
    return str(value)


def validate_lines(lines, jurisdiction: str) -> list:
    """Return the lines as a list, or raise with every problem found."""
    if jurisdiction not in JURISDICTIONS:
        raise LoaderError(f"unknown jurisdiction {jurisdiction!r}; known: {sorted(JURISDICTIONS)}")
    problems = []
    seen = {}
    kept = []
    for index, line in enumerate(lines):
        where = f"line {index} ({getattr(line, 'national_code', '?')})"
        if not isinstance(line, TariffLine):
            problems.append(f"{where}: not a TariffLine")
            continue
        if line.jurisdiction != jurisdiction:
            problems.append(f"{where}: jurisdiction {line.jurisdiction} does not match {jurisdiction}")
        if line.direction not in DIRECTIONS:
            problems.append(f"{where}: direction {line.direction!r}")
        if line.component not in COMPONENTS:
            problems.append(f"{where}: component {line.component!r}")
        if line.method not in METHODS:
            problems.append(f"{where}: method {line.method!r}")
        if not line.national_code.isdigit() or len(line.national_code) not in (6, 8, 10):
            problems.append(f"{where}: national_code must be 6, 8 or 10 digits")
        if not _is_iso_date(line.effective_from):
            problems.append(f"{where}: no effective date")
        if not (line.legal_citation or "").strip():
            problems.append(f"{where}: no legal citation")
        if line.method == "ad_valorem" and line.rate_bps is None:
            problems.append(f"{where}: ad valorem line without a rate")
        if line.method == "per_unit" and (line.amount_minor is None or not line.currency or not line.unit):
            problems.append(f"{where}: per-unit line without amount, currency or unit")
        if line.method in ("compound", "other") and not (line.raw_rate_text or "").strip():
            problems.append(f"{where}: unparsed rate without the original text")
        if line.method not in ("ad_valorem", "per_unit", "compound", "other", "exempt"):
            problems.append(f"{where}: method {line.method} cannot carry a published rate")
        if line.key() in seen:
            problems.append(f"{where}: duplicate of line {seen[line.key()]}")
        else:
            seen[line.key()] = index
        kept.append(line)
    if problems:
        raise LoaderError(f"{len(problems)} invalid line(s):\n  " + "\n  ".join(problems[:40]))
    return kept


def release_record(jurisdiction: str, *, title: str, as_of_date: str, schedule_effective_from: str,
                   source_url: str | None = None, publisher: str | None = None,
                   acquired_utc: str | None = None, reuse_status: str | None = None,
                   checksum_sha256: str | None = None) -> dict:
    if jurisdiction not in JURISDICTIONS:
        raise LoaderError(f"unknown jurisdiction {jurisdiction!r}")
    registry = JURISDICTIONS[jurisdiction]
    check_effective_from(as_of_date, "as_of_date")
    check_effective_from(schedule_effective_from, "schedule_effective_from")
    status = reuse_status or ("redistributable" if registry["redistributable"] else "internal-approved")
    if status not in REUSE_STATUSES:
        raise LoaderError(f"reuse_status must be one of {REUSE_STATUSES}")
    if status in ("redistributable", "official-document") and not registry["redistributable"]:
        raise LoaderError(f"{jurisdiction}: registry says this licence is not redistributable")
    return {
        "id": f"{jurisdiction}-{title_slug(title)}-{as_of_date}",
        "publisher": publisher or registry["authority"],
        "source_url": source_url or registry["source_url"],
        "jurisdiction": jurisdiction,
        "title": title,
        "attribution": registry["attribution"],
        "licence": registry["licence"],
        "licence_url": registry["licence_url"],
        "as_of_date": as_of_date,
        "schedule_effective_from": schedule_effective_from,
        "acquired_utc": acquired_utc or datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "checksum_sha256": checksum_sha256,
        "reuse_status": status,
        "source_type": "legal",
        "access": registry["access"],
        "update_cadence": registry["update_cadence"],
        "name_en": registry["name_en"],
        "name_ar": registry["name_ar"],
    }


def title_slug(title: str) -> str:
    kept = [c.lower() if c.isalnum() else "-" for c in title]
    slug = "".join(kept)
    while "--" in slug:
        slug = slug.replace("--", "-")
    return slug.strip("-")[:60] or "release"


def slug(name: str) -> str:
    """A file-name-safe form of an agreement's name, unique enough to sort beside its siblings.

    "European Union" becomes european-union; a name that reduces to nothing becomes "other". The
    index records the publisher's own wording beside the slug, so nothing is lost by shortening
    the file name."""
    text = unicodedata.normalize("NFKD", str(name or ""))
    text = text.encode("ascii", "ignore").decode("ascii").lower()
    text = re.sub(r"[^a-z0-9]+", "-", text).strip("-")
    return text[:60] or "other"


def write_store(out_dir, release: dict, lines, keep_lines: bool = False) -> dict:
    """Write one jurisdiction's store: an index, one file per HS chapter, and a manifest.

    The site fetches a single chapter file for a lookup, so the browser never downloads a
    whole national schedule. Every chapter file is checksummed in the index.
    """
    out_dir = Path(out_dir)
    chapters_dir = out_dir / "chapters"
    chapters_dir.mkdir(parents=True, exist_ok=True)
    # One glob: ch-*.json already matches the preferential files, and two globs listed the same
    # file twice, so the second unlink raised on a file the first had removed.
    for stale in list(chapters_dir.glob("ch-*.json")):
        stale.unlink()

    rows = sorted((line.as_row() for line in lines),
                  key=lambda r: (r["national_code"], r["regime"], r["component"], r["origin_scope"]))
    by_chapter: dict[str, list] = {}
    for row in rows:
        by_chapter.setdefault(row["national_code"][:2], []).append(row)

    # A schedule with a preference for every agreement lists one row per agreement per line:
    # the United Kingdom is 21,875 duty rows and 878,790 preferential ones. Kept in one file
    # per chapter, that is half a gigabyte the page would download to answer a question nobody
    # asked yet. Split, the chapter file holds what applies without an origin, and the
    # preferences arrive in their own file only once a reader names one. Nothing is dropped:
    # both files are checksummed in the index and both are read back by read_store().
    split = release.get("store_layout") == "split-preferential"
    chapters = {}
    for chapter, chapter_rows in sorted(by_chapter.items()):
        if split:
            base_rows = [r for r in chapter_rows if r["regime"] != "preferential"]
            pref_rows = [r for r in chapter_rows if r["regime"] == "preferential"]
        else:
            base_rows, pref_rows = chapter_rows, []
        body = dumps(base_rows, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
        (chapters_dir / f"ch-{chapter}.json").write_text(body, encoding="utf-8")
        entry = {"lines": len(base_rows), "sha256": sha256(body.encode("utf-8")).hexdigest()}
        if split:
            # One file per (chapter, agreement), not one per chapter. A single chapter's
            # preferences run to tens of megabytes (chapter 29 alone is 51 MiB), which a static
            # host refuses outright, and a reader asking about one origin needs one agreement,
            # not every agreement ever signed. The unit is the question, and it is small by
            # construction.
            by_scope: dict[str, list] = {}
            for row in pref_rows:
                by_scope.setdefault(slug(row.get("origin_scope") or row.get("regime") or "other"), []).append(row)
            files = {}
            for scope_slug, rows_for_scope in sorted(by_scope.items()):
                pref_body = dumps(rows_for_scope, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
                name = f"ch-{chapter}.pref-{scope_slug}.json"
                (chapters_dir / name).write_text(pref_body, encoding="utf-8")
                files[scope_slug] = {
                    "file": name,
                    "lines": len(rows_for_scope),
                    "sha256": sha256(pref_body.encode("utf-8")).hexdigest(),
                    "origin_scope": rows_for_scope[0].get("origin_scope"),
                }
            if files:
                entry["preferential"] = {"files": files, "lines": sum(f["lines"] for f in files.values())}
        chapters[chapter] = entry

    by_method, by_regime = {}, {}
    for row in rows:
        by_method[row["method"]] = by_method.get(row["method"], 0) + 1
        by_regime[row["regime"]] = by_regime.get(row["regime"], 0) + 1
    manifest = dumps(chapters, sort_keys=True, separators=(",", ":"))
    release = dict(release, checksum_sha256=sha256(manifest.encode("utf-8")).hexdigest())

    index = {
        "schema_version": SCHEMA_VERSION,
        "loader_version": LOADER_VERSION,
        "generated_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "release": release,
        "counts": {"lines": len(rows), "by_method": by_method, "by_regime": by_regime,
                   "chapters": len(chapters)},
        "chapters": chapters,
    }
    if keep_lines:
        body = dumps(rows, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
        (out_dir / "lines.json").write_text(body, encoding="utf-8")
        index["lines_file"] = {"lines": len(rows), "sha256": sha256(body.encode("utf-8")).hexdigest()}
    (out_dir / "index.json").write_text(dumps(index, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return index


def read_store(path) -> dict:
    """Load and verify a store: every chapter file must match the checksum in its index."""
    path = Path(path)
    index = loads((path / "index.json").read_text(encoding="utf-8"))
    manifest = dumps(index.get("chapters", {}), sort_keys=True, separators=(",", ":"))
    digest = sha256(manifest.encode("utf-8")).hexdigest()
    if index["release"].get("checksum_sha256") != digest:
        raise LoaderError(f"{path}: chapter manifest does not match the checksum in index.json")
    total = 0
    for chapter, entry in index.get("chapters", {}).items():
        file = path / "chapters" / f"ch-{chapter}.json"
        if not file.exists():
            raise LoaderError(f"{path}: missing chapter file {file.name}")
        body = file.read_text(encoding="utf-8")
        if sha256(body.encode("utf-8")).hexdigest() != entry["sha256"]:
            raise LoaderError(f"{path}: {file.name} does not match its checksum")
        rows = loads(body)
        if len(rows) != entry["lines"]:
            raise LoaderError(f"{path}: {file.name} holds {len(rows)} rows, index says {entry['lines']}")
        total += len(rows)
        pref = entry.get("preferential") or {}
        for scope_slug, spec in (pref.get("files") or {}).items():
            pref_file = path / "chapters" / spec["file"]
            if not pref_file.exists():
                raise LoaderError(f"{path}: missing preferential file {pref_file.name}")
            pref_body = pref_file.read_text(encoding="utf-8")
            if sha256(pref_body.encode("utf-8")).hexdigest() != spec["sha256"]:
                raise LoaderError(f"{path}: {pref_file.name} does not match its checksum")
            pref_rows = loads(pref_body)
            if len(pref_rows) != spec["lines"]:
                raise LoaderError(f"{path}: {pref_file.name} holds {len(pref_rows)} rows, "
                                  f"index says {spec['lines']}")
            total += len(pref_rows)
    if index["counts"]["lines"] != total:
        raise LoaderError(f"{path}: index counts {index['counts']['lines']} lines, chapters hold {total}")
    return index
