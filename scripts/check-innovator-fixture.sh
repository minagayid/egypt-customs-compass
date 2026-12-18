#!/usr/bin/env bash
# A real client test for the selected-source citation path.
#
# Ticks a record, sends one message, and asserts that the citation is visible
# with its register and type and that no failure copy appears. Runs against the
# built pages with fixture answers only: no register, no model, no network.
#
#   scripts/check-innovator-fixture.sh /tmp/built.zip [en|ar]
set -u

ZIP="${1:?usage: check-innovator-fixture.sh BUILT.zip [en|ar]}"
LANG_CODE="${2:-en}"
PREFIX=""
[ "$LANG_CODE" = "ar" ] && PREFIX="ar/"

PORT=$((8300 + RANDOM % 400))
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
  /* Title mode has to reach the register as a parameter, not only as a label. */
  var modeSel = document.getElementById('iv-mode');
  if (modeSel) { modeSel.value = 'title'; modeSel.dispatchEvent(new Event('change')); }
  document.getElementById('iv-q').value = 'solar mango dryer';
  document.getElementById('iv-run').click();
  var results = document.getElementById('iv-results');
  var o1 = new MutationObserver(function () {
    var cb = results.querySelector('input[type=checkbox]');
    if (!cb) return;
    o1.disconnect();
    cb.click();
    document.getElementById('iv-tab-chat').click();
    var thread = document.getElementById('tk-thread');
    var o2 = new MutationObserver(function () {
      if (!thread.querySelector('.tk-msg.tk-assistant')) return;
      o2.disconnect();
      var cited = thread.querySelector('.tk-cited');
      var status = document.getElementById('tk-status');
      var base = 'RESULT|' + (cited ? cited.textContent : 'NO-CITATION') +
        '|STATUS:' + (status ? status.textContent : '') +
        '|MODE:' + (document.getElementById('tk-mode') ? document.getElementById('tk-mode').textContent.slice(0, 80) : '') +
        '|CHECKED:' + document.querySelectorAll('#iv-results input:checked').length;
      /* What the page actually sent, read from the server rather than inferred. */
      fetch('/__last').then(function (r) { return r.json(); }).then(function (req) {
        document.title = 'SENT:' + ((req && req.mode) || 'none') + '|' + base;
      }).catch(function () { document.title = 'SENT:unknown|' + base; });
    });
    o2.observe(thread, { childList: true, subtree: true });
    document.getElementById('tk-input').value = 'what could I build from this?';
    document.getElementById('tk-send').click();
  });
  o1.observe(results, { childList: true, subtree: true });
});
</script>
</body>"""
p.write_text(s.replace('</body>', driver, 1), encoding='utf-8')
PY

python3 scripts/innovator-fixtures.py "$PORT" "$WORK" >/dev/null 2>&1 &
SRV=$!
sleep 1

TITLE=$(timeout 60 google-chrome --headless=new --no-sandbox --disable-gpu \
  --virtual-time-budget=20000 --window-size=390,1000 --dump-dom \
  "http://127.0.0.1:$PORT/${PREFIX}innovator/" 2>/dev/null | grep -o "<title>[^<]*</title>" | head -1)

echo "$TITLE"
FAIL=0
case "$TITLE" in
  *NO-CITATION*) echo "FAIL: the reply carried no visible citation"; FAIL=1 ;;
  *"could not be shown"*) echo "FAIL: the render failure line appeared"; FAIL=1 ;;
  *"did not answer"*) echo "FAIL: the no-answer copy appeared over a successful reply"; FAIL=1 ;;
  *RESULT*) : ;;
  *) echo "FAIL: the flow did not reach a reply at all"; FAIL=1 ;;
esac
case "$TITLE" in
  *"SENT:title"*) : ;;
  *) echo "FAIL: the page did not send title mode to the register"; FAIL=1 ;;
esac
case "$TITLE" in
  *Crossref*) : ;;
  *) echo "FAIL: the citation does not name the register"; FAIL=1 ;;
esac
case "$TITLE" in
  *"Journal article"*|*"مقالة في مجلة"*) : ;;
  *) echo "FAIL: the citation does not name the type"; FAIL=1 ;;
esac

[ "$FAIL" -eq 0 ] && echo "PASS: selected record, successful reply, visible citation with register and type"
exit "$FAIL"
