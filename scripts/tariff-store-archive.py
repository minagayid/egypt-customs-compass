"""Keep a big store in git as one compressed file, and unpack it verifiably.

    python3 scripts/tariff-store-archive.py --pack gb
    python3 scripts/tariff-store-archive.py --unpack gb
    python3 scripts/tariff-store-archive.py --unpack-all
    python3 scripts/tariff-store-archive.py --check

The United Kingdom's schedule is 484 MB of JSON and Canada's is 122 MB: the tariff prints one
row per trade agreement per line, and that is the data, not padding. Committed as JSON they
would make every clone and every patch unusable. Committed as one tar.gz each (8.2 MB and
2.4 MB) they still travel with the repository, so a clean clone builds the page it is supposed
to build, which is the whole point of keeping them in git at all.

Unpacking is not trusted to succeed. Every chapter file is checked against the checksum and
row count in the index inside the archive, and a missing file, a short file or a bad checksum
raises instead of leaving a store that half works.
"""
import argparse
import hashlib
import json
import sys
import tarfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
STORES = ROOT / "data" / "tariffs"
# Stores kept compressed in git. Everything else is committed as JSON, as before.
ARCHIVED = ("gb", "ca")


def archived_stores() -> list:
    """Every store that travels as an archive, read from the tree rather than from a list.

    CI used to name gb and ca by hand, so a third store packed tomorrow would have been left
    unpacked on the runner and the customs tests would have failed with a missing chapter again.
    The archives on disk are the truth; ARCHIVED only keeps the two known names for --pack.
    """
    found = {path.name[: -len(".tar.xz")] for path in STORES.glob("*.tar.xz")}
    return sorted(found | set(ARCHIVED))


def archive_path(name: str) -> Path:
    # xz, not gzip: the chapter files are one agreement's rows at a time, and xz keeps the
    # repeated JSON keys and row shapes from costing three times what gzip charged for them.
    return STORES / f"{name}.tar.xz"


def store_path(name: str) -> Path:
    return STORES / name


def _sha256(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()

# Where the unpack cache lives. Outside the stores on purpose: anything inside a store
# directory is part of the artifact and would be packed into the archive and shipped.
CACHE = ROOT / ".tariff-cache" / "unpacked.json"


def _archive_digest(name: str) -> str:
    """The archive own sha256, read in chunks: 8 MB, not 631 MB."""
    digest = hashlib.sha256()
    with archive_path(name).open("rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _store_shape(name: str) -> dict:
    """How many files the unpacked store has and how many bytes they hold, by stat only."""
    store = store_path(name)
    files = 0
    size = 0
    for path in store.rglob("*"):
        if path.is_file():
            files += 1
            size += path.stat().st_size
    return {"files": files, "bytes": size}


def _cache_read() -> dict:
    try:
        return json.loads(CACHE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def _cache_write(name: str, digest: str) -> None:
    data = _cache_read()
    data[name] = {"archive_sha256": digest, **_store_shape(name)}
    CACHE.parent.mkdir(parents=True, exist_ok=True)
    CACHE.write_text(json.dumps(data, indent=1, sort_keys=True) + "\n", encoding="utf-8")


def pack(name: str) -> Path:
    store = store_path(name)
    if not (store / "index.json").exists():
        raise SystemExit(f"{store} has no index.json; nothing to pack")
    target = archive_path(name)
    with tarfile.open(target, "w:xz") as tar:
        for path in sorted(store.rglob("*")):
            if path.is_dir():
                continue
            if path.parts[len(store.parts)] in ("parts",) or path.name == "state.json":
                continue  # crawl working files, not the artifact
            tar.add(path, arcname=str(path.relative_to(store)))
    print(f"{name}: {target.stat().st_size} bytes -> {target}")
    return target


def unpack(name: str, *, quiet: bool = False) -> Path:
    source = archive_path(name)
    if not source.exists():
        raise SystemExit(f"{source} is missing: the store is not in the repository")
    store = store_path(name)
    with tarfile.open(source, "r:xz") as tar:
        members = [m for m in tar.getmembers() if m.isfile()]
        names = {m.name for m in members}
        if "index.json" not in names:
            raise SystemExit(f"{source} has no index.json inside it")
        index = json.load(tar.extractfile("index.json"))
        for member in members:
            if member.name.startswith("/") or ".." in Path(member.name).parts:
                raise SystemExit(f"{source}: refusing unsafe path {member.name}")
        tar.extractall(store)
    verify(name, index, quiet=quiet)
    _cache_write(name, _archive_digest(name))
    return store


def verify(name: str, index: dict, *, quiet: bool = False) -> None:
    store = store_path(name)
    total = 0
    for chapter, entry in index.get("chapters", {}).items():
        files = [(f"ch-{chapter}.json", entry["lines"], entry["sha256"])]
        for spec in ((entry.get("preferential") or {}).get("files") or {}).values():
            files.append((spec["file"], spec["lines"], spec["sha256"]))
        for file_name, expected_lines, expected_sha in files:
            if not file_name:
                continue
            path = store / "chapters" / file_name
            if not path.exists():
                raise SystemExit(f"{name}: {path} is missing after unpacking")
            body = path.read_text(encoding="utf-8")
            if _sha256(body) != expected_sha:
                raise SystemExit(f"{name}: {file_name} does not match the checksum in the index")
            rows = json.loads(body)
            if len(rows) != expected_lines:
                raise SystemExit(f"{name}: {file_name} holds {len(rows)} rows, index says {expected_lines}")
            total += len(rows)
    if index["counts"]["lines"] != total:
        raise SystemExit(f"{name}: index counts {index['counts']['lines']} rows, files hold {total}")
    if not quiet:
        print(f"{name}: verified {total} rows over {len(index.get('chapters', {}))} chapters")


def verified(name: str, *, quiet: bool = False) -> None:
    """Verify the store, unpacking it again only when the cheap check cannot vouch for it.

    The full check decompresses 631 MB of UK and Canadian JSON and re-hashes every
    chapter. That is the guarantee, and it is also most of a build on a slow volume.
    The cache is keyed on the archive own sha256 and guarded by the unpacked store file
    count and total bytes, so a changed archive, a missing file or a store someone
    rewrote all fall back to the full check. A clean runner has no cache file and does
    it the slow way, which is what CI should do.
    """
    store = store_path(name)
    digest = _archive_digest(name)
    cached = _cache_read().get(name) or {}
    shape = _store_shape(name)
    fresh = (
        cached.get("archive_sha256") == digest
        and cached.get("files") == shape["files"]
        and cached.get("bytes") == shape["bytes"]
        and (store / "index.json").exists()
    )
    if fresh and _index_files_present(name):
        if not quiet:
            print(f"{name}: verified from cache ({digest[:12]}, {shape['files']} files)")
        return
    unpack(name, quiet=quiet)


def _index_files_present(name: str) -> bool:
    """Every file the index names is on disk and not empty, by stat only.

    The shape check above counts files and bytes, and a store left half-written by an
    interrupted unpack can match a shape that was recorded from the same half-written
    store - which is how a cached pass let a build ship a store with a missing chapter.
    This walks the index instead: a name with no file, or a zero-byte file, sends the
    caller back to the full check. It stats thousands of files and reads no chapter.
    """
    store = store_path(name)
    try:
        index = json.loads((store / "index.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return False
    for chapter, entry in index.get("chapters", {}).items():
        # The same names verify() builds: the chapter number is the dict key, and each
        # preferential file is named inside its spec. Reading them differently here made
        # the guard fail on every store and sent every build down the slow path.
        names = [f"ch-{chapter}.json"]
        for spec in ((entry.get("preferential") or {}).get("files") or {}).values():
            if isinstance(spec, dict) and spec.get("file"):
                names.append(spec["file"])
        for file_name in names:
            if not file_name:
                continue
            path = store / "chapters" / file_name
            if not path.exists() or path.stat().st_size == 0:
                return False
    return True


def ensure_all(*, quiet: bool = False) -> None:
    """Unpack every archived store that is not on disk yet. Used by the build scripts."""
    for name in archived_stores():
        if archive_path(name).exists() and not (store_path(name) / "index.json").exists():
            unpack(name, quiet=quiet)


def main(argv=None) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--pack", metavar="NAME")
    parser.add_argument("--unpack", metavar="NAME")
    parser.add_argument("--unpack-all", action="store_true", help="unpack every archive in the tree")
    parser.add_argument("--list", action="store_true", help="print the stores that travel as archives")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args(argv)
    if args.pack:
        pack(args.pack)
    if args.unpack:
        unpack(args.unpack)
    if args.list:
        for name in archived_stores():
            print(f"{name}: {'archive' if archive_path(name).exists() else 'no archive'}")
    if args.unpack_all:
        ensure_all()
        # Loud on purpose: an archive whose store is still missing after this step is the exact
        # failure that took a deploy down, so it stops here with the command that fixes it
        # rather than surfacing later as a missing chapter inside a test.
        for name in archived_stores():
            if archive_path(name).exists() and not (store_path(name) / "index.json").exists():
                raise SystemExit(
                    f"{name}: {archive_path(name)} is in the tree but {store_path(name)} was not "
                    f"unpacked; run python3 scripts/tariff-store-archive.py --unpack-all")
    if args.check or not any((args.pack, args.unpack, args.unpack_all, args.list)):
        for name in archived_stores():
            if archive_path(name).exists():
                verified(name)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
