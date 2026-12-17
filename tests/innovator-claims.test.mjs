import test from "node:test";
import assert from "node:assert/strict";
import {
  sanitizeFeatures, checkClaims, extractFeatures, draftInvention,
} from "../functions/_lib/innovator-claims.mjs";

// The brief the acceptance test is written against.
export const BRIEF = "A handheld device that cleans dust from rooftop solar panels without water. A battery-powered rotating soft brush on a rail clamps to the panel frame, and an electrostatic strip lifts fine dust before the brush passes, so panels in desert areas keep their output between rain-free months.";

const FEATURES = [
  { label: "Battery", quote: "battery-powered" },
  { label: "Rotating Brush", quote: "rotating soft brush" },
  { label: "Rail", quote: "on a rail" },
  { label: "Clamp", quote: "clamps to the panel frame" },
  { label: "Electrostatic Strip", quote: "electrostatic strip" },
  { label: "Panel Frame", quote: "panel frame" },
];

const GOOD_CLAIMS = [
  { number: 1, text: "An apparatus for cleaning a rooftop solar panel, comprising: a rail configured to clamp to a panel frame; a battery-powered rotating soft brush carried on the rail; and an electrostatic strip disposed on the rail ahead of the brush, wherein the electrostatic strip lifts fine dust from the panel before the rotating soft brush passes over it." },
  { number: 2, text: "The apparatus of claim 1, wherein the electrostatic strip is disposed between the panel and the rotating soft brush." },
  { number: 3, text: "The apparatus of claim 1, wherein the battery powers the rotating soft brush and the electrostatic strip." },
];

const json = (value) => JSON.stringify(value);

// A model stand-in: the first call lists features, claim calls answer from a
// queue, so a test can make the model invent a part or truncate a claim.
function fakeRun({ features = FEATURES, plausible = true, reason = "", claims = [GOOD_CLAIMS], repair = null } = {}) {
  const calls = [];
  const claimQueue = claims.slice();
  const run = async (model, messages) => {
    const user = messages.map((m) => m.content).join("\n");
    calls.push(user);
    if (user.includes("Fix exactly this")) {
      return json({ claims: repair || claimQueue[claimQueue.length - 1] });
    }
    if (user.includes("list the physical parts")) {
      return json({ plausible, reason, features });
    }
    const next = claimQueue.length > 1 ? claimQueue.shift() : claimQueue[0];
    return json({ claims: next });
  };
  return { run, calls };
}

test("keeps only features whose quote is really in the brief", () => {
  const parsed = {
    features: [
      ...FEATURES,
      { label: "Suction Fan", quote: "suction fan" },
      { label: "Rail", quote: "on a rail" },
    ],
  };
  const kept = sanitizeFeatures(parsed, BRIEF);
  assert.equal(kept.length, 6);
  assert.ok(!kept.some((f) => f.label === "Suction Fan"));
  assert.equal(kept.filter((f) => f.label === "Rail").length, 1);
});

test("acceptance brief: the claims name every part and invent nothing", async () => {
  const { run } = fakeRun();
  const result = await draftInvention(run, BRIEF);
  assert.equal(result.status, "ok");
  const text = result.claims.map((c) => c.text).join(" ").toLowerCase();
  for (const part of ["rail", "clamp", "electrostatic strip", "rotating soft brush", "battery"]) {
    assert.ok(text.includes(part), "claim set is missing " + part);
  }
  assert.ok(!text.includes("blade"), "claim set invented a blade");
  assert.deepEqual(result.checks.missing, []);
  assert.deepEqual(result.checks.unsourced, []);
});

test("a claimed part the brief never names is reported, not kept", () => {
  const withBlade = [
    { number: 1, text: "An apparatus for cleaning a rooftop solar panel, comprising: a rail configured to clamp to a panel frame; a first blade mounted on the rail; and a battery-powered rotating soft brush on the rail." },
  ];
  const checks = checkClaims(BRIEF, FEATURES.map((f, i) => ({ id: "f" + (i + 1), ...f })), withBlade);
  assert.equal(checks.ok, false);
  assert.deepEqual(checks.unsourced, ["blade"]);
  assert.ok(checks.missing.includes("Electrostatic Strip"));
});

test("one repair round fixes invented parts and missing ones", async () => {
  const bad = [{ number: 1, text: "An apparatus for cleaning a rooftop solar panel, comprising: a rail configured to clamp to a panel frame; a first blade mounted on the rail; and a battery-powered rotating soft brush on the rail." }];
  const { run, calls } = fakeRun({ claims: [bad], repair: GOOD_CLAIMS });
  const result = await draftInvention(run, BRIEF);
  assert.equal(result.status, "ok");
  assert.equal(result.rounds, 2);
  assert.ok(calls.some((c) => c.includes("blade")));
  assert.ok(!result.claims.map((c) => c.text).join(" ").toLowerCase().includes("blade"));
});

test("when the model will not fix it, the result says so instead of passing", async () => {
  const bad = [{ number: 1, text: "An apparatus comprising a rail, a first blade mounted on the rail, and a battery-powered rotating soft brush on the rail." }];
  const { run } = fakeRun({ claims: [bad], repair: bad });
  const result = await draftInvention(run, BRIEF);
  assert.equal(result.status, "unchecked");
  assert.ok(result.checks.unsourced.includes("blade"));
  assert.match(result.reason, /did not pass the checks/);
});

test("a cut-off claim is flagged as incomplete", () => {
  const claims = [{ number: 1, text: "An apparatus comprising a rail configured to clamp to a panel frame and a battery-powered rotating soft brush on the rail and an electrostatic strip that lifts" }];
  const checks = checkClaims(BRIEF, FEATURES.map((f, i) => ({ id: "f" + (i + 1), ...f })), claims);
  assert.deepEqual(checks.truncated, [1]);
  assert.equal(checks.ok, false);
});

test("gibberish is refused instead of written up as prose", async () => {
  const { run } = fakeRun({ features: [], plausible: false, reason: "The text is not a description of a device." });
  const result = await draftInvention(run, "asdkj qwoieu lorem ipsum dolor sit amet consectetur");
  assert.equal(result.status, "refused");
  assert.match(result.reason, /not a description of a device/);
  assert.equal(result.claims.length, 0);
});

test("a brief with one named part is refused", async () => {
  const { run } = fakeRun({ features: [{ label: "Rail", quote: "on a rail" }] });
  const result = await draftInvention(run, "A rail on a rail.");
  assert.equal(result.status, "refused");
  assert.match(result.reason, /at least two parts/);
});

test("extractFeatures drops a quote the model made up", async () => {
  const { run } = fakeRun({ features: [...FEATURES, { label: "Solar Tracker", quote: "solar tracker motor" }] });
  const result = await extractFeatures(run, BRIEF);
  assert.equal(result.status, "ok");
  assert.ok(!result.features.some((f) => f.label === "Solar Tracker"));
});
