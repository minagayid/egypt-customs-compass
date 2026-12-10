import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { startServer } from "../server/main.mjs";
import { openStore } from "../server/store.mjs";

test("pilot enforces ownership and roles across a persisted shipment and settlement", async t => {
  const directory = await mkdtemp(join(tmpdir(), "compass-"));
  const dbPath = join(directory, "pilot.sqlite");
  const store = openStore(dbPath);
  const password = "synthetic-test-passphrase";
  for (const [username, role] of [
    ["trader-a", "trader"], ["trader-b", "trader"], ["examiner-a", "examiner"],
    ["examiner-b", "examiner"], ["ministry", "ministry"],
  ]) store.addAccount(username, username, role, password);
  store.close();
  const server = startServer({ dbPath, port: 0 });
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(directory, { recursive: true, force: true });
  });
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  const request = async (path, cookie, body) => {
    const headers = cookie ? { cookie } : {};
    const options = { headers };
    if (body !== undefined) {
      options.method = "POST";
      options.body = JSON.stringify(body);
      headers["Content-Type"] = "application/json";
      headers["X-Compass-Request"] = "1";
    }
    const response = await fetch(base + path, options);
    return { status: response.status, payload: await response.json(), headers: response.headers };
  };
  const login = async username => {
    const result = await request("/api/login", "", { username, password });
    assert.equal(result.status, 200);
    const raw = result.headers.get("set-cookie");
    assert.match(raw, /HttpOnly; SameSite=Strict/);
    return raw.split(";")[0];
  };

  const trader = await login("trader-a");
  const otherTrader = await login("trader-b");
  const examiner = await login("examiner-a");
  const otherExaminer = await login("examiner-b");
  const ministry = await login("ministry");
  const route = "/api/declarations";
  assert.equal((await request(route)).status, 401);
  const input = { product: "Fixture only", origin: "Egypt", value: "100", direction: "import", quantity: 2 };
  assert.equal((await request(route, ministry, input)).status, 403);
  const { status, payload } = await request(route, trader, input);
  assert.equal(status, 201);
  assert.equal(payload.row.examinerName, "examiner-a");
  assert.equal((await request(route, otherTrader)).payload.rows.length, 0);
  assert.equal((await request(route, otherExaminer)).payload.rows.length, 0);
  assert.equal((await request(route, examiner)).payload.rows[0].id, payload.row.id);
  assert.equal((await request(route, ministry)).payload.rows[0].product, undefined);

  const action = `${route}/${payload.row.id}/actions`;
  assert.equal((await request(action, otherExaminer, { action: "approve" })).status, 404);
  assert.equal((await request(action, trader, { action: "pay" })).status, 422);
  assert.equal((await request(action, examiner, { action: "request_changes", note: "Need specs" })).payload.row.status, "changes_requested");
  assert.equal((await request(action, trader, { action: "resubmit", input: { product: "Fixture with specs" } })).payload.row.status, "pending_review");
  assert.equal((await request(action, examiner, { action: "approve", note: "Demo assessment", manualTotal: "20.05" })).payload.row.status, "awaiting_payment");
  const payments = await Promise.all([request(action, trader, { action: "pay" }), request(action, trader, { action: "pay" })]);
  assert.deepEqual(payments.map(result => result.status).sort(), [200, 422]);
  assert.equal(payments.find(result => result.status === 200).payload.row.payment.amount, 20.05);
  assert.equal((await request(action, examiner, { action: "release" })).payload.row.status, "released");

  const reopened = openStore(dbPath);
  try {
    assert.equal(reopened.list(reopened.account(trader.split("=")[1]))[0].status, "released");
  } finally {
    reopened.close();
  }
  assert.equal((await request("/api/intake", trader, { url: "https://unsupported.example/product" })).status, 422);
  assert.equal((await request("/api/logout", trader, {})).status, 200);
  assert.equal((await request(route, trader)).status, 401);
});
