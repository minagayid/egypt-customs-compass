#!/usr/bin/env bash
# What the page and the export actually render for a patent record.
#
# Runs the built page against fixture answers only: no register, no model, no network.
# Asserts that six patent records render, that the five availability states read as
# five different sentences, that kind, date and source are visible, and that the CSV
# export carries the patent rows with those columns.
#
#   scripts/check-innovator-patents.sh /tmp/built.zip [en|ar]
set -u

ZIP="${1:?usage: check-innovator-patents.sh BUILT.zip [en|ar]}"
LANG_CODE="${2:-en}"
PREFIX=""
[ "$LANG_CODE" = "ar" ] && PREFIX="ar/"

PORT=$((8700 + RANDOM % 400))
WORK="$(mktemp -d)"
trap 'kill "$SRV" 2>/dev/null; rm -rf "$WORK"' EXIT

python3 - "$ZIP" "$WORK" <<'PY'
import sys, zipfile
zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])
PY

PAGE="$WORK/${PREFIX}innovator/index.html"
python3 - "$PAGE" <<'PY'
import sys
from pathlib import Path
p = Path(sys.argv[1])
s = p.read_text(encoding='utf-8')
driver = """
<script>
window.addEventListener('load', function () {
  var captured = '';
  var realCreate = URL.createObjectURL;
  URL.createObjectURL = function (blob) {
    try { blob.text().then(function (t) { captured = t; }); } catch (e) {}
    return realCreate.call(URL, blob);
  };
  document.getElementById('iv-q').value = 'solar mango dryer';
  document.getElementById('iv-run').click();
  var src = document.getElementById('iv-sources');
  var o = new MutationObserver(function () {
    var rows = src.querySelectorAll('li[data-state=patent]');
    if (rows.length < 6) return;
    o.disconnect();
    var states = [];
    var metas = [];
    rows.forEach(function (li) {
      var st = li.querySelector('.iv-state');
      var meta = li.querySelector('.iv-meta');
      states.push(st ? st.getAttribute('data-state') : 'NONE');
      metas.push(meta ? meta.textContent : '');
    });
    var texts = [];
    rows.forEach(function (li) {
      var st = li.querySelector('.iv-state');
      texts.push(st ? st.textContent : '');
    });
    var uniq = texts.filter(function (v, i) { return texts.indexOf(v) === i; }).length;
    var first = rows[0] ? rows[0].textContent : '';
    document.getElementById('iv-tab-studio').click();
    var cc = document.getElementById('cc-evidence');
    var studio = cc ? cc.textContent : 'NO-STUDIO';
    var csv = document.getElementById('iv-csv');
    if (csv) { csv.disabled = false; csv.click(); }
    setTimeout(function () {
      var lines = captured.split('\\r\\n');
      var header = lines[0] || '';
      var patentLine = lines.filter(function (l) { return l.indexOf('patent') > -1 && l.indexOf('EP0729353B2') > -1; })[0] || '';
      var unreadable = (captured.match(/unreadable/g) || []).length;
      document.title = 'RESULT|STUDIO:' + studio + '|FIRST:' + first + '|ROWS:' + rows.length +
        '|STATES:' + states.join(',') +
        '|UNIQUE:' + uniq +
        '|META:' + metas.join(' ; ') +
        '|HEADER:' + header +
        '|PATENTCSV:' + patentLine + '|UNREADABLE:' + unreadable;
    }, 900);
  });
  o.observe(src, { childList: true, subtree: true });
});
</script>
</body>"""
p.write_text(s.replace('</body>', driver, 1), encoding='utf-8')
PY

python3 scripts/innovator-fixtures.py "$PORT" "$WORK" >/dev/null 2>&1 &
SRV=$!
sleep 1

TITLE=$(timeout 90 google-chrome --headless=new --no-sandbox --disable-gpu \
  --virtual-time-budget=25000 --window-size=390,1200 --dump-dom \
  "http://127.0.0.1:$PORT/${PREFIX}innovator/" 2>/dev/null | grep -o "<title>[^<]*</title>" | head -1)

echo "$TITLE"
FAIL=0
case "$TITLE" in
  *RESULT*) : ;;
  *) echo "FAIL: the patent block never rendered"; FAIL=1 ;;
esac
case "$TITLE" in
  *ROWS:6*) : ;;
  *) echo "FAIL: expected 6 patent rows"; FAIL=1 ;;
esac
case "$TITLE" in
  *"STATES:present,withdrawn,number_unused,document_missing,snapshot_miss,timeout"*) : ;;
  *) echo "FAIL: the availability states are not the six expected"; FAIL=1 ;;
esac
case "$TITLE" in
  *UNIQUE:6*) : ;;
  *) echo "FAIL: two states render the same sentence"; FAIL=1 ;;
esac
case "$TITLE" in
  *"EP0729353B2"*) : ;;
  *) echo "FAIL: the publication number is not rendered"; FAIL=1 ;;
esac
case "$TITLE" in
  *"B2"*) : ;;
  *) echo "FAIL: the kind is not rendered"; FAIL=1 ;;
esac
case "$TITLE" in
  *"2012-09-12"*) : ;;
  *) echo "FAIL: the publication date is not rendered"; FAIL=1 ;;
esac
case "$TITLE" in
  *'"kind","published","source","state","snapshot","number","readable","retrieved"'*) : ;;
  *) echo "FAIL: the CSV header does not carry the identity and state columns"; FAIL=1 ;;
esac
case "$TITLE" in
  *"PATENTCSV:\"Condensation foil"*'"B2"'*'"2012-09-12"'*'"EPO OPS"'*'"present"'*'"readable"'*'"2026-12-18"'*) : ;;
  *) echo "FAIL: the CSV patent row does not carry kind, date, source and state"; FAIL=1 ;;
esac

case "$TITLE" in
  *"STUDIO:"*"EP0729353B2"*) : ;;
  *) echo "FAIL: Studio does not show the patent number"; FAIL=1 ;;
esac
case "$TITLE" in
  *"STUDIO:"*"B2"*"2012-09-12"*"EPO OPS"*) : ;;
  *) echo "FAIL: Studio does not show kind, date and source"; FAIL=1 ;;
esac
if [ "$LANG_CODE" = "ar" ]; then
  MEANS="السجل موجود عند المكتب ونصّه اتقرأ."
  UNUSED="الرقم ده ما استُخدمش"
else
  MEANS="The register has this record and its text could be read."
  UNUSED="This number was never used"
fi
case "$TITLE" in
  *"STUDIO:"*"$MEANS"*) : ;;
  *) echo "FAIL: Studio does not show what the availability state means"; FAIL=1 ;;
esac
case "$TITLE" in
  *"STUDIO:"*"$UNUSED"*) : ;;
  *) echo "FAIL: Studio does not carry the number-unused sentence"; FAIL=1 ;;
esac

case "$TITLE" in
  *"STUDIO:"*"2026-12-18"*) : ;;
  *) echo "FAIL: the retrieval date is not shown in Studio"; FAIL=1 ;;
esac
case "$TITLE" in
  *"UNREADABLE:0"*) echo "FAIL: the export does not carry unreadability as its own fact"; FAIL=1 ;;
  *"UNREADABLE:"*) : ;;
  *) echo "FAIL: readability is missing from the export"; FAIL=1 ;;
esac

[ "$FAIL" -eq 0 ] && echo "PASS: identity, availability, readability and retrieval date render and survive into the CSV"
exit "$FAIL"
