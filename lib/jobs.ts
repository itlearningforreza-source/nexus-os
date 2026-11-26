import crypto from "crypto";
import { sqliteExecutor } from "./data-access";
import { deliverEmail } from "./email/provider";

export interface JobRecord {
  id: string;
  organization_id: string | null;
  type: string;
  status: string;
  payload: string;
  attempts: number;
  max_attempts: number;
  run_at: string;
  timeout_ms: number;
  idempotency_key: string | null;
  last_error: string | null;
  logs: string;
}

function nowSql(): string {
  return new Date().toISOString().replace("T", " ").slice(0, 19);
}

export async function enqueueJob(input: {
  organizationId?: string | null;
  type: string;
  payload: unknown;
  idempotencyKey?: string;
  maxAttempts?: number;
  timeoutMs?: number;
  runAt?: string;
}): Promise<JobRecord> {
  const sql = sqliteExecutor();
  if (input.idempotencyKey && input.organizationId) {
    const existing = await sql.get<JobRecord>(
      "SELECT * FROM jobs WHERE organization_id = ? AND type = ? AND idempotency_key = ?",
      [input.organizationId, input.type, input.idempotencyKey]
    );
    if (existing) return existing;
  }
  const id = crypto.randomUUID();
  const created = nowSql();
  await sql.run(
    `INSERT INTO jobs (id, organization_id, type, status, payload, attempts, max_attempts, run_at, timeout_ms, idempotency_key, logs, created_at, updated_at)
     VALUES (?, ?, ?, 'pending', ?, 0, ?, ?, ?, ?, '[]', ?, ?)`,
    [
      id,
      input.organizationId || null,
      input.type,
      JSON.stringify(input.payload),
      input.maxAttempts ?? 5,
      input.runAt || created,
      input.timeoutMs ?? 30_000,
      input.idempotencyKey || null,
      created,
      created,
    ]
  );
  const job = await sql.get<JobRecord>("SELECT * FROM jobs WHERE id = ?", [id]);
  if (!job) throw new Error("Job insert failed");
  return job;
}

async function appendLog(job: JobRecord, line: string) {
  const sql = sqliteExecutor();
  const logs = JSON.parse(job.logs || "[]") as string[];
  logs.push(`${nowSql()} ${line}`);
  await sql.run("UPDATE jobs SET logs = ?, updated_at = ? WHERE id = ?", [JSON.stringify(logs.slice(-50)), nowSql(), job.id]);
}

async function executeJob(job: JobRecord): Promise<void> {
  const payload = JSON.parse(job.payload);
  if (job.type === "send_email") {
    const result = await deliverEmail({
      to: String(payload.to || ""),
      from: String(payload.from || process.env.EMAIL_FROM || "noreply@localhost"),
      subject: String(payload.subject || ""),
      text: String(payload.text || payload.body || ""),
      idempotencyKey: String(payload.idempotencyKey || payload.emailId || job.id),
    });
    const sql = sqliteExecutor();
    if (result.status === "provider_accepted") {
      await sql.run(
        "UPDATE emails SET folder = 'sent', delivery_status = 'provider_accepted', provider_message_id = ?, failure_reason = NULL WHERE id = ? AND organization_id = ?",
        [result.providerMessageId || null, payload.emailId, job.organization_id]
      );
      return;
    }
    await sql.run(
      "UPDATE emails SET folder = 'drafts', delivery_status = 'failed', failure_reason = ? WHERE id = ? AND organization_id = ?",
      [result.error || "Delivery failed", payload.emailId, job.organization_id]
    );
    throw new Error(result.error || "Delivery failed");
  }
  throw new Error(`No handler for job type ${job.type}`);
}

export async function processJobById(id: string): Promise<JobRecord | undefined> {
  const sql = sqliteExecutor();
  const job = await sql.get<JobRecord>("SELECT * FROM jobs WHERE id = ?", [id]);
  if (!job || job.status === "succeeded" || job.status === "dead") return job;
  await sql.run("UPDATE jobs SET status = 'running', attempts = attempts + 1, updated_at = ? WHERE id = ?", [nowSql(), id]);
  const running = await sql.get<JobRecord>("SELECT * FROM jobs WHERE id = ?", [id]);
  if (!running) return undefined;
  try {
    await Promise.race([
      executeJob(running),
      new Promise((_, reject) => setTimeout(() => reject(new Error("Job timed out")), running.timeout_ms)),
    ]);
    await sql.run("UPDATE jobs SET status = 'succeeded', last_error = NULL, updated_at = ? WHERE id = ?", [nowSql(), id]);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Job failed";
    const attempts = running.attempts;
    const dead = attempts >= running.max_attempts;
    const delaySeconds = Math.min(300, 2 ** attempts);
    const runAt = new Date(Date.now() + delaySeconds * 1000).toISOString().replace("T", " ").slice(0, 19);
    await sql.run(
      "UPDATE jobs SET status = ?, last_error = ?, run_at = ?, updated_at = ? WHERE id = ?",
      [dead ? "dead" : "pending", message, runAt, nowSql(), id]
    );
    await appendLog(running, message);
  }
  return sql.get<JobRecord>("SELECT * FROM jobs WHERE id = ?", [id]);
}

export async function processDueJobs(limit = 10): Promise<number> {
  const sql = sqliteExecutor();
  const due = await sql.all<{ id: string }>(
    "SELECT id FROM jobs WHERE status = 'pending' AND run_at <= ? ORDER BY run_at ASC LIMIT ?",
    [nowSql(), limit]
  );
  for (const job of due) await processJobById(job.id);
  return due.length;
}
