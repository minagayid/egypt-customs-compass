// A D1 stand-in for the tests: the real schema, in a real SQLite, in memory.
//
// The point of moving accounts to D1 was that the store enforces uniqueness. A fake that
// remembered rows in a Map would let a test pass while the thing it is testing - the second
// INSERT failing - never happened, so this runs the actual schema file through node:sqlite.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

const SCHEMA = readFileSync(new URL('../../db/atlas-accounts.sql', import.meta.url), 'utf8');

/* An account's address counts as confirmed when users.verified_at is set. Filing a case needs it;
   nothing else does. A test that files a case says so here rather than through the signup path,
   because no sender exists to confirm an address for real. */
export function markVerified(db, email, at = new Date().toISOString()) {
  const raw = db.raw || db;
  const info = raw.prepare('UPDATE users SET verified_at = ? WHERE email = ?').run(at, String(email));
  return Number(info.changes || 0);
}

export function memDb() {
  const db = new DatabaseSync(':memory:');
  db.exec(SCHEMA);
  const prepare = (sql) => {
    let args = [];
    const api = {
      bind(...values) { args = values; return api; },
      async first(column) {
        const row = db.prepare(sql).get(...args);
        if (!row) return null;
        return column ? row[column] : row;
      },
      async all() {
        return { results: db.prepare(sql).all(...args), success: true, meta: {} };
      },
      async run() {
        const info = db.prepare(sql).run(...args);
        return { success: true, meta: { changes: Number(info.changes), last_row_id: Number(info.lastInsertRowid) } };
      },
    };
    return api;
  };
  return {
    prepare,
    /* D1's batch is all-or-nothing, and the sign-up path depends on that, so the stand-in is a
       real transaction rather than a loop. */
    async batch(statements) {
      const out = [];
      db.exec('BEGIN');
      try {
        for (const statement of statements) out.push(await statement.run());
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
      return out;
    },
    raw: db,
  };
}
