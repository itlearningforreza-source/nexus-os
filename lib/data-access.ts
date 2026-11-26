import { getDb } from "./db";

export interface SqlExecutor {
  all<T>(_sql: string, _params?: unknown[]): Promise<T[]>;
  get<T>(_sql: string, _params?: unknown[]): Promise<T | undefined>;
  run(_sql: string, _params?: unknown[]): Promise<{ changes: number }>;
  transaction<T>(_fn: (_tx: SqlExecutor) => Promise<T>): Promise<T>;
}

function bind(db: ReturnType<typeof getDb>): SqlExecutor {
  return {
    async all<T>(sql: string, params: unknown[] = []) {
      return db.prepare(sql).all(...params) as T[];
    },
    async get<T>(sql: string, params: unknown[] = []) {
      return db.prepare(sql).get(...params) as T | undefined;
    },
    async run(sql: string, params: unknown[] = []) {
      const result = db.prepare(sql).run(...params);
      return { changes: result.changes };
    },
    async transaction<T>(fn: (_tx: SqlExecutor) => Promise<T>) {
      db.exec("BEGIN");
      try {
        const value = await fn(bind(db));
        db.exec("COMMIT");
        return value;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
  };
}

export function sqliteExecutor(): SqlExecutor {
  return bind(getDb());
}
