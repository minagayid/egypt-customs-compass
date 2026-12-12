import { randomBytes, scryptSync, timingSafeEqual, createHash, randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import "../site/workflow.js";
import { readFileSync } from "node:fs";

const workflow = globalThis.CustomsWorkflow;
const tariffs = JSON.parse(readFileSync(new URL("../data/demo-tariffs.json", import.meta.url), "utf8"));
const digest = value => createHash("sha256").update(value).digest("hex");
const roles = new Set(["trader", "examiner", "ministry"]);

export class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function openStore(path) {
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 3000;
    CREATE TABLE IF NOT EXISTS compass_accounts (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('trader','examiner','ministry')),
      salt TEXT NOT NULL,
      password_hash TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS compass_sessions (
      token_hash TEXT PRIMARY KEY,
      account_id TEXT NOT NULL REFERENCES compass_accounts(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS compass_declarations (
      id TEXT PRIMARY KEY,
      trader_id TEXT NOT NULL REFERENCES compass_accounts(id),
      examiner_id TEXT REFERENCES compass_accounts(id),
      state TEXT NOT NULL CHECK (json_valid(state))
    ) STRICT;
    CREATE INDEX IF NOT EXISTS compass_trader_idx ON compass_declarations(trader_id);
    CREATE INDEX IF NOT EXISTS compass_examiner_idx ON compass_declarations(examiner_id);
  `);

  function transaction(callback) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = callback();
      db.exec("COMMIT");
      return result;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }

  function addAccount(username, name, role, password) {
    if (!/^[a-z0-9][a-z0-9_.-]{2,63}$/.test(username) || !name?.trim() || name.length > 100 ||
        !roles.has(role) || password.length < 12 || password.length > 128) {
      throw new Error("Use a lowercase username (3–64 characters), a role, a display name and a 12–128 character password.");
    }
    const salt = randomBytes(16).toString("hex");
    const hash = scryptSync(password, salt, 64).toString("hex");
    db.prepare("INSERT INTO compass_accounts VALUES (?, ?, ?, ?, ?, ?)")
      .run(randomUUID(), username, name.trim(), role, salt, hash);
  }

  function authenticate(username, password) {
    if (typeof username !== "string" || typeof password !== "string" || username.length > 64 || password.length > 128) return null;
    const entry = db.prepare("SELECT * FROM compass_accounts WHERE username = ?").get(username.trim().toLowerCase());
    const derived = scryptSync(password, entry?.salt ?? "compass-invalid-account", 64);
    if (!entry || !timingSafeEqual(derived, Buffer.from(entry.password_hash, "hex"))) return null;
    const token = randomBytes(32).toString("hex");
    db.prepare("DELETE FROM compass_sessions WHERE expires_at <= ?").run(Date.now());
    db.prepare("INSERT INTO compass_sessions VALUES (?, ?, ?)")
      .run(digest(token), entry.id, Date.now() + 8 * 60 * 60 * 1000);
    return token;
  }

  function account(token) {
    if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
    return db.prepare(`
      SELECT a.id, a.name, a.role
      FROM compass_sessions s JOIN compass_accounts a ON a.id = s.account_id
      WHERE s.token_hash = ? AND s.expires_at > ?
    `).get(digest(token), Date.now()) ?? null;
  }

  function logout(token) {
    if (token) db.prepare("DELETE FROM compass_sessions WHERE token_hash = ?").run(digest(token));
  }

  function list(actor) {
    const rows = actor.role === "ministry"
      ? db.prepare("SELECT state FROM compass_declarations").all()
      : actor.role === "examiner"
        ? db.prepare("SELECT state FROM compass_declarations WHERE examiner_id = ?").all(actor.id)
        : db.prepare("SELECT state FROM compass_declarations WHERE trader_id = ?").all(actor.id);
    const sorted = rows.map(row => JSON.parse(row.state)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    if (actor.role !== "ministry") return sorted;
    return sorted.map(({ id, direction, status, value, code, port, createdAt, assessment, payment }) => ({
      id, direction, status, value, code, port, createdAt,
      assessment: assessment ? { total: assessment.total } : null,
      payment: payment ? { amount: payment.amount } : null,
    }));
  }

  function nextExaminer() {
    return db.prepare(`
      SELECT accounts.id, accounts.name
      FROM compass_accounts accounts LEFT JOIN compass_declarations declarations ON declarations.examiner_id = accounts.id
        AND json_extract(declarations.state, '$.status') NOT IN ('released','rejected')
      WHERE accounts.role = 'examiner'
      GROUP BY accounts.id ORDER BY count(declarations.id), accounts.username LIMIT 1
    `).get();
  }

  function create(actor, input) {
    if (actor.role !== "trader") throw new RequestError(403, "التصاريح الجديدة تتطلب حساب متعامل.");
    return transaction(() => {
      const examiner = nextExaminer();
      if (!examiner) throw new RequestError(409, "يجب تجهيز حساب فاحص قبل إرسال التصاريح.");
      const row = workflow.createDeclaration(input, tariffs);
      row.examinerId = examiner.id;
      row.examinerName = examiner.name;
      row.assignedAt = row.createdAt;
      row.events[0].actorName = actor.name;
      db.prepare("INSERT INTO compass_declarations VALUES (?, ?, ?, ?)")
        .run(row.id, actor.id, examiner.id, JSON.stringify(row));
      return row;
    });
  }

  function act(actor, id, action, details) {
    return transaction(() => {
      const record = db.prepare("SELECT * FROM compass_declarations WHERE id = ?").get(id);
      const traderAction = ["resubmit", "pay"].includes(action);
      const examinerAction = ["approve", "request_changes", "reject", "release"].includes(action);
      const allowed = record && (
        traderAction && actor.role === "trader" && record.trader_id === actor.id ||
        examinerAction && actor.role === "examiner" && record.examiner_id === actor.id
      );
      if (!allowed) throw new RequestError(404, "الإجراء غير متاح لهذا التصريح.");
      const row = workflow.transition(JSON.parse(record.state), action, { ...details, tariffs });
      row.events.at(-1).actorName = actor.name;
      if (action === "resubmit") row.assignedAt = row.updatedAt;
      db.prepare("UPDATE compass_declarations SET state = ? WHERE id = ?").run(JSON.stringify(row), id);
      return row;
    });
  }

  return { addAccount, authenticate, account, logout, list, create, act, close: () => db.close() };
}
