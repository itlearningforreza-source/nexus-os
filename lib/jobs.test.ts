import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it, vi } from "vitest";

// This test needs the REAL database adapter, not the global @/lib/db mock.
vi.doUnmock("@/lib/db");

describe("email delivery jobs", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-jobs-"));
  const databasePath = path.join(dir, "jobs.db");

  afterEach(async () => {
    const { closeDb } = await import("./db");
    closeDb();
    delete process.env.EMAIL_PROVIDER;
    delete process.env.EMAIL_API_KEY;
  });

  it("keeps an unconfigured send as a failed draft", async () => {
    process.env.DATABASE_PATH = databasePath;
    delete process.env.EMAIL_PROVIDER;
    const { closeDb, getDb } = await import("./db");
    closeDb();
    const db = getDb();
    const orgId = "org-jobs";
    const userId = "user-jobs";
    const emailId = "email-jobs";
    db.prepare("INSERT INTO organizations (id, name, slug) VALUES (?, ?, ?)").run(orgId, "Jobs Org", "jobs-org");
    db.prepare("INSERT INTO users (id, organization_id, email, name, role) VALUES (?, ?, ?, ?, ?)").run(
      userId,
      orgId,
      "jobs@example.com",
      "Jobs",
      "owner"
    );
    db.prepare(
      "INSERT INTO emails (id, organization_id, folder, to_email, subject, body, user_id, delivery_status) VALUES (?, ?, 'drafts', ?, ?, ?, ?, 'queued')"
    ).run(emailId, orgId, "a@b.co", "Hello", "Body", userId);

    const { enqueueJob, processJobById } = await import("./jobs");
    const job = await enqueueJob({
      organizationId: orgId,
      type: "send_email",
      idempotencyKey: emailId,
      payload: { emailId, to: "a@b.co", from: "jobs@example.com", subject: "Hello", text: "Body", idempotencyKey: emailId },
    });
    const finished = await processJobById(job.id);
    const stored = db.prepare("SELECT folder, delivery_status, failure_reason FROM emails WHERE id = ?").get(emailId) as {
      folder: string;
      delivery_status: string;
      failure_reason: string;
    };

    expect(finished?.status).not.toBe("succeeded");
    expect(stored.folder).toBe("drafts");
    expect(stored.delivery_status).toBe("failed");
    expect(stored.failure_reason).toContain("not configured");
  });
});
