import path from "path";
import fs from "fs";
import Database from "better-sqlite3";
import { migrate } from "./schema";

const dataDir = path.join(process.cwd(), "data");
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

declare global {
  // eslint-disable-next-line no-var
  var __nexusDb: Database.Database | undefined;
}

function databasePath(): string {
  return process.env.DATABASE_PATH || path.join(dataDir, "nexus.db");
}

export function closeDb(): void {
  if (global.__nexusDb) {
    global.__nexusDb.close();
    global.__nexusDb = undefined;
  }
}

export function getDb(): Database.Database {
  if (process.env.USE_POSTGRES === "true") {
    throw new Error(
      "USE_POSTGRES is not enabled. PostgreSQL queries are asynchronous and the application still calls the synchronous SQLite API. Unset USE_POSTGRES until repository adapters share one async contract."
    );
  }
  if (global.__nexusDb) return global.__nexusDb;
  const db = new Database(databasePath());
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");
  // Apply the schema idempotently on boot so newly added tables/columns are
  // created on existing databases without requiring a destructive re-seed.
  migrate(db);
  global.__nexusDb = db;
  return db;
}
