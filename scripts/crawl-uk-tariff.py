"""Crawl the UK Trade Tariff heading by heading, resumably.

    python3 scripts/crawl-uk-tariff.py --status
    python3 scripts/crawl-uk-tariff.py --max-seconds 90 --max-requests 150

HMRC's API throttles, and one chapter can take longer than a single scheduled slice, so the
unit of work is a heading (four digits). Each finished heading is written to
data/tariffs/gb/parts/heading-XXXX.json and recorded in state.json, so every slice keeps what
it earned and the store says exactly which chapters it holds. A refusal defers that heading;
it is never retried harder.
"""
import argparse
import json
import sys
import time
from datetime import date, datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from tariff_loaders import uk_tariff
from tariff_loaders.base import LoaderError, release_record, write_store

ROOT = Path(__file__).resolve().parents[1]
STORE = ROOT / "data" / "tariffs" / "gb"
PARTS = STORE / "parts"
STATE = STORE / "state.json"
ALL_CHAPTERS = [f"{number:02d}" for number in range(1, 98)]


def load_state() -> dict:
    if STATE.exists():
        return json.loads(STATE.read_text(encoding="utf-8"))
    return {"headings": {}, "deferred": {}, "requests": 0, "updated_utc": None}


def save_state(state: dict) -> None:
    STORE.mkdir(parents=True, exist_ok=True)
    state["updated_utc"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    STATE.write_text(json.dumps(state, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


class _Row:
    def __init__(self, row):
        self._row = row

    def as_row(self):
        return self._row

    def key(self):
        row = self._row
        return (row["jurisdiction"], row["national_code"], row["direction"], row["regime"],
                row["origin_scope"], row["component"], row["effective_from"])


def finalise(state: dict, as_of: str) -> dict | None:
    rows = []
    chapters = {}
    for heading in sorted(state["headings"]):
        part = PARTS / f"heading-{heading}.json"
        if not part.exists():
            continue
        part_rows = json.loads(part.read_text(encoding="utf-8"))
        rows.extend(part_rows)
        chapters.setdefault(heading[:2], 0)
        chapters[heading[:2]] += 1
    if not rows:
        return None
    release = release_record(
        "GB", title=f"UK Trade Tariff, {len(chapters)} chapters", as_of_date=as_of,
        schedule_effective_from=min(row["effective_from"] for row in rows),
        source_url=uk_tariff.BASE)
    release["coverage"] = "chapters:" + ",".join(sorted(chapters))
    release["requests"] = state["requests"]
    release["notes"] = ("Crawled heading by heading from the public Trade Tariff API. Duties come from "
                        "the measure duty expression; measure types the API does not name are counted, "
                        "not published. A chapter listed in coverage may be partly crawled; the store "
                        "holds the headings recorded in state.json.")
    write_store(STORE, release, [_Row(row) for row in rows])
    return {"chapters": sorted(chapters), "lines": len(rows)}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--max-seconds", type=float, default=90)
    parser.add_argument("--max-requests", type=int, default=150)
    parser.add_argument("--heading-budget", type=int, default=120)
    parser.add_argument("--delay", type=float, default=0.8)
    parser.add_argument("--as-of", default=date.today().isoformat())
    parser.add_argument("--status", action="store_true")
    args = parser.parse_args(argv)

    state = load_state()
    if args.status:
        print(f"{len(state['headings'])} headings held, {state['requests']} requests so far")
        if state["deferred"]:
            print("deferred: " + ", ".join(sorted(state["deferred"])))
        return 0

    PARTS.mkdir(parents=True, exist_ok=True)
    deadline = time.monotonic() + args.max_seconds
    budget = args.max_requests
    progress = 0
    for chapter in ALL_CHAPTERS:
        if time.monotonic() >= deadline or budget <= 0:
            break
        try:
            headings = uk_tariff.chapter_headings(chapter)
        except LoaderError as error:
            state["deferred"][chapter] = str(error)[:200]
            save_state(state)
            continue
        for heading in headings:
            if heading in state["headings"]:
                continue
            if time.monotonic() >= deadline or budget <= 0:
                break
            try:
                release, lines = uk_tariff.load_headings(
                    [heading], as_of_date=args.as_of,
                    max_requests=min(budget, args.heading_budget), delay=args.delay)
            except LoaderError as error:
                message = str(error)
                if message.startswith("stopped after"):
                    budget = 0
                    break
                state["deferred"][heading] = message[:200]
                save_state(state)
                continue
            budget -= release["requests"]
            state["requests"] += release["requests"]
            rows = [line.as_row() for line in lines]
            (PARTS / f"heading-{heading}.json").write_text(
                json.dumps(rows, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
            state["headings"][heading] = {"lines": len(rows), "chapter": chapter}
            state["deferred"].pop(heading, None)
            save_state(state)
            progress += 1
            print(f"heading {heading}: {len(rows)} lines, {release['requests']} requests")

    summary = finalise(state, args.as_of)
    print(f"{len(state['headings'])} headings held, {len(state['deferred'])} deferred, "
          f"{state['requests']} requests in total"
          + (f", store now {summary['lines']} lines over {len(summary['chapters'])} chapters" if summary else ", no store yet"))
    return 0 if progress or state["headings"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
