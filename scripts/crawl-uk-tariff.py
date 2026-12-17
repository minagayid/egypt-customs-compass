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
        state = json.loads(STATE.read_text(encoding="utf-8"))
    else:
        state = {"headings": {}, "deferred": {}, "requests": 0, "updated_utc": None}
    state.setdefault("partial", {})
    return state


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


def coverage_of(state: dict) -> dict:
    """What the store actually holds, chapter by chapter.

    A chapter can be half crawled, and a coverage string that names the chapter would then
    promise codes the store cannot answer. So coverage names the headings held, and each
    chapter says how many of its headings are in: that is what a reader needs to know whether
    a missing code is missing from the tariff or missing from our crawl."""
    held = sorted(state["headings"])
    by_chapter: dict[str, dict] = {}
    for heading in held:
        chapter = heading[:2]
        entry = by_chapter.setdefault(chapter, {"held": [], "expected": []})
        entry["held"].append(heading)
    for chapter, headings in (state.get("chapters") or {}).items():
        entry = by_chapter.setdefault(chapter, {"held": [], "expected": []})
        entry["expected"] = sorted(headings)
    partial = {c: {"held": len(e["held"]), "expected": len(e["expected"]),
                   "missing": [h for h in e["expected"] if h not in set(e["held"])]}
               for c, e in by_chapter.items() if e["expected"] and len(e["held"]) < len(e["expected"])}
    return {"headings": held, "chapters": by_chapter, "partial_chapters": partial}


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
    cover = coverage_of(state)
    if cover["partial_chapters"]:
        release["coverage"] = "headings:" + ",".join(cover["headings"])
        release["partial_chapters"] = cover["partial_chapters"]
        missing = sum(len(v["missing"]) for v in cover["partial_chapters"].values())
        release["notes"] = (f"Partly crawled: {missing} heading(s) of the chapters listed are not in the "
                            "store yet, so a code inside one of them answers 'not found' because it has "
                            "not been crawled, not because the tariff has no such line. Coverage names "
                            "the headings held.")
    else:
        release["coverage"] = "chapters:" + ",".join(sorted(chapters))
        release["notes"] = ("Crawled heading by heading from the public Trade Tariff API. Duties come from "
                            "the measure duty expression; measure types the API does not name are counted, "
                            "not published.")
    release["requests"] = state["requests"]
    release["headings_held"] = cover["headings"]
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
        for heading, info in sorted(state.get("partial", {}).items()):
            print(f"partial: {heading} {info.get('declarable_done')}/{info.get('declarable_total')} "
                  f"declarable commodities, {info.get('banked_lines')} lines banked, "
                  f"resume after {info.get('last_commodity') or 'the start'}")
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
            if headings:
                state.setdefault("chapters", {})[chapter] = sorted(set(headings))
        except LoaderError as error:
            state["deferred"][chapter] = str(error)[:200]
            save_state(state)
            continue
        for heading in headings:
            if heading in state["headings"]:
                continue
            if time.monotonic() >= deadline or budget <= 0:
                break
            bank = PARTS / f"heading-{heading}.jsonl"
            resume = {}
            if heading in state["partial"]:
                resume[heading] = state["partial"][heading]
            try:
                release, lines = uk_tariff.load_headings(
                    [heading], as_of_date=args.as_of,
                    max_requests=min(budget, args.heading_budget), delay=args.delay,
                    start_after=resume, bank_partial=True)
            except LoaderError as error:
                message = str(error)
                state["deferred"][heading] = message[:200]
                save_state(state)
                continue
            budget -= release["requests"]
            state["requests"] += release["requests"]
            rows = [line.as_row() for line in lines]
            if rows:
                with bank.open("a", encoding="utf-8") as fh:
                    for row in rows:
                        fh.write(json.dumps(row, ensure_ascii=False, separators=(",", ":")) + "\n")
            info = (release.get("progress") or {}).get(heading) or {}
            now_utc = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
            if info.get("complete"):
                # Banked rows from earlier slices plus this one, deduped the way a single
                # pass dedupes them, so a resumed heading ends up identical to one crawl.
                banked = [json.loads(line) for line in bank.read_text(encoding="utf-8").splitlines() if line.strip()]
                seen, unique = set(), []
                for row in banked:
                    key = (row["jurisdiction"], row["national_code"], row["direction"], row["regime"],
                           row["origin_scope"], row["component"], row["effective_from"])
                    if key in seen:
                        continue
                    seen.add(key)
                    unique.append(row)
                (PARTS / f"heading-{heading}.json").write_text(
                    json.dumps(unique, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
                bank.unlink()
                # Count from the sets, never from a running total: one commodity code can be
                # listed twice under line suffixes, so adding per fetch double counts it.
                banked_codes = set((state["partial"].get(heading) or {}).get("fetched_codes") or [])
                banked_codes.update(info.get("fetched_codes") or [])
                declarable_codes = set(info.get("declarable_codes") or [])
                done = len(banked_codes & declarable_codes)
                state["headings"][heading] = {
                    "lines": len(unique), "chapter": chapter,
                    "declarable": len(declarable_codes),
                    "declarable_done": done,
                }
                info["declarable_total"] = len(declarable_codes)
                info["declarable_done"] = done
                state["partial"].pop(heading, None)
                state["deferred"].pop(heading, None)
                progress += 1
                print(f"heading {heading}: complete, {len(unique)} lines, "
                      f"{info.get('declarable_done')}/{info.get('declarable_total')} declarable commodities, "
                      f"{release['requests']} requests")
            else:
                banked_codes = set((state["partial"].get(heading) or {}).get("fetched_codes") or [])
                banked_codes.update(info.get("fetched_codes") or [])
                declarable_codes = set(info.get("declarable_codes") or [])
                state["partial"][heading] = {
                    "last_commodity": info.get("last_commodity", ""),
                    "declarable_total": len(declarable_codes),
                    "declarable_done": len(banked_codes & declarable_codes),
                    "commodities_listed": info.get("commodities_listed"),
                    "fetched_codes": sorted(banked_codes),
                    "banked_lines": len(rows),
                    "at": now_utc,
                }
                info["declarable_total"] = len(declarable_codes)
                info["declarable_done"] = len(banked_codes & declarable_codes)
                print(f"heading {heading}: partial, banked {len(rows)} lines, "
                      f"{info.get('declarable_done')}/{info.get('declarable_total')} declarable commodities, "
                      f"resume after {info.get('last_commodity')}")
            save_state(state)
            if not info.get("complete"):
                budget = 0
                break

    summary = finalise(state, args.as_of)
    print(f"{len(state['headings'])} headings held, {len(state['deferred'])} deferred, "
          f"{state['requests']} requests in total"
          + (f", store now {summary['lines']} lines over {len(summary['chapters'])} chapters" if summary else ", no store yet"))
    return 0 if progress or state["headings"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
