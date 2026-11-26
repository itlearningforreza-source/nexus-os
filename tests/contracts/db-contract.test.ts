/**
 * Nexus OS — Unified Adapter / Repository contract tests (P0 DB Architecture).
 *
 * Verifies the SqliteAdapter satisfies the Adapter contract:
 * CRUD semantics, tenant-aware queries, transactions with rollback,
 * health checks, cursor pagination — and typed repositories behave
 * tenant-isolated on top of the adapter.
 */
import { describe, it, expect, beforeAll, vi } from "vitest";
// The global test setup mocks @/lib/db; the adapter contract test needs the REAL
// better-sqlite3 database (an in-memory sqlite with a temp file path).
vi.unmock("@/lib/db");
import fs from "fs";
import os from "os";
import path from "path";
import crypto from "crypto";

let tmpDir: string;
let adapter: Awaited<ReturnType<typeof import("../../lib/db-unified").createSqliteAdapter>>;
let repos: Awaited<ReturnType<typeof import("../../lib/repositories").getRepositories>>;

const ORG_A = crypto.randomUUID();
const ORG_B = crypto.randomUUID();

beforeAll(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-db-contract-"));
  process.env.DATABASE_PATH = path.join(tmpDir, "test.db");
  const dbUnified = await import("../../lib/db-unified");
  const repositories = await import("../../lib/repositories");
  adapter = dbUnified.createSqliteAdapter();
  repos = await repositories.getRepositories();
  await adapter.run("INSERT OR IGNORE INTO organizations (id, name, slug) VALUES (?, ?, ?)", [ORG_A, "Org A", "org-a"]);
  await adapter.run("INSERT OR IGNORE INTO organizations (id, name, slug) VALUES (?, ?, ?)", [ORG_B, "Org B", "org-b"]);
});

describe("Adapter contract (SqliteAdapter)", () => {
  it("run applies changes and returns lastInsertId", async () => {
    const res = await adapter.run(
      "INSERT INTO users (id, organization_id, email, name, role) VALUES (?, ?, ?, ?, ?)",
      [crypto.randomUUID(), ORG_A, "a@nexus.test", "A", "owner"]
    );
    expect(res.changes).toBe(1);
    expect(res.lastInsertId).toBeTruthy();
  });

  it("get returns the row, all returns rows", async () => {
    await adapter.run("INSERT INTO users (id, organization_id, email, name, role) VALUES (?, ?, ?, ?, ?)", [crypto.randomUUID(), ORG_A, "b@nexus.test", "B", "member"]);
    const one = await adapter.get<{ email: string }>("SELECT email FROM users WHERE email = ?", ["b@nexus.test"]);
    expect(one?.email).toBe("b@nexus.test");
    const many = await adapter.all("SELECT * FROM users WHERE organization_id = ?", [ORG_A]);
    expect(Array.isArray(many)).toBe(true);
    expect(many.length).toBeGreaterThan(0);
  });

  it("transaction rolls back on error and commits on success", async () => {
    const marker = crypto.randomUUID();
    await expect(
      adapter.transaction(async (tx) => {
        await tx.run("INSERT INTO users (id, organization_id, email, name, role) VALUES (?, ?, ?, ?, ?)", [marker, ORG_A, "tx@nexus.test", "TX", "member"]);
        throw new Error("boom");
      })
    ).rejects.toThrow("boom");
    const rolledBack = await adapter.get("SELECT id FROM users WHERE id = ?", [marker]);
    expect(rolledBack).toBeUndefined();

    const committed = await adapter.transaction(async (tx) => {
      await tx.run("INSERT INTO users (id, organization_id, email, name, role) VALUES (?, ?, ?, ?, ?)", [marker, ORG_A, "tx2@nexus.test", "TX2", "member"]);
      return tx.get("SELECT COUNT(*) AS c FROM users WHERE id = ?", [marker]);
    });
    expect((committed?.c as number) ?? 0).toBeGreaterThan(0);
  });

  it("healthCheck returns ok", async () => {
    const health = await adapter.healthCheck();
    expect(health.ok).toBe(true);
    expect(health.latencyMs).toBeTypeOf("number");
  });
});

describe("Repository contract (tenant-aware)", () => {
  it("create/findAll/count are tenant-scoped", async () => {
    const repos2 = repos;
    const idA = crypto.randomUUID();
    await repos2.contacts.create({ id: idA, organization_id: ORG_A, first_name: "TenantA", status: "Active" });
    const idB = crypto.randomUUID();
    await repos2.contacts.create({ id: idB, organization_id: ORG_B, first_name: "TenantB", status: "Active" });

    const listA = await repos2.contacts.findAll({ status: "Active" }, { limit: 100 });
    const fromA = listA.filter((c) => (c as any).organization_id === ORG_A);
    const countA = await repos2.contacts.count(ORG_A, { status: "Active" });
    expect(fromA.length).toBeGreaterThan(0);
    expect(countA).toBeGreaterThanOrEqual(fromA.length);
    expect((fromA as any[]).every((c) => c.organization_id === ORG_A)).toBe(true);
    const byId = await repos2.contacts.findById(idB, ORG_A);
    expect(byId).toBeUndefined();
    const byIdB = await repos2.contacts.findById(idB, ORG_B);
    expect(byIdB).toBeDefined();
    expect(await repos2.contacts.count(ORG_B, { first_name: "TenantB" })).toBe(1);
  });

  it("page returns keyset-cursored pages with hasMore", async () => {
    const repos2 = repos;
    const org = crypto.randomUUID();
    await adapter.run("INSERT OR IGNORE INTO organizations (id, name, slug) VALUES (?, ?, ?)", [org, "Org P", `org-p-${crypto.randomUUID()}`]);
    const ids: string[] = [];
    for (let i = 0; i < 5; i++) {
      const id = crypto.randomUUID();
      ids.push(id);
      await adapter.run("INSERT INTO events (id, organization_id, title) VALUES (?, ?, ?)", [id, org, `Event ${i}`]);
    }
    const p1 = await repos2.events.page(org, { limit: 2 });
    expect(p1.rows.length).toBe(2);
    expect(p1.hasMore).toBe(true);
    expect(p1.nextCursor).toBeTruthy();
    const p2 = await repos2.events.page(org, { limit: 2, cursor: p1.nextCursor });
    expect(p2.rows.length).toBe(2);
  });

  it("update/delete apply within the tenant scope", async () => {
    const id = crypto.randomUUID();
    await adapter.run("INSERT INTO projects (id, organization_id, name, status) VALUES (?, ?, ?, 'On Track')", [id, ORG_A, "P1"]);
    const up = await repos.projects.update(id, { name: "P1-updated" }, ORG_A);
    expect(up.changes).toBe(1);
    const row = await repos.projects.findById(id, ORG_A);
    expect((row as any)?.name).toBe("P1-updated");
    await repos.projects.delete(id, ORG_A);
    expect(await repos.projects.findById(id, ORG_A)).toBeUndefined();
  });
});
