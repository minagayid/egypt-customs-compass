import test from "node:test";
import assert from "node:assert/strict";
import { onRequestPost } from "../functions/api/innovator/draft.js";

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

// Workers AI answers through the binding as {response: ...}, and a model
// answering in JSON hands back an already-parsed object there.
function env(runResult) {
  return { AI: { run: async () => runResult } };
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

test("the endpoint reads the binding envelope, not the envelope itself", async () => {
  let call = 0;
  const environment = {
    AI: {
      run: async () => {
        call += 1;
        if (call === 1) return { response: { plausible: true, features: FEATURES } };
        return { response: { claims: CLAIMS } };
      },
    },
  };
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

test("no binding means no claims, said plainly", async () => {
  const res = await post({ brief: BRIEF }, {});
  const body = await res.json();
  assert.equal(res.status, 503);
  assert.equal(body.error, "ai_not_configured");
});

test("a brief that is too short is refused before any model call", async () => {
  let called = false;
  const res = await post({ brief: "a thing" }, { AI: { run: async () => { called = true; return {}; } } });
  const body = await res.json();
  assert.equal(res.status, 400);
  assert.equal(body.error, "brief_too_short");
  assert.equal(called, false);
});

// ---- the two endpoints the page uses -------------------------------

import { onRequestPost as readFeatures } from "../functions/api/innovator/features.js";
import { onRequestPost as writeClaims } from "../functions/api/innovator/claims.js";

const postTo = (handler, body, environment) =>
  handler({
    request: new Request("https://example.test/api/innovator/x", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
    env: environment,
  });

test("reading the parts returns the list the page shows, or a reason", async () => {
  const good = await postTo(readFeatures, { brief: BRIEF }, { AI: { run: async () => ({ response: { plausible: true, features: FEATURES } }) } });
  const body = await good.json();
  assert.equal(body.status, "ok");
  assert.equal(body.features.length, 5);

  const refused = await postTo(readFeatures, { brief: BRIEF }, { AI: { run: async () => ({ response: { plausible: false, reason: "That is a business plan, not a device.", features: [] } }) } });
  const refusedBody = await refused.json();
  assert.equal(refusedBody.status, "refused");
  assert.match(refusedBody.reason, /business plan/);

  const noBinding = await postTo(readFeatures, { brief: BRIEF }, {});
  assert.equal(noBinding.status, 503);
});

test("claims come from the edited list, and a one-part list is refused", async () => {
  const environment = { AI: { run: async () => ({ response: { claims: CLAIMS } }) } };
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
