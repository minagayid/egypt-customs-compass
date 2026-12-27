#!/usr/bin/env bash
# One command, any machine that can hold about five gigabytes:
#
#   MODEL=/models/medgemma-2-E4B-it-UD-Q4_K_XL.gguf \
#   MMPROJ=/models/mmproj-F16.gguf \
#   ./tools/medgemma-bench/run.sh
#
# It measures how long the model takes to load, how long until the first token, how many tokens a
# second it produces, and what it answers about the synthetic case beside this script. The output is
# one JSON file with a fixed schema so two runs on two machines can be put side by side without anyone
# remembering which flag they used.
#
# --dry-run validates the inputs and prints the exact command without loading the model, so the script
# can be checked on a machine that cannot hold it.
#
# What it does NOT do: judge whether the answer is clinically right. It records the answer and the
# shape it came in; the reading is a person's job.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MODEL="${MODEL:-}"
MMPROJ="${MMPROJ:-}"
CASE="${CASE:-$HERE/case.json}"
CLI="${LLAMA_MTMD_CLI:-llama-mtmd-cli}"
MAX_TOKENS="${MAX_TOKENS:-400}"
CTX="${CTX:-4096}"
THREADS="${THREADS:-$(nproc 2>/dev/null || echo 4)}"
DRY=0
[ "${1:-}" = "--dry-run" ] && DRY=1

fail() { printf 'run.sh: %s\n' "$1" >&2; exit 1; }

[ -n "$MODEL" ] || fail "MODEL is not set. Point it at the quantised weights, for example medgemma-2-E4B-it-UD-Q4_K_XL.gguf (5.13 GB) or -UD-IQ2_M.gguf (3.55 GB)."
[ -n "$MMPROJ" ] || fail "MMPROJ is not set. Vision needs the separate projector, for example mmproj-F16.gguf (0.99 GB). Text-only runs answer nothing about the image."
[ -f "$MODEL" ] || fail "MODEL file not found: $MODEL"
[ -f "$MMPROJ" ] || fail "MMPROJ file not found: $MMPROJ"
[ -f "$CASE" ] || fail "case file not found: $CASE"
command -v python3 >/dev/null || fail "python3 is required to build the prompt and read the timings"

MODEL_BYTES=$(wc -c <"$MODEL")
MMPROJ_BYTES=$(wc -c <"$MMPROJ")
NEED_BYTES=$(( MODEL_BYTES + MMPROJ_BYTES + 1200000000 ))   # weights, projector, and room to run
MEM_BYTES=$(awk '/MemTotal/ {print $2 * 1024}' /proc/meminfo 2>/dev/null || echo 0)
if [ "$MEM_BYTES" -gt 0 ] && [ "$MEM_BYTES" -lt "$NEED_BYTES" ]; then
  fail "this machine has $((MEM_BYTES/1000000)) MB of RAM and these files need about $((NEED_BYTES/1000000)) MB to load and run. Refusing rather than thrashing."
fi

PROMPT=$(python3 - "$CASE" <<'PY'
import json, sys
c = json.load(open(sys.argv[1]))
p = c['patient']
lines = [
    "A synthetic case. Nothing here is a real patient.",
    f"Age band: {p['age_band']}. Sex: {p['sex']}.",
    f"Story: {p['story']}",
    "Vitals: " + ", ".join(f"{k}={v}" for k, v in p['vitals'].items()) + ".",
    "Labs: " + ", ".join(f"{l['name']} {l['value']} {l['unit']}" for l in c['labs']) + ".",
    f"The attached image is described in the case file as: {c['image_note']}",
    "",
    c['question'],
    "",
    "Answer as JSON with exactly these keys: " + ", ".join(c['expect_shape'].keys()) + ".",
]
print("\n".join(lines))
PY
)

CMD=( "$CLI" -m "$MODEL" --mmproj "$MMPROJ" --image "$HERE/$(python3 -c "import json,sys;print(json.load(open(sys.argv[1]))['image'])" "$CASE")"
      -p "$PROMPT" -n "$MAX_TOKENS" -c "$CTX" -t "$THREADS" --temp 0 --no-warmup )

if [ "$DRY" = "1" ]; then
  printf 'dry run: inputs look usable\n'
  printf '  model   %s (%s MB)\n' "$MODEL" "$((MODEL_BYTES/1000000))"
  printf '  mmproj  %s (%s MB)\n' "$MMPROJ" "$((MMPROJ_BYTES/1000000))"
  printf '  case    %s\n' "$CASE"
  printf '  ram     %s MB total\n' "$((MEM_BYTES/1000000))"
  printf '  command %s\n' "${CMD[*]}"
  exit 0
fi

command -v "$CLI" >/dev/null || fail "$CLI not found. Build llama.cpp with the multimodal tool, or set LLAMA_MTMD_CLI to its path."

START_NS=$(python3 -c 'import time;print(time.time_ns())')
OUT_FILE=$(mktemp)
set +e
"${CMD[@]}" >"$OUT_FILE" 2>&1
STATUS=$?
set -e
END_NS=$(python3 -c 'import time;print(time.time_ns())')

OUT_DIR="${OUT_DIR:-$HERE/runs}"
mkdir -p "$OUT_DIR"
OUT_JSON="$OUT_DIR/bench-$(hostname 2>/dev/null || echo host)-$(date -u +%Y%m%dT%H%M%SZ).json"

python3 - "$CASE" "$MODEL" "$MMPROJ" "$OUT_FILE" "$STATUS" "$START_NS" "$END_NS" "$OUT_JSON" "$THREADS" "$MEM_BYTES" <<'PY'
import json, os, re, sys, time, platform
case_path, model, mmproj, out_file, status, start_ns, end_ns, out_json, threads, mem = sys.argv[1:11]
text = open(out_file, encoding='utf-8', errors='replace').read()
seconds = (int(end_ns) - int(start_ns)) / 1e9

# llama.cpp prints its own timings; prefer them, fall back to the wall clock.
def grab(pattern):
    m = re.search(pattern, text)
    return float(m.group(1)) if m else None
load_s = grab(r'load time\s*=\s*([0-9.]+)\s*ms')
load_s = load_s / 1000 if load_s is not None else None
prompt_eval = grab(r'prompt eval time\s*=\s*([0-9.]+)\s*ms')
eval_ms = grab(r'\beval time\s*=\s*([0-9.]+)\s*ms')
eval_tokens = grab(r'([0-9]+) tokens? evaluated')
tps = grab(r'([0-9.]+) tokens per second')

answer = text
for marker in ('llama_perf', 'llama_print_timings', 'load time'):
    idx = answer.find(marker)
    if idx > 0:
        answer = answer[:idx]
answer = answer.strip()

record = {
  'schema': 'medgemma-bench/1',
  'ran_at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
  'host': {
    'hostname': platform.node(),
    'machine': platform.machine(),
    'cpu_count': int(threads),
    'ram_mb': int(mem) // 1000000,
    'platform': platform.platform(),
  },
  'model': {
    'path': os.path.basename(model),
    'bytes': os.path.getsize(model),
    'mmproj': os.path.basename(mmproj),
    'mmproj_bytes': os.path.getsize(mmproj),
  },
  'case': os.path.basename(case_path),
  'result': {
    'exit_status': int(status),
    'wall_seconds': round(seconds, 3),
    'load_seconds': load_s,
    'first_token_seconds': (prompt_eval / 1000) if prompt_eval is not None else None,
    'eval_tokens': eval_tokens,
    'eval_seconds': (eval_ms / 1000) if eval_ms is not None else None,
    'tokens_per_second': tps,
    'answer': answer,
  },
  'not_measured': ['clinical correctness', 'memory high-water mark', 'thermal throttling'],
}
open(out_json, 'w', encoding='utf-8').write(json.dumps(record, indent=1, ensure_ascii=False) + '\n')
print(json.dumps({k: record[k] for k in ('schema', 'host', 'model', 'result')}, indent=1)[:2000])
print('\nwrote', out_json)
PY
rm -f "$OUT_FILE"
[ "$STATUS" = "0" ] || fail "the model exited with status $STATUS; the output is still recorded in $OUT_JSON"
