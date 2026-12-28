# The protocol a model answer has to be in, for HomzDoctor

A model in this project does not answer in prose and does not answer in free-form JSON. It answers in
exactly one call, and the call goes through `lib/homz/tool-call.mjs` before anything runs. This page is
the contract the model is given; the executor is the same contract enforced in code, and a test
(`tests/homz-tool-protocol.test.mjs`) fails if the two drift apart.

## The shape

One JSON object, nothing before it and nothing after it, with exactly two keys:

```json
{"name": "<tool>", "arguments": { "<argument>": "<value>" }}
```

Anything else is refused rather than repaired: prose around the object, an array of two calls, a
`tool` key instead of `name`, arguments as a JSON string inside a string. Each of those has a named
refusal (`not-a-call`) and a test.

## The tools

```json
{
  "screen_symptoms": ["text"],
  "read_lab_panel": ["lines"],
  "check_otc": ["name"]
}
```

- `screen_symptoms` takes `text`: one string, the person's own words, up to 2,000 characters. It runs
  the fixed red-flag floor and returns the floor's answer, `{ level, matches, screened, reason,
  languages, screened_at }`.
- `read_lab_panel` takes `lines`: a list of result lines, or one string with newlines. Up to 40 lines.
  It returns the parsed rows and does not interpret them.

- `check_otc` takes `name`: one medicine name, up to 120 characters, and returns
  `{ status, entry, reason }` from the over-the-counter list. That list is empty, so every name comes
  back `unknown` and is withheld. The model can ask whether a medicine may be named; it cannot make
  the answer yes.

There is no fourth tool and no argument beyond these. The registry is closed and tested that way.

## What is a difference of spelling, and what is a difference of meaning

Folded, because the same call written differently is the same call:

- Unicode NFC, whitespace collapsed, ends trimmed. Case is kept in free text.
- Lab units written any of the ways a sheet writes them: `mg/dl`, `mgdl` → `mg/dL`; `g/dl` → `g/dL`;
  `mmol/l` → `mmol/L`; `meq/l` → `mEq/L`; `ug/l`, `µg/l`, `mcg/l` → `µg/L`; `ng/ml` → `ng/mL`;
  `/ul`, `/µl`, `/mcl` → `/µL`; `iu/l` → `IU/L`.
- A panel given as one string with newlines or as a list of lines. Same panel, same result, tested.

Refused by name, because it is a different call:

| refused | when | example |
| --- | --- | --- |
| `not-a-call` | not exactly one JSON object with exactly `name` and `arguments` | `Sure: {...}` |
| `unknown-tool` | a tool the policy does not list | `write_prescription` |
| `unknown-argument` | an argument the policy does not name, including `level`, `urgency`, `severity`, `screened` | `{"text": "...", "level": "routine"}` |
| `missing-argument` | a required argument absent. It is never filled in | `{}` |
| `bad-argument` | present but unreadable: empty, not text, too long, too many lines | `{"text": "   "}` |
| `tool-failed` | the tool threw. The error text is returned, not swallowed | — |

A refusal never reaches the tool. That is tested with a counting stub: four refusal shapes, zero calls.

## The rule this exists to hold

The floor decides urgency and may only be raised, never lowered, and the model explains rather than
decides. The executor enforces that structurally rather than by asking the model to behave: it has no
path that produces a level, and any argument named like one is refused, so a model cannot set or lower
a level by sending it. The screening tool returns the floor's own object unchanged.

A sentence the floor cannot read comes back `screened: false` with a `null` level, never `routine`.
That distinction is the difference between "cannot say" and "said it is fine".

## What this protocol does not do

It holds no model, makes no request, stores nothing, and decides nothing clinical. It is the pipe
between an answer and two local functions. Whether a model's call is the *right* call is not something
this contract can check, and no test here claims it can.
