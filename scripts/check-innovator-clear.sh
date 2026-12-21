#!/usr/bin/env bash
# Does the Clear button behave for a real click?
#
# A control inside a collapsed <details> keeps a layout box in Chrome even though
# nothing is drawn there, so a click aimed at its coordinates lands on whatever
# is painted in that spot. That is how Clear came to sit invisibly over the
# sources list. This drives a real search, then checks both states: closed means
# no box at all, open means a click at the button's own coordinates reaches the
# button.
set -u
ZIP="${1:?usage: check-innovator-clear.sh BUILT.zip}"
PORT="${2:-8140}"
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
python3 - "$ZIP" "$WORK" <<'PY'
import sys, zipfile
zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])
PY
python3 - "$WORK/innovator/index.html" <<'PY'
import sys
from pathlib import Path
p = Path(sys.argv[1])
s = p.read_text(encoding='utf-8')
driver = """
<script>
window.addEventListener('load', function () {
  document.getElementById('iv-q').value = 'solar panel cleaning brush';
  document.getElementById('iv-run').click();
  var results = document.getElementById('iv-results'), tries = 0;
  var iv = setInterval(function () {
    tries += 1;
    if (results.children.length === 0 && tries < 80) return;
    clearInterval(iv);
    setTimeout(probe, 150);
  }, 100);
  function box() {
    var b = document.getElementById('iv-clear'), r = b.getBoundingClientRect();
    return { b: b, w: Math.round(r.width), h: Math.round(r.height), cx: Math.round(r.left + r.width / 2), cy: Math.round(r.top + r.height / 2) };
  }
  function probe() {
    var closed = box();
    var hidden = closed.w === 0 && closed.h === 0;
    var d = document.getElementById('iv-clear').closest('details');
    d.open = true;
    setTimeout(function () {
      var open = box();
      var hit = document.elementFromPoint(open.cx, open.cy);
      var self = hit === open.b || open.b.contains(hit);
      document.title = 'CLEAR|closedHidden=' + hidden + '|openVisible=' + (open.w > 0) + '|hitSelf=' + self +
        '|hit=' + (hit ? hit.tagName.toLowerCase() + (hit.id ? '#' + hit.id : '') : 'none');
    }, 250);
  }
});
</script>
"""
p.write_text(s.replace('</body>', driver + '</body>', 1), encoding='utf-8')
PY
python3 scripts/innovator-fixtures.py "$PORT" "$WORK" >/dev/null 2>&1 &
SRV=$!
sleep 1
TITLE=$(timeout 60 google-chrome --headless=new --no-sandbox --disable-gpu \
  --virtual-time-budget=20000 --window-size=390,1400 --dump-dom \
  "http://127.0.0.1:$PORT/innovator/" 2>/dev/null | grep -o "<title>[^<]*</title>" | head -1)
kill "$SRV" 2>/dev/null
echo "$TITLE"
case "$TITLE" in
  *"closedHidden=true"*"hitSelf=true"*) echo "PASS: a closed panel leaves no box, and an open one takes the click"; exit 0 ;;
  *) echo "FAIL: Clear is either invisibly clickable or covered"; exit 1 ;;
esac
