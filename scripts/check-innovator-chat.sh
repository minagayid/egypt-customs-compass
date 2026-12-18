#!/usr/bin/env bash
# Chat, driven end to end in one language, three ways.
#
#   scripts/check-innovator-chat.sh BUILT.zip [en|ar]
#
# Case 1: tick a record, ask a question, get an answer that cites the ticked record.
# Case 2: the model is not bound. The page must say so and must not show an answer.
# Case 3: the provider does not answer. The page must say that, in different words.
# Fixture answers only: no register, no model, no network.
set -u

ZIP="${1:?usage: check-innovator-chat.sh BUILT.zip [en|ar]}"
LANG_CODE="${2:-en}"
PREFIX=""
[ "$LANG_CODE" = "ar" ] && PREFIX="ar/"

FAIL=0

drive() {
  MODE="$1"
  PORT=$((9100 + RANDOM % 300))
  WORK="$(mktemp -d)"
  python3 - "$ZIP" "$WORK" <<'PY'
import sys, zipfile
zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])
PY
  PAGE="$WORK/${PREFIX}innovator/index.html"
  DRIVE_MODE="$MODE" python3 - "$PAGE" <<'PY'
import os
import sys
from pathlib import Path
p = Path(sys.argv[1])
s = p.read_text(encoding='utf-8')
mode = os.environ.get('DRIVE_MODE', 'ok')
driver = """
<script>
var __MODE__ = '__MODE__';
window.addEventListener('load', function () {
  if (__MODE__ !== 'gate') {
    var cb0 = document.getElementById('cc-consent');
    if (cb0) { cb0.checked = true; cb0.dispatchEvent(new Event('change')); }
  }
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
    var status = document.getElementById('tk-status');
    document.getElementById('tk-input').value = 'what could I build from this?';
    document.getElementById('tk-send').click();
    var done = false;
    function finish() {
      if (done) return;
      done = true;
      var cited = thread.querySelector('.tk-cited');
      var assistant = thread.querySelector('.tk-msg.tk-assistant');
      document.title = 'RESULT|ANSWER:' + (assistant ? assistant.textContent.slice(0, 160) : 'NONE') +
        '|CITED:' + (cited ? cited.textContent : 'NONE') +
        '|STATUS:' + (status ? status.textContent : '') +
        '|CHECKED:' + document.querySelectorAll('#iv-results input:checked').length;
    }
    var o2 = new MutationObserver(function () {
      if (__MODE__ === 'gate') {
        if (status && status.textContent && !/Thinking/.test(status.textContent)) {
          var n = thread.querySelectorAll('.tk-msg.tk-assistant').length;
          document.title = 'RESULT|GATE:' + (n === 0 ? 'blocked' : 'sent') + '|SAID:' + status.textContent.slice(0, 60);
        }
        return;
      }
      if (thread.querySelector('.tk-msg.tk-assistant') || (status && status.textContent && !/Thinking/.test(status.textContent))) {
        setTimeout(finish, 600);
      }
    });
    o2.observe(thread, { childList: true, subtree: true });
    var o3 = new MutationObserver(function () { if (status && status.textContent) setTimeout(finish, 900); });
    if (status) o3.observe(status, { childList: true, subtree: true, characterData: true });
    setTimeout(finish, 12000);
  });
  o1.observe(results, { childList: true, subtree: true });
});
</script>
</body>"""
p.write_text(s.replace('</body>', driver.replace('__MODE__', mode), 1), encoding='utf-8')
PY
  FIXTURE_TALK_MODE="$MODE" python3 scripts/innovator-fixtures.py "$PORT" "$WORK" >/dev/null 2>&1 &
  SRV=$!
  sleep 1
  TITLE=$(timeout 60 google-chrome --headless=new --no-sandbox --disable-gpu \
    --virtual-time-budget=25000 --window-size=390,1200 --dump-dom \
    "http://127.0.0.1:$PORT/${PREFIX}innovator/" 2>/dev/null | grep -o "<title>[^<]*</title>" | head -1)
  kill "$SRV" 2>/dev/null
  rm -rf "$WORK"
  echo "$MODE :: $TITLE"
  LAST="$TITLE"
}

echo "== Chat, $LANG_CODE =="

drive ok
case "$LAST" in
  *"CITED:NONE"*) echo "FAIL: the answer cites nothing"; FAIL=1 ;;
  *"ANSWER:NONE"*) echo "FAIL: no answer arrived"; FAIL=1 ;;
esac
case "$LAST" in
  *"CHECKED:1"*) : ;;
  *) echo "FAIL: the record was not ticked before asking"; FAIL=1 ;;
esac
case "$LAST" in
  *"mango1"*|*"10.1000/mango1"*) : ;;
  *) echo "FAIL: the citation does not name the ticked record"; FAIL=1 ;;
esac

drive gate
case "$LAST" in
  *"ANSWER:NONE"*"Nothing has been sent"*) : ;;
  *) echo "FAIL: the page sent to the model before the disclosure was acknowledged"; FAIL=1 ;;
esac

drive no_model
case "$LAST" in
  *"ANSWER:NONE"*) : ;;
  *) echo "FAIL: an answer was shown although the model is not bound"; FAIL=1 ;;
esac
NO_MODEL_STATUS=$(printf '%s' "$LAST" | sed -n 's/.*|STATUS:\(.*\)|CHECKED.*/\1/p')
case "$NO_MODEL_STATUS" in
  "") echo "FAIL: the page said nothing when the model was not bound"; FAIL=1 ;;
esac

drive down
case "$LAST" in
  *"ANSWER:NONE"*) : ;;
  *) echo "FAIL: an answer was shown although the provider failed"; FAIL=1 ;;
esac
DOWN_STATUS=$(printf '%s' "$LAST" | sed -n 's/.*|STATUS:\(.*\)|CHECKED.*/\1/p')
case "$DOWN_STATUS" in
  "") echo "FAIL: the page said nothing when the provider failed"; FAIL=1 ;;
esac

if [ "$NO_MODEL_STATUS" = "$DOWN_STATUS" ]; then
  echo "FAIL: a missing model and a failed provider read as the same sentence"
  FAIL=1
fi

echo "not bound: $NO_MODEL_STATUS"
echo "provider down: $DOWN_STATUS"
[ "$FAIL" -eq 0 ] && echo "PASS: Chat answers with a citation, and says two different things when the model is missing and when the provider fails"
exit "$FAIL"
