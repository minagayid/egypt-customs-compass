/**
 * Patent draft endpoint for the Atlas Workbench Innovator page.
 *
 * Copied unchanged in behaviour from the Innovator repo's proven Function, so the page
 * calls its own origin instead of another project's domain.
 *
 * Proxies the published patent adapter, which serves anonymously on CPU at
 * minagayid/innovator-patent-adapter-sandbox. The Space is a Gradio app, so this calls its
 * call API: POST /gradio_api/call/draft to start, then GET /gradio_api/call/draft/<id> to read
 * the result off the event stream. The Space owns its own root path, so there is no
 * /v1/chat/completions to hit.
 *
 * Cold start is real: a sleeping Space answers 503 or with an HTML wake-up page. That is
 * reported as state "waking" with a Retry-After, never as an empty draft.
 */

const SPACE = "https://minagayid-innovator-patent-adapter-sandbox.hf.space";
const FN = "draft";
const START_TIMEOUT_MS = 25000;
const RESULT_TIMEOUT_MS = 90000;

const json = (body, status, extraHeaders) =>
  new Response(JSON.stringify(body), {
    status,
    headers: Object.assign(
      { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
      extraHeaders || {},
    ),
  });

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

async function fetchWithTimeout(url, init, ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, Object.assign({}, init, { signal: controller.signal }));
  } finally {
    clearTimeout(timer);
  }
}

/** Read the last `data: [...]` payload from a Gradio SSE stream. */
function lastDataFrame(text) {
  const lines = text.split("\n");
  let payload = null;
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("data:")) continue;
    const raw = trimmed.slice(5).trim();
    if (!raw) continue;
    try {
      payload = JSON.parse(raw);
    } catch {
      /* keep the previous good frame */
    }
  }
  return payload;
}

export const onRequestPost = async ({ request }) => {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "body must be JSON" }, 400);
  }
  const brief = typeof body?.brief === "string" ? body.brief.trim() : "";
  if (!brief) return json({ error: "a brief is required" }, 400);
  if (brief.length > 4000) return json({ error: "brief is too long (4000 characters max)" }, 400);
  // The adapter was trained on English patent text only. Refuse other scripts instead of
  // returning fluent-looking nonsense.
  if (/[\u0590-\u05FF\u0600-\u06FF\u0750-\u077F\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF]/.test(brief)) {
    return json({
      error: "the model was trained on English patents only; describe the invention in English",
      state: "unsupported_language",
    }, 400);
  }
  const maxTokens = clamp(Number(body?.max_new_tokens) || 48, 8, 96);
  const started = Date.now();

  let startRes;
  try {
    startRes = await fetchWithTimeout(
      `${SPACE}/gradio_api/call/${FN}`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ data: [brief, maxTokens] }),
      },
      START_TIMEOUT_MS,
    );
  } catch (err) {
    return json(
      { state: "waking", message: "The patent model is starting up. Try again in a few seconds.", retry_after_seconds: 10 },
      503,
      { "retry-after": "10" },
    );
  }

  if (startRes.status === 503 || startRes.status === 502) {
    return json(
      { state: "waking", message: "The patent model is waking up. Try again in a few seconds.", retry_after_seconds: 15 },
      503,
      { "retry-after": "15" },
    );
  }
  if (!startRes.ok) {
    return json({ error: `model service returned ${startRes.status}`, state: "unavailable" }, 502);
  }

  let eventId = null;
  const startText = await startRes.text();
  try {
    eventId = JSON.parse(startText).event_id || null;
  } catch {
    eventId = null;
  }
  if (!eventId) {
    // A sleeping Space answers with its wake-up page rather than JSON.
    return json(
      { state: "waking", message: "The patent model is waking up. Try again in a few seconds.", retry_after_seconds: 15 },
      503,
      { "retry-after": "15" },
    );
  }

  let streamText;
  try {
    const res = await fetchWithTimeout(
      `${SPACE}/gradio_api/call/${FN}/${eventId}`,
      { headers: { accept: "text/event-stream" } },
      RESULT_TIMEOUT_MS,
    );
    if (!res.ok) {
      return json({ error: `model stream returned ${res.status}`, state: "unavailable" }, 502);
    }
    streamText = await res.text();
  } catch {
    return json(
      { error: "the model did not answer in time", state: "timeout", retry_after_seconds: 20 },
      504,
      { "retry-after": "20" },
    );
  }

  if (streamText.includes("event: error")) {
    const errFrame = lastDataFrame(streamText);
    return json(
      { state: "waking", message: "The patent model is starting up. Try again in a few seconds.", detail: errFrame, retry_after_seconds: 15 },
      503,
      { "retry-after": "15" },
    );
  }

  const frame = lastDataFrame(streamText);
  if (!Array.isArray(frame) || typeof frame[0] !== "string" || !frame[0].trim()) {
    return json({ error: "the model returned no draft", state: "empty" }, 502);
  }

  return json({
    draft: frame[0].trim(),
    serving: typeof frame[2] === "string" ? frame[2] : "unknown",
    space_timing: typeof frame[1] === "string" ? frame[1] : null,
    seconds: Math.round((Date.now() - started) / 100) / 10,
    model_endpoint: SPACE,
  }, 200);
};

export const onRequestGet = async () =>
  json({ error: "POST a JSON body with a brief to get a draft" }, 405, { allow: "POST" });
