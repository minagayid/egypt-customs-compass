"""Create a review worksheet from a locally supplied copy of the 2022 schedule."""

import argparse
import csv
from hashlib import sha256
import json
from pathlib import Path
import re
import subprocess
import unicodedata


SOURCE_HASH = "802f0dee162d1fa96e3f7f753d2980c298dde25a55745340ec0b8141edc03047"
CODE = re.compile(r"(?<![0-9])([0-9]{4})\.([0-9]{6}|[0-9]{4}|[0-9]{2})(?![0-9])")
RATE_CELL = re.compile(r"^\s*([0-9]{1,3}(?:[.,][0-9]+)?%?|معفا[هة])\s{2,}(?=\S)")
FIRST_TARIFF_PAGE = 25
LAST_TARIFF_PAGE = 483
FIXTURE = Path(__file__).resolve().parents[1] / "data" / "historical-rates-2022.json"


def clean(line):
    normalized = unicodedata.normalize("NFKC", line)
    return "".join(char for char in normalized if unicodedata.category(char) != "Cf")


def extract_pages(pdf):
    source_hash = sha256(pdf.read_bytes()).hexdigest()
    if source_hash != SOURCE_HASH:
        raise SystemExit(f"Unexpected PDF SHA-256: {source_hash}")
    text = subprocess.run(
        ["pdftotext", "-layout", "-enc", "UTF-8", str(pdf), "-"],
        check=True,
        capture_output=True,
        encoding="utf-8",
    ).stdout
    pages = [clean(page) for page in text.removesuffix("\f").split("\f")]
    if len(pages) != 485:
        raise SystemExit(f"Unexpected extracted page count: {len(pages)}")
    return pages


def verify_fixture(pages):
    rows = json.loads(FIXTURE.read_text(encoding="utf-8"))["rows"]
    for row in rows:
        code = row["code"][:4] + "." + row["code"][4:]
        page = pages[row["sourcePage"] - 1]
        if code not in page:
            raise SystemExit(f"Fixture code {code} missing on page {row['sourcePage']}")
    return len(rows)


def find_candidates(pages):
    for page_number in range(FIRST_TARIFF_PAGE, LAST_TARIFF_PAGE + 1):
        lines = pages[page_number - 1].splitlines()
        header_line = next((
            index for index, line in enumerate(lines)
            if "الفئة" in line
            and any("مز النظام" in neighbor for neighbor in lines[max(0, index - 2):index + 3])
        ), None)
        if header_line is None:
            continue
        for line_number, line in enumerate(lines, 1):
            if line_number <= header_line + 1:
                continue
            codes = list(CODE.finditer(line))
            if len(codes) != 1:
                continue
            code = "".join(codes[0].groups())
            rate_cell = RATE_CELL.match(line)
            yield {
                "code_candidate": code,
                "chapter_candidate": code[:2],
                "pdf_page": page_number,
                "line_on_page": line_number,
                "left_cell_candidate": rate_cell.group(1) if rate_cell else "",
                "source_line": " ".join(line.split()),
                "status": "needs_review",
            }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pdf", type=Path)
    parser.add_argument("worksheet", type=Path)
    args = parser.parse_args()
    pages = extract_pages(args.pdf)
    fixture_count = verify_fixture(pages)
    rows = list(find_candidates(pages))
    if not rows:
        raise SystemExit("No candidate rows extracted")
    with args.worksheet.open("w", encoding="utf-8", newline="") as output:
        writer = csv.DictWriter(output, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)
    chapters = {row["chapter_candidate"] for row in rows}
    print(f"Verified {fixture_count} sample code/page pairs.")
    print(f"Staged {len(rows)} unreviewed candidates across {len(chapters)} chapter prefixes.")


if __name__ == "__main__":
    main()
