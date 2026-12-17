"""Load the UK Trade Tariff from HMRC's public API.

Source: the public Online Trade Tariff API, no key for bounded queries. HMRC opened a
developer portal in 2026 for managed API access, so the loader treats the public endpoints
as something that can change and refuses to publish a line it could not read.

Licence: Open Government Licence v3.0, reuse including commercial use with attribution.

Cost: one request per chapter, one per heading and one per commodity, because the commodity
endpoint returns its measures with their duty expressions and measure types in the same
response. That is still a crawl, so ``chapters`` scopes it, ``max_requests`` budgets it and
the crawl paces itself; a refusal stops it rather than pushing harder.
"""
from __future__ import annotations

from json import loads
from time import sleep
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from .base import LoaderError, TariffLine, check_effective_from, parse_rate, release_record, validate_lines

BASE = "https://www.trade-tariff.service.gov.uk/api/v2"
USER_AGENT = "customs-compass-loader/1.0 (+https://atlasworkbench.pages.dev/)"
COMMODITY_INCLUDE = "import_measures,import_measures.duty_expression,import_measures.measure_type,import_measures.geographical_area"


def fetch_json(url: str, timeout: int = 60) -> dict:
    request = Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    with urlopen(request, timeout=timeout) as response:  # noqa: S310 - fixed official host
        return loads(response.read().decode("utf-8"))


def regime_for(description: str):
    """Map the API's own measure type description to our regime vocabulary, or None."""
    text = (description or "").lower()
    if "third country duty" in text:
        return ("mfn", "most-favoured-nation", "duty", 0)
    if "tariff preference" in text:
        return ("preferential", "tariff-preference", "duty", 1)
    if text.strip() == "vat" or "value added tax" in text:
        return ("vat", "standard-rate", "vat", 0)
    if "excise" in text:
        return ("excise", "excise-duty", "duty", 0)
    return None


def _iso(value) -> str | None:
    text = str(value or "")
    return text[:10] if len(text) >= 10 and text[4] == "-" else None


def _included(payload, kind):
    return [item for item in (payload.get("included") or []) if item.get("type") == kind]


def _by_id(payload, kind):
    return {str(item.get("id")): item for item in _included(payload, kind)}


def load_headings(heading_codes, *, as_of_date: str, fetcher=fetch_json, max_requests: int = 400,
                  delay: float = 0.6, retries: int = 2, source_url: str = BASE,
                  start_after=None, bank_partial: bool = False):
    """Load a list of four-digit headings.

    The resumable unit is the commodity, not the heading: a heading such as 0207 lists 211
    commodities, 134 of them declarable, and one request each at a paced delay is more than a
    short slice can finish. Pass start_after={heading: last_commodity_code} to continue where
    the last slice stopped, and bank_partial=True to return what was fetched instead of raising
    when the request budget runs out."""
    return load(chapters=[], headings=heading_codes, as_of_date=as_of_date, fetcher=fetcher,
                max_requests=max_requests, delay=delay, retries=retries, source_url=source_url,
                start_after=start_after, bank_partial=bank_partial)


def chapter_headings(chapter_code: str, *, fetcher=fetch_json) -> list:
    payload = fetcher(f"{BASE}/chapters/{str(chapter_code).zfill(2)}?include=headings")
    return [str((item.get("attributes") or {}).get("goods_nomenclature_item_id", ""))[:4]
            for item in _included(payload, "heading") if (item.get("attributes") or {}).get("goods_nomenclature_item_id")]


def load(chapters, *, headings=None, as_of_date: str, fetcher=fetch_json, max_requests: int = 4000,
         delay: float = 0.6, retries: int = 2, source_url: str = BASE,
         start_after=None, bank_partial: bool = False):
    """Crawl a bounded set of chapters.

    The public API throttles: a burst earns HTTP 429. The crawl paces itself, backs off, and
    gives up on a refusal rather than retrying until it looks like an attack.
    """
    check_effective_from(as_of_date, "as_of_date")
    requests = {"count": 0}

    def get(path: str) -> dict:
        if requests["count"] >= max_requests:
            raise LoaderError(
                f"stopped after {requests['count']} requests (max_requests). Narrow --chapters, "
                "or raise the budget deliberately.")
        requests["count"] += 1
        for attempt in range(retries + 1):
            try:
                result = fetcher(f"{BASE}{path}")
                if delay:
                    sleep(delay)
                return result
            except HTTPError as error:
                if error.code not in (429, 503) or attempt == retries:
                    raise LoaderError(f"UK API refused {path}: HTTP {error.code}") from None
                sleep(10 * (attempt + 1))
        raise LoaderError(f"UK API kept refusing {path}")

    lines: list[TariffLine] = []
    skipped = {"unnamed_measure_type": 0, "no_duty_text": 0, "no_effective_date": 0, "no_code": 0}
    codes = list(headings or [])
    for chapter in chapters:
        chapter_code = str(chapter).zfill(2)
        chapter_payload = get(f"/chapters/{chapter_code}?include=headings")
        codes.extend(str((item.get("attributes") or {}).get("goods_nomenclature_item_id", ""))[:4]
                     for item in _included(chapter_payload, "heading"))
    progress: dict[str, dict] = {}
    for heading_code in [code for code in codes if code]:
            heading = get(f"/headings/{heading_code}?include=commodities")
            listed = _included(heading, "commodity")
            declarable = set()
            for item in listed:
                item_code = "".join(c for c in str((item.get("attributes") or {})
                                                  .get("goods_nomenclature_item_id", "")) if c.isdigit())
                if item_code and (item.get("attributes") or {}).get("declarable"):
                    declarable.add(item_code)
            entry = (start_after or {}).get(heading_code)
            if isinstance(entry, dict):
                resume_at = str(entry.get("last_commodity") or "")
                done_before = int(entry.get("declarable_done") or 0)
            else:
                resume_at, done_before = str(entry or ""), 0
            head = {"declarable_total": len(declarable), "declarable_codes": sorted(declarable),
                    "fetched_codes": [], "declarable_done": done_before,
                    "last_commodity": resume_at, "complete": False, "reached_end": False,
                    "commodities_listed": len(listed)}
            progress[heading_code] = head
            started = not resume_at
            for commodity in listed:
                if not started:
                    listed_code = "".join(
                        c for c in str((commodity.get("attributes") or {}).get("goods_nomenclature_item_id", ""))
                        if c.isdigit())
                    if listed_code and listed_code == resume_at:
                        started = True
                    continue
                if requests["count"] >= max_requests:
                    if bank_partial:
                        # Hand back what was fetched. The caller banks the rows and resumes at
                        # last_commodity, so a short slice costs nothing but time.
                        head["complete"] = False
                        return _finish(headings=codes, chapters=chapters, lines=lines, skipped=skipped,
                                       requests=requests, as_of_date=as_of_date, source_url=source_url,
                                       progress=progress, allow_empty=True)
                    raise LoaderError(
                        f"stopped after {requests['count']} requests (max_requests). Narrow --chapters, "
                        "or raise the budget deliberately.")
                commodity_code = "".join(
                    c for c in str((commodity.get("attributes") or {}).get("goods_nomenclature_item_id", ""))
                    if c.isdigit())
                if not commodity_code:
                    skipped["no_code"] += 1
                    continue
                try:
                    detail = get(f"/commodities/{commodity_code}?include={COMMODITY_INCLUDE}")
                except LoaderError as error:
                    # Some codes a heading lists are not served as commodities of their own.
                    # That is a missing endpoint, not a refusal: skip it and say how many.
                    if "HTTP 404" in str(error):
                        skipped["commodity_not_served"] = skipped.get("commodity_not_served", 0) + 1
                        continue
                    raise
                attributes = detail.get("data", {}).get("attributes") or {}
                code = "".join(c for c in str(attributes.get("goods_nomenclature_item_id", "")) if c.isdigit())
                head["last_commodity"] = code or head["last_commodity"]
                if code:
                    head["fetched_codes"].append(code)
                if code in declarable:
                    head["declarable_done"] += 1
                label = attributes.get("formatted_description") or ""
                if not code:
                    skipped["no_code"] += 1
                    continue
                duty_by_id = _by_id(detail, "duty_expression")
                type_by_id = _by_id(detail, "measure_type")
                area_by_id = _by_id(detail, "geographical_area")
                for measure in _included(detail, "measure"):
                    measure_attributes = measure.get("attributes") or {}
                    if not measure_attributes.get("import", True) or measure_attributes.get("export"):
                        continue
                    relationships = measure.get("relationships") or {}
                    type_ref = (relationships.get("measure_type", {}).get("data") or {}).get("id")
                    duty_ref = (relationships.get("duty_expression", {}).get("data") or {}).get("id")
                    area_ref = (relationships.get("geographical_area", {}).get("data") or {}).get("id")
                    description = ((type_by_id.get(str(type_ref), {}).get("attributes") or {})
                                   .get("description", ""))
                    mapping = regime_for(description)
                    if not mapping:
                        skipped["unnamed_measure_type"] += 1
                        continue
                    regime, scope, component, evidence = mapping
                    duty = ((duty_by_id.get(str(duty_ref), {}).get("attributes") or {}).get("base") or "")
                    if not duty.strip():
                        skipped["no_duty_text"] += 1
                        continue
                    effective = _iso(measure_attributes.get("effective_start_date"))
                    if not effective:
                        skipped["no_effective_date"] += 1
                        continue
                    area = ((area_by_id.get(str(area_ref), {}).get("attributes") or {})
                            .get("description", "") or "")
                    parsed = parse_rate(duty, currency="GBP")
                    lines.append(TariffLine(
                        jurisdiction="GB", national_code=code, label_en=label, label_ar=None,
                        direction="import", regime=regime,
                        origin_scope=(area or scope) if regime == "preferential" else scope,
                        component=component, method=parsed["method"],
                        rate_bps=parsed.get("rate_bps"), amount_minor=parsed.get("amount_minor"),
                        currency=parsed.get("currency"), unit=parsed.get("unit"),
                        raw_rate_text=parsed["raw_rate_text"],
                        eligibility_note=parsed.get("eligibility_note"),
                        origin_evidence_required=evidence, effective_from=effective,
                        legal_citation=f"UK Trade Tariff, commodity {code}, measure {measure.get('id')} "
                                        f"({description or type_ref})",
                    ))
            # Reaching the end of the listed commodities means the heading is done, even when
            # this call fetched nothing because an earlier slice had already banked them all.
            head["reached_end"] = True

    for head in progress.values():
        head["complete"] = bool(head["reached_end"])

    return _finish(headings=codes, chapters=chapters, lines=lines, skipped=skipped,
                   requests=requests, as_of_date=as_of_date, source_url=source_url, progress=progress,
                   allow_empty=bank_partial)


def _finish(*, headings, chapters, lines, skipped, requests, as_of_date, source_url, progress,
            allow_empty=False):
    codes = list(headings or [])
    # The same code can be listed more than once under one heading (line suffixes), so the
    # same measure arrives twice. Keep the first and count the rest rather than merging them.
    unique, seen = [], set()
    for line in lines:
        if line.key() in seen:
            skipped["second_measure_same_key"] = skipped.get("second_measure_same_key", 0) + 1
            continue
        seen.add(line.key())
        unique.append(line)
    lines = unique

    if not lines and not allow_empty:
        raise LoaderError(f"UK crawl produced no publishable lines; skipped {skipped}")
    scope_label = ",".join(str(c).zfill(2) for c in chapters) or "headings " + ",".join(sorted(set(codes))[:5])
    release = release_record("GB", title=f"UK Trade Tariff {scope_label}",
                             as_of_date=as_of_date,
                             schedule_effective_from=(min(line.effective_from for line in lines)
                                                      if lines else as_of_date),
                             source_url=source_url)
    release["coverage"] = f"chapters:{scope_label}"
    release["skipped"] = skipped
    release["requests"] = requests["count"]
    release["notes"] = ("Scoped crawl: only the chapters named in coverage are loaded. Duties come from "
                        "the measure duty expression; measure types the API does not name are counted, "
                        "not published.")
    release["progress"] = progress
    release["complete_scope"] = all(head["complete"] for head in progress.values()) if progress else False
    if not release["complete_scope"]:
        release["notes"] += " This slice is partial: resume at the last commodity of each incomplete heading."
    return release, validate_lines(lines, "GB")
