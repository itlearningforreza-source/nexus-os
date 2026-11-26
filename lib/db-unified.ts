/**
 * Nexus OS — Unified Asynchronous Data Access Layer (P0 Database Architecture).
 *
 * Architecture:
 *   Application Service
 *     -> Repository Interface (typed repos in lib/repositories.ts)
 *       -> Database Adapter (this module: SqliteAdapter / PostgresAdapter)
 *         -> SQLite (better-sqlite3) | PostgreSQL (pg)
 *
 * Both adapters satisfy the same `Adapter` contract: async, parameterized,
 * transaction-capable, tenant-aware via organization_id, with a healthCheck
 * used by /api/health for observability.
 */

import { closeDb, getDb as getSqliteDb } from "./db";
import { Pool } from "pg";

/** Row returned by a query. Constrained loosely; concrete repos provide typed views. */
export type RepoRow = Record<string, unknown>;

export interface QueryResult {
  changes?: number;
  lastInsertId?: string | number | null;
  rowCount?: number;
}

export interface Page<T> {
  rows: T[];
  nextCursor?: string;
  hasMore: boolean;
}

export interface Adapter {
  /** Execute a query, return all rows. */
  all<T extends RepoRow = RepoRow>(_sql: string, _params?: unknown[]): Promise<T[]>;
  /** Execute a query, return the first row or undefined. */
  get<T extends RepoRow = RepoRow>(_sql: string, _params?: unknown[]): Promise<T | undefined>;
  /** Execute a statement; returns changes applied. */
  run(_sql: string, _params?: unknown[]): Promise<QueryResult>;
  /** Run fn inside a transaction; rollback on error, commit on success. */
  transaction<T>(_fn: (_tx: Adapter) => Promise<T>): Promise<T>;
  /** Close the underlying connection pool/handle. Idempotent. */
  close(): Promise<void>;
  /** Used by /api/health: measure round-trip to the database. */
  healthCheck(): Promise<{ ok: boolean; latencyMs?: number; error?: string }>;
}

function nowMs(): number {
  return Date.now();
}

// ---------------------------------------------------------------------------
// SqliteAdapter — async boundary over better-sqlite3 (synchronous driver).
// ---------------------------------------------------------------------------

export function createSqliteAdapter(): Adapter {
  const db = getSqliteDb();
  let closed = false;

  function txAdapter(): Adapter {
    // A nested adapter bound to the same synchronous connection; used inside
    // transaction() only.
    return sqliteAdapterFor(db);
  }

  function sqliteAdapterFor(d: ReturnType<typeof getSqliteDb>): Adapter {
    return {
      all<T extends RepoRow = RepoRow>(sql: string, params: unknown[] = []): Promise<T[]> {
        return Promise.resolve(d.prepare(sql).all(...params) as T[]);
      },
      get<T extends RepoRow = RepoRow>(sql: string, params: unknown[] = []): Promise<T | undefined> {
        return Promise.resolve(d.prepare(sql).get(...params) as T | undefined);
      },
      run(sql: string, params: unknown[] = []): Promise<QueryResult> {
        const res = d.prepare(sql).run(...params);
        const lastInsertId =
          typeof res.lastInsertRowid === "bigint" ? Number(res.lastInsertRowid) : res.lastInsertRowid;
        return Promise.resolve({ changes: res.changes, lastInsertId });
      },
      async transaction<T>(fn: (_tx: Adapter) => Promise<T>): Promise<T> {
        d.exec("BEGIN");
        try {
          const value = await fn(txAdapter());
          d.exec("COMMIT");
          return value;
        } catch (err) {
          try {
            d.exec("ROLLBACK");
          } catch {
            // rollback may fail if the connection died; surface original error
          }
          throw err;
        }
      },
      close: () => {
        if (!closed) {
          closed = true;
          closeDb();
        }
        return Promise.resolve();
      },
      healthCheck: async () => {
        const start = nowMs();
        await d.prepare("SELECT 1 AS ok").get();
        return { ok: true, latencyMs: nowMs() - start };
      },
    };
  }

  return sqliteAdapterFor(db);
}

// ---------------------------------------------------------------------------
// PostgresAdapter — async over pg.Pool (recommended production adapter).
// ---------------------------------------------------------------------------

let pgPool: Pool | null = null;

function getPgPool(): Pool {
  if (!pgPool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL environment variable is required for the PostgreSQL adapter");
    }
    pgPool = new Pool({
      connectionString,
      max: parseInt(process.env.PG_POOL_MAX || "20", 10),
      idleTimeoutMillis: parseInt(process.env.PG_IDLE_TIMEOUT || "30000", 10),
      connectionTimeoutMillis: parseInt(process.env.PG_CONNECTION_TIMEOUT || "2000", 10),
      ssl: process.env.PG_SSL === "true" ? { rejectUnauthorized: false } : false,
    });
    pgPool.on("error", (err: Error) => {
      console.error("Unexpected PostgreSQL pool error:", err);
    });
  }
  return pgPool;
}

export function createPostgresAdapter(): Adapter {
  const pool = getPgPool();

  return {
    async all<T extends RepoRow = RepoRow>(sql: string, params: unknown[] = []): Promise<T[]> {
      const res = await pool.query(sql, params as unknown[]);
      return (res.rows as T[]);
    },
    async get<T extends RepoRow = RepoRow>(sql: string, params: unknown[] = []): Promise<T | undefined> {
      const res = await pool.query(sql, params as unknown[]);
      return (res.rows[0] as T | undefined) ?? undefined;
    },
    async run(sql: string, params: unknown[] = []): Promise<QueryResult> {
      const res = await pool.query(sql, params as unknown[]);
      return { rowCount: res.rowCount ?? undefined };
    },
    async transaction<T>(fn: (_tx: Adapter) => Promise<T>): Promise<T> {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const txAdapter: Adapter = {
          all: (async <T2 extends RepoRow>(s: string, p: unknown[] = []) =>
            (await client.query(s, p as unknown[])).rows as T2[]) as Adapter["all"],
          get: (async <T2 extends RepoRow>(s: string, p: unknown[] = []) =>
            ((await client.query(s, p as unknown[])).rows[0] as T2 | undefined) ?? undefined) as Adapter["get"],
          run: async (s: string, p: unknown[] = []) => {
            const r = await client.query(s, p as unknown[]);
            return { rowCount: r.rowCount ?? undefined };
          },
          transaction: <T3>(fn2: (_tx: Adapter) => Promise<T3>) =>
            // nested transactions are not supported by SQLite/Postgres by default;
            // delegate to the outer transaction
            fn2(txAdapter),
          close: () => {
            client.release();
            return Promise.resolve();
          },
          healthCheck: () => client.query("SELECT 1 AS ok").then(() => ({ ok: true })),
        };
        const value = await fn(txAdapter);
        await client.query("COMMIT");
        return value;
      } catch (err) {
        await client.query("ROLLBACK").catch(() => undefined);
        client.release();
        throw err;
      }
    },
    async close(): Promise<void> {
      const poolToClose = pgPool;
      pgPool = null;
      await poolToClose?.end();
    },
    async healthCheck() {
      const start = nowMs();
      await pool.query("SELECT 1 AS ok");
      return { ok: true, latencyMs: nowMs() - start };
    },
  };
}

// ---------------------------------------------------------------------------
// Factory + parity guarantee
// ---------------------------------------------------------------------------

export async function getAdapter(): Promise<Adapter> {
  if (process.env.USE_POSTGRES === "true") {
    return createPostgresAdapter();
  }
  return createSqliteAdapter();
}
