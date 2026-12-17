"""Crawl the Egyptian Customs Authority's public tariff lookup, resumably.

    python3 scripts/crawl-egypt-tariff.py --status
    python3 scripts/crawl-egypt-tariff.py --max-seconds 90 --max-requests 90 --delay 1.0

The authority publishes the tariff as a paginated table, ten lines a page, one page per
request, and each line's detail as a small JSON document behind a POST. Both are public and
need no account. The unit of work is a chapter: its pages are read first, then one detail
request per line, and every finished chapter is written to data/tariffs/eg/parts/chapter-XX.jsonl
and recorded in state.json, so a slice keeps whatever it earned.

One request a second, no concurrency, and a refusal is recorded and left alone; it is never
retried harder. Nothing here decides whether the store may ship: that is a licence question,
recorded in data/tariffs/eg/provenance.json and answered by a person.
"""
import argparse
import http.client
import json
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
STORE = ROOT / "data" / "tariffs" / "eg"
PARTS = STORE / "parts"
STATE = STORE / "state.json"
BASE = "https://www.customs.gov.eg"
LIST = BASE + "/Services/Tarif?page={page}&type=1&chapterId={chapter}"
DETAIL = BASE + "/Services/TrfDetails?trfNumber={code}&trfType=1"
SEARCH = BASE + "/Services/Tarif?type=1&chapterId={chapter}&textSearch={prefix}"
UA = "egypt-customs-compass tariff research (one request a second; contact via the repository)"
ALL_CHAPTERS = [f"{number:02d}" for number in range(1, 99)]


def load_state() -> dict:
    if STATE.exists():
        state = json.loads(STATE.read_text(encoding="utf-8"))
    else:
        state = {"chapters": {}, "refused": {}, "requests": 0, "updated_utc": None}
    state.setdefault("refused", {})
    return state


def save_state(state: dict) -> None:
    STORE.mkdir(parents=True, exist_ok=True)
    state["updated_utc"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    STATE.write_text(json.dumps(state, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


class Fetcher:
    """One request at a time over one kept-alive connection.

    A fresh TLS handshake per request costs more than the delay does, and the authority's
    server is being read politely, not hammered: the delay is the rate limit, the connection
    is only how the bytes get there.
    """

    def __init__(self, delay: float, deadline: float, max_requests: int):
        self.delay = delay
        self.deadline = deadline
        self.max_requests = max_requests
        self.requests = 0
        self.last = 0.0
        self._connection = None

    def budget_left(self) -> bool:
        return self.requests < self.max_requests and time.monotonic() < self.deadline

    def _wait(self):
        gap = self.delay - (time.monotonic() - self.last)
        if gap > 0:
            time.sleep(gap)
        self.last = time.monotonic()

    def _connect(self):
        if self._connection is None:
            self._connection = http.client.HTTPSConnection("www.customs.gov.eg", timeout=25)
        return self._connection

    def _drop(self):
        if self._connection is not None:
            try:
                self._connection.close()
            except Exception:
                pass
        self._connection = None

    def _once(self, method: str, url: str, headers: dict) -> bytes:
        connection = self._connect()
        connection.request(method, url, body=b"" if method == "POST" else None, headers=headers)
        response = connection.getresponse()
        body = response.read()
        if response.status >= 400:
            self._drop()
            raise urllib.error.HTTPError(url, response.status, response.reason, response.headers, None)
        return body

    def _send(self, method: str, url: str, headers: dict) -> bytes:
        self._wait()
        self.requests += 1
        try:
            return self._once(method, url, headers)
        except (http.client.HTTPException, OSError, urllib.error.URLError):
            self._drop()
            self._wait()
            return self._once(method, url, headers)

    def _target(self, url: str) -> str:
        parts = urllib.parse.urlsplit(url)
        return parts.path + ("?" + parts.query if parts.query else "")

    def get(self, url: str) -> str:
        body = self._send("GET", self._target(url),
                          {"User-Agent": UA, "Accept": "text/html", "Connection": "keep-alive"})
        return body.decode("utf-8", "replace")

    def post(self, url: str) -> dict:
        body = self._send("POST", self._target(url),
                          {"User-Agent": UA, "Content-Length": "0",
                           "X-Requested-With": "XMLHttpRequest", "Accept": "application/json",
                           "Referer": BASE + "/Services/Tarif", "Connection": "keep-alive"})
        return json.loads(body.decode("utf-8", "replace"))


def page_codes(html: str) -> list[dict]:
    """Codes and descriptions from one list page, in table order."""
    import re
    rows = []
    for row in re.findall(r"<tr.*?</tr>", html, flags=re.S):
        code = re.search(r"ShowTariffDetails\(&#39;([0-9/]+)&#39;\)", row)
        if not code:
            continue
        cells = [re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", cell)).strip()
                 for cell in re.findall(r"<td.*?</td>", row, flags=re.S)]
        rows.append({"national_code": code.group(1), "description_ar": cells[1] if len(cells) > 1 else ""})
    return rows


def last_page(html: str) -> int:
    import re
    pages = [int(number) for link in re.findall(r'href="(/Services/Tarif[^"]*)"', html)
             for number in re.findall(r"page=(\d+)", link)]
    return max(pages) if pages else 1


def search_chapter(chapter: str, fetcher: Fetcher, state: dict) -> bool:
    """List a chapter through the lookup's search box when its own listing is broken.

    Chapter 95 answers HTTP 500 on every plain page of its listing, while a search for a
    heading inside it answers normally. The unit of work is a four-digit heading: each is
    searched once, its rows kept, and the heading recorded so a later slice resumes.
    """
    entry = state["chapters"][chapter]
    entry.setdefault("search_done", [])
    done = set(entry["search_done"])
    codes = {row["national_code"]: row for row in entry["codes"]}
    for number in range(1, 100):
        prefix = f"{chapter}{number:02d}"
        if prefix in done:
            continue
        if not fetcher.budget_left():
            return False
        page = 1
        while True:
            if not fetcher.budget_left():
                save_state(state)
                return False
            try:
                html = fetcher.get(SEARCH.format(chapter=chapter, prefix=prefix) + f"&page={page}")
            except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError, OSError) as error:
                state["refused"][f"{chapter}:search:{prefix}:{page}"] = str(error)[:120]
                save_state(state)
                break
            rows = page_codes(html)
            for row in rows:
                codes[row["national_code"]] = row
            if len(rows) < 10:
                break
            page += 1
        done.add(prefix)
        entry["search_done"] = sorted(done)
        entry["codes"] = list(codes.values())
        save_state(state)
    entry["pages_done"] = True
    save_state(state)
    return True


def crawl_chapter(chapter: str, fetcher: Fetcher, state: dict) -> bool:
    """Read one chapter's pages and then its details. Returns True when it is finished."""
    entry = state["chapters"].setdefault(
        chapter, {"pages": 0, "last_page": None, "pages_done": False, "codes": [], "done": False})
    if entry["done"]:
        return True
    entry.setdefault("pages_done", False)
    codes = {row["national_code"]: row for row in entry["codes"]}
    page = entry["pages"] + 1
    while not entry["pages_done"] and fetcher.budget_left():
        try:
            html = fetcher.get(LIST.format(page=page, chapter=chapter))
        except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError, OSError) as error:
            state["refused"][f"{chapter}:page:{page}"] = str(error)[:120]
            save_state(state)
            if not search_chapter(chapter, fetcher, state):
                return False
            break
        entry["last_page"] = last_page(html)
        rows = page_codes(html)
        for row in rows:
            codes[row["national_code"]] = row
        entry["pages"] = page
        entry["codes"] = list(codes.values())
        if not rows or page >= (entry["last_page"] or page):
            entry["pages_done"] = True
        page += 1
        save_state(state)
    if not entry["pages_done"]:
        return False
    if not entry["codes"]:
        entry["done"] = True
        save_state(state)
        return True
    cache_path = PARTS / f"chapter-{chapter}.details.json"
    details = {}
    if cache_path.exists():
        details = json.loads(cache_path.read_text(encoding="utf-8"))
    PARTS.mkdir(parents=True, exist_ok=True)
    wrote = 0
    for row in entry["codes"]:
        code = row["national_code"]
        if code in details or f"{chapter}:{code}" in state["refused"]:
            continue
        if not fetcher.budget_left():
            return False
        try:
            document = fetcher.post(DETAIL.format(code=urllib.parse.quote(code, safe="/")))
        except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError, OSError, ValueError) as error:
            state["refused"][f"{chapter}:{code}"] = str(error)[:120]
            save_state(state)
            continue
        details[code] = {
            "national_code": code,
            "description_ar": document.get("Desc") or row["description_ar"],
            "short_description_ar": document.get("ShortDesc"),
            "taxes_ar": document.get("Taxes") or [],
            "instruction_codes": document.get("InstructionCodes") or [],
            "instructions_ar": document.get("Instructions") or [],
        }
        wrote += 1
        if wrote % 5 == 0:
            cache_path.write_text(json.dumps(details, ensure_ascii=False), encoding="utf-8")
    cache_path.write_text(json.dumps(details, ensure_ascii=False), encoding="utf-8")
    covered = [row for row in entry["codes"]
               if row["national_code"] in details or f"{chapter}:{row['national_code']}" in state["refused"]]
    if len(covered) < len(entry["codes"]):
        return False
    with (PARTS / f"chapter-{chapter}.jsonl").open("w", encoding="utf-8") as handle:
        for row in entry["codes"]:
            document = details.get(row["national_code"])
            if document is None:
                document = {"national_code": row["national_code"], "description_ar": row["description_ar"],
                            "refused": state["refused"].get(f"{chapter}:{row['national_code']}")}
            handle.write(json.dumps(document, ensure_ascii=False) + "\n")
    entry["done"] = True
    save_state(state)
    return True


def provenance(as_of: str) -> dict:
    """What this store is, and the legal basis for republishing it.

    The basis is Article 141 of Egypt's Law No. 82 of 2002, whose list of unprotected works
    includes official documents "whatever their source or target language, such as laws,
    regulations, resolutions and decisions". The last paragraph of that article protects a
    collection only where its selection is creative; this store reproduces the authority's own
    order whole and adds no selection of its own. The argument against us is recorded too, so
    the next reader sees both sides.
    """
    from datetime import date as _date
    day = _date.fromisoformat(as_of)
    words_en = f"{day.day} {day.strftime('%B %Y')}"
    months_ar = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس',
                 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر']
    words_ar = f"{day.day} {months_ar[day.month - 1]} {day.year}"
    return {
        "jurisdiction": "EG",
        "name_en": "Egypt",
        "name_ar": "مصر",
        "publisher": "Egyptian Customs Authority, Ministry of Finance",
        "publisher_url": BASE + "/Services/Tarif",
        "retrieved": as_of,
        "requests_note": "public paginated table, ten lines a page, plus one JSON detail request per line",
        "licence": "Egyptian Intellectual Property Law No. 82 of 2002, Article 141 (official documents)",
        "licence_url": "https://www.wipo.int/wipolex/en/text/190001",
        "reuse_status": "official-document",
        "reuse_basis": ("Article 141 excludes from protection official documents, whatever their source or "
                        "target language, such as laws, regulations, resolutions and decisions. The customs "
                        "tariff is a schedule annexed to a law and published by the authority. The article's "
                        "last paragraph protects a collection of such documents only where its selection is "
                        "creative; this store reproduces the authority's order whole and adds no selection, "
                        "and claims no rights in the material."),
        "reuse_against_us": ("Article 140(3) protects databases as literary works, so the authority's compiled "
                             "table could be argued to be a protected database. The carve-out in Article 141 is "
                             "specific to official documents and is the better reading, but that is a reading "
                             "of the two articles together, not a court's. The site publishes no licence and "
                             "reserves all rights in its footer, so the position rests on the statute and not "
                             "on permission from the authority."),
        "label_en": (f"Egyptian Customs Authority tariff schedule, retrieved {words_en}. The schedule is an "
                     "official document, republished here without any claim of rights in it."),
        "label_ar": (f"جدول التعريفة الجمركية من مصلحة الجمارك المصرية، متقرأ في {words_ar}. "
                     "الجدول وثيقة رسمية، ومنشور هنا من غير أي ادعاء بحقوق فيه."),
    }


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--max-seconds", type=float, default=90)
    parser.add_argument("--max-requests", type=int, default=90)
    parser.add_argument("--delay", type=float, default=1.0)
    parser.add_argument("--as-of", default=date.today().isoformat())
    parser.add_argument("--status", action="store_true")
    args = parser.parse_args(argv)
    state = load_state()
    if args.status:
        done = [chapter for chapter, entry in state["chapters"].items() if entry.get("done")]
        lines = sum(len(entry.get("codes") or []) for entry in state["chapters"].values())
        print(f"{len(done)} of {len(ALL_CHAPTERS)} chapters held, {lines} lines listed, "
              f"{state['requests']} requests so far")
        for chapter in sorted(state["chapters"]):
            entry = state["chapters"][chapter]
            if not entry.get("done"):
                cache = PARTS / f"chapter-{chapter}.details.json"
                cached = len(json.loads(cache.read_text(encoding="utf-8"))) if cache.exists() else 0
                print(f"partial: chapter {chapter} page {entry['pages']} of {entry['last_page']}, "
                      f"{len(entry.get('codes') or [])} lines listed, {cached} details cached")
        if state["refused"]:
            print(f"{len(state['refused'])} refusals recorded, left alone")
        return 0
    fetcher = Fetcher(args.delay, time.monotonic() + args.max_seconds, args.max_requests)
    for chapter in ALL_CHAPTERS:
        if state["chapters"].get(chapter, {}).get("done"):
            continue
        finished = crawl_chapter(chapter, fetcher, state)
        state["requests"] += fetcher.requests
        fetcher.requests = 0
        save_state(state)
        if finished:
            print(f"chapter {chapter} held: {len(state['chapters'][chapter]['codes'])} lines")
        if not fetcher.budget_left():
            break
    PARTS.mkdir(parents=True, exist_ok=True)
    (STORE / "provenance.json").write_text(json.dumps(provenance(args.as_of), ensure_ascii=False, indent=2) + "\n",
                                           encoding="utf-8")
    done = [chapter for chapter, entry in state["chapters"].items() if entry.get("done")]
    print(f"{len(done)} of {len(ALL_CHAPTERS)} chapters held, {state['requests']} requests in total")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
