import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type {
  BatchStore,
  EffectLedger,
  PullRequest,
  Shift,
  StoredBatch,
} from "@night-typist/application";

// The OS releases SQLite's exclusive file lock on SIGKILL. A PID written by a
// previous owner is diagnostic only; there is no stale-file deletion race.
export function acquireLock(dir: string) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const lock = new DatabaseSync(join(dir, "shift.lock"));
  try {
    lock.exec(
      "PRAGMA locking_mode=EXCLUSIVE; BEGIN EXCLUSIVE; CREATE TABLE IF NOT EXISTS owner (pid INTEGER); DELETE FROM owner",
    );
    lock.prepare("INSERT INTO owner VALUES (?)").run(process.pid);
    lock.exec("COMMIT");
    return () => lock.close();
  } catch (error) {
    lock.close();
    throw error;
  }
}

function batchesFrom(db: DatabaseSync): StoredBatch[] {
  return db
    .prepare("SELECT data FROM batches ORDER BY rowid")
    .all()
    .map((row) => JSON.parse(String(row.data)));
}
function metadata(db: DatabaseSync) {
  return function get<T>(key: string): T | null {
    const row = db.prepare("SELECT data FROM meta WHERE key=?").get(key);
    return row ? JSON.parse(String(row.data)) : null;
  };
}
// A report can run alongside the writer. It must not initialize a new store,
// take the shift lock or repair a log which is still being appended to.
export function readShiftState<T>(
  dir: string,
  read: (get: ReturnType<typeof metadata>, batches: () => StoredBatch[]) => T,
) {
  const db = new DatabaseSync(join(dir, "state.sqlite"), { readOnly: true });
  try {
    db.exec("BEGIN");
    return read(metadata(db), () => batchesFrom(db));
  } finally {
    db.close();
  }
}
export function sqliteState(dir: string) {
  const db = new DatabaseSync(join(dir, "state.sqlite"));
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;
   CREATE TABLE IF NOT EXISTS batches(id TEXT PRIMARY KEY, data TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, data TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS ledger(key TEXT PRIMARY KEY, receipt TEXT);`);
  const get = metadata(db);
  function put(key: string, value: unknown) {
    db.prepare("INSERT OR REPLACE INTO meta VALUES (?,?)").run(key, JSON.stringify(value));
  }
  const state = {
    async loadPlan(id: string) {
      return get<Shift>(`plan:${id}`);
    },
    async savePlan(shift: Shift, batches: readonly StoredBatch[]) {
      db.exec("BEGIN IMMEDIATE");
      try {
        put(`plan:${shift.id}`, shift);
        const insert = db.prepare("INSERT INTO batches VALUES (?,?)");
        for (const batch of batches) insert.run(batch.batchId, JSON.stringify(batch));
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
    async load(batchId: string): Promise<StoredBatch | null> {
      const row = db.prepare("SELECT data FROM batches WHERE id=?").get(batchId);
      return row ? JSON.parse(String(row.data)) : null;
    },
    async save(batch: StoredBatch) {
      const result = db
        .prepare("UPDATE batches SET data=? WHERE id=?")
        .run(JSON.stringify(batch), batch.batchId);
      if (!result.changes) throw new Error(`Unknown batch ${batch.batchId}`);
    },
    async list(): Promise<StoredBatch[]> {
      return batchesFrom(db);
    },
    async lookup(key: string) {
      const row = db.prepare("SELECT receipt FROM ledger WHERE key=?").get(key);
      return row ? { key, intent: true, receipt: JSON.parse(String(row.receipt)) } : null;
    },
    async releaseIntent(key: string) {
      db.prepare("DELETE FROM ledger WHERE key=? AND receipt IS NULL").run(key);
    },
    async recordIntent(key: string) {
      db.prepare("INSERT OR IGNORE INTO ledger VALUES (?,NULL)").run(key);
    },
    async recordMergeEvidence(key: string, confirmed: PullRequest) {
      db.prepare(`UPDATE ledger SET receipt=? WHERE key=?
        AND receipt->>'mergeReceipt'=? AND receipt->>'headSha'=?
        AND coalesce(receipt->>'tree','unverified')='unverified'`).run(
        JSON.stringify(confirmed),
        key,
        confirmed.mergeReceipt ?? null,
        confirmed.headSha,
      );
    },
    async recordOutcome(key: string, receipt: unknown) {
      db.prepare(
        "INSERT INTO ledger VALUES (?,?) ON CONFLICT(key) DO UPDATE SET receipt=excluded.receipt WHERE receipt IS NULL",
      ).run(key, JSON.stringify(receipt));
    },
  } satisfies BatchStore & EffectLedger;
  function pending() {
    return db
      .prepare("SELECT key FROM ledger WHERE receipt IS NULL ORDER BY rowid")
      .all()
      .map((row) => String(row.key));
  }
  return { ...state, get, put, pending, close: () => db.close() };
}
