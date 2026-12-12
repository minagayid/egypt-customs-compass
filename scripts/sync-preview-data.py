"""Copy versioned data snapshots into the static site without fetching upstream."""

from pathlib import Path
from shutil import copyfile

ROOT = Path(__file__).resolve().parents[1]
for basename, variable in (
    ("demo-tariffs", "CustomsDemoTariffs"),
    ("trade-context", "CustomsTradeContext"),
):
    source = (ROOT / "data" / f"{basename}.json").read_text(encoding="utf-8").rstrip()
    (ROOT / "site" / f"{basename}.js").write_text(f"window.{variable} = {source};\n", encoding="utf-8")

for name in ("historical-rates-2022.json", "historical-rates-2023.json"):
    copyfile(ROOT / "data" / name, ROOT / "site" / name)
