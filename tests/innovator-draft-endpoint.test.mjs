import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { onRequestPost } from "../functions/api/innovator/draft.js";
import { onRequestPost as readFeatures } from "../functions/api/innovator/features.js";
import { onRequestPost as writeClaims } from "../functions/api/innovator/claims.js";

const BRIEF = "A handheld device that cleans dust from rooftop solar panels without water. A battery-powered rotating soft brush on a rail clamps to the panel frame, and an electrostatic strip lifts fine dust before the brush passes, so panels in desert areas keep their output between rain-free months.";
const FEATURES = [
  { label: "battery", quote: "battery-powered" },
  { label: "rotating soft brush", quote: "rotating soft brush" },
  { label: "rail", quote: "on a rail" },
  { label: "clamp", quote: "clamps to the panel frame" },
  { label: "electrostatic strip", quote: "electrostatic strip" },
];
const CLAIMS = [
  { number: 1, text: "A handheld device for cleaning dust from rooftop solar panels, comprising a battery, a rotating soft brush, a rail, an electrostatic strip, and means for clamping to a panel frame." },
  { number: 2, text: "The handheld device of claim 1, wherein the rotating soft brush is mounted on the rail." },
  { number: 3, text: "The handheld device of claim 2, wherein the electrostatic strip is positioned to lift fine dust before the rotating soft brush passes." },
];

const KEY = "gsk_test_only_not_a_real_key_0123456789";
const realFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = realFetch;
});

// The provider answers an OpenAI-compatible chat completion: the model's text
// (or the JSON object it answered with) sits in choices[0].message.content.
function answering(contents) {
  let call = 0;
  globalThis.fetch = async () => {
    const content = contents[Math.min(call, contents.length - 1)];
    call += 1;
    const text = typeof content === "string" ? content : JSON.stringify(content);
    return new Response(JSON.stringify({ choices: [{ message: { content: text } }] }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };
  return { GROQ_API_KEY: KEY };
}

function refusing(status, headers) {
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ error: { message: "the provider said no" } }), {
      status,
      headers: Object.assign({ "content-type": "application/json" }, headers || {}),
    });
  return { GROQ_API_KEY: KEY };
}

const post = (body, environment) =>
  onRequestPost({
    request: new Request("https://example.test/api/innovator/draft", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
    env: environment,
  });

const postTo = (handler, body, environment) =>
  handler({
    request: new Request("https://example.test/api/innovator/x", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
    env: environment,
  });

test("the endpoint reads the model's answer, not the transport envelope", async () => {
  const environment = answering([
    { plausible: true, features: FEATURES },
    { claims: CLAIMS },
  ]);
  const res = await post({ brief: BRIEF }, environment);
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.status, "ok");
  const text = body.claims.map((c) => c.text).join(" ").toLowerCase();
  for (const part of ["rail", "clamp", "electrostatic strip", "rotating soft brush", "battery"]) {
    assert.ok(text.includes(part), "missing " + part);
  }
  assert.ok(!text.includes("blade"));
});

test("no key means no claims, said plainly", async () => {
  const res = await post({ brief: BRIEF }, {});
  const body = await res.json();
  assert.equal(res.status, 503);
  assert.equal(body.error, "ai_not_configured");
});

test("a brief that is too short is refused before any model call", async () => {
  let called = false;
  globalThis.fetch = async () => {
    called = true;
    return new Response("{}", { status: 200 });
  };
  const res = await post({ brief: "a thing" }, { GROQ_API_KEY: KEY });
  const body = await res.json();
  assert.equal(res.status, 400);
  assert.equal(body.error, "brief_too_short");
  assert.equal(called, false);
});

test("reading the parts returns the list the page shows, or a reason", async () => {
  const good = await postTo(
    readFeatures,
    { brief: BRIEF },
    answering([{ plausible: true, features: FEATURES }]),
  );
  const body = await good.json();
  assert.equal(body.status, "ok");
  assert.equal(body.features.length, 5);

  const refused = await postTo(
    readFeatures,
    { brief: BRIEF },
    answering([{ plausible: false, reason: "That is a business plan, not a device.", features: [] }]),
  );
  const refusedBody = await refused.json();
  assert.equal(refusedBody.status, "refused");
  assert.match(refusedBody.reason, /business plan/);

  const noKey = await postTo(readFeatures, { brief: BRIEF }, {});
  assert.equal(noKey.status, 503);
});

test("claims come from the edited list, and a one-part list is refused", async () => {
  const environment = answering([{ claims: CLAIMS }]);
  const res = await postTo(writeClaims, { brief: BRIEF, features: FEATURES }, environment);
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.status, "ok");
  assert.equal(body.claims.length, 3);

  const one = await postTo(writeClaims, { brief: BRIEF, features: [{ label: "rail" }] }, environment);
  const oneBody = await one.json();
  assert.equal(oneBody.status, "refused");
  assert.match(oneBody.reason, /at least two named parts/);
});

test("the day's allowance running out is said plainly and reads nothing", async () => {
  const res = await postTo(
    readFeatures,
    { brief: BRIEF },
    refusing(429, { "x-ratelimit-remaining-requests": "0", "retry-after": "600" }),
  );
  const body = await res.json();
  assert.equal(res.status, 429);
  assert.equal(body.error, "quota_exhausted");
  assert.match(body.message, /00:00 UTC/);
  assert.match(body.message, /no parts were read/);
});

test("a per-minute limit is not mistaken for the day's allowance", async () => {
  const res = await postTo(
    readFeatures,
    { brief: BRIEF },
    refusing(429, { "x-ratelimit-remaining-requests": "42", "retry-after": "12" }),
  );
  const body = await res.json();
  assert.equal(res.status, 429);
  assert.equal(body.error, "rate_limited");
  assert.match(body.message, /Wait a few seconds/);
});

test("a refused key fails closed with the provider named", async () => {
  const res = await postTo(writeClaims, { brief: BRIEF, features: FEATURES }, refusing(401));
  const body = await res.json();
  assert.equal(res.status, 502);
  assert.equal(body.error, "provider_refused");
  assert.match(body.message, /no claims were written/);
});

test("a broken provider call fails closed and keeps the detail", async () => {
  const res = await post({ brief: BRIEF }, refusing(500));
  const body = await res.json();
  assert.equal(res.status, 502);
  assert.equal(body.error, "model_failed");
  assert.ok(body.detail.includes("500"));
});
