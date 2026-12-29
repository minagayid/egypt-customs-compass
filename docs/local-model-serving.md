# Serving a model we run ourselves

The Innovator chain has always been other people's doors: Groq's hundred requests a day, the Workers
AI binding's ten thousand neurons, OpenRouter's free day. When all three are spent the page goes dark
until midnight, which is what happened on 26 December.

A machine of our own has no daily cap and no key to run out. This provider puts it in the same chain,
first when it is configured, and leaves everything exactly as it was when it is not.

## What it costs and what it needs
Nothing per request. It needs a machine with enough memory for the model and a llama.cpp server:
a 4B at Q4_K_M is about 2.5 GB on disk and 3.5 to 4.5 GB resident. The lane's own sandbox (1 vCPU,
1.9 GiB) cannot serve it; that is a measurement, not a guess.

## Start the server
```
llama-server -m qwen3-4b-lora.Q4_K_M.gguf --host 127.0.0.1 --port 8080 -c 8192
```
With the adapter applied at load time, when it has been converted to GGUF:
```
llama-server -m qwen3-4b.Q4_K_M.gguf --lora qwen3-4b-lora.gguf --host 127.0.0.1 --port 8080 -c 8192
```

## Point the deployment at it
| variable | meaning |
| --- | --- |
| `LOCAL_MODEL_URL` | base URL of the server, e.g. `http://127.0.0.1:8080`. Unset means the provider does not exist and the chain is unchanged. |
| `LOCAL_MODEL_ID` | the model id the server reports; defaults to `qwen3-4b-lora`. |
| `LOCAL_MODEL_API_KEY` | only if the server was started with a key. No key is sent otherwise. |

The base may be given as `host:port`, with a trailing slash, or ending in `/v1`; the endpoint is always
`/v1/chat/completions`.

## What a person sees
Nothing new to click. `/api/innovator/talk` and the concept step call `runChain`, which now tries the
local door first. A dead local server is a fallback, not a wall: the chain moves to the next provider
and records the failure in `attempts`, so a page can still answer.

## How to prove it, once a deploy is allowed
1. Start the server, set `LOCAL_MODEL_URL`, deploy the branch.
2. Open the Innovator talk page, ask a question, and read the answer on the page.
3. Read the served response's `provider` and `model` fields: they must say `local` and the model id,
   not a vendor. That is the proof; a curl from a box proves only that the box can reach the server.
