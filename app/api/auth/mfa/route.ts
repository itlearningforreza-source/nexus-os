/**
 * Nexus OS — MFA/TOTP setup & management API (P3/P4).
 *
 * GET  /api/auth/mfa                     -> { enabled, hasSecret }
 * POST /api/auth/mfa?action=setup        -> { secret, qrCode, backupCodes } (stores secret, disabled)
 * POST /api/auth/mfa?action=enable       { totp } -> { enabled: true }
 * POST /api/auth/mfa?action=disable      { totp | backupCode } -> { enabled: false }
 * POST /api/auth/mfa?action=regenerate   -> { backupCodes } (fresh codes)
 */
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { logAudit } from "@/lib/api";
import {
  generateMFASecret,
  getMFAQRCode,
  generateBackupCodes,
  hashBackupCode,
  verifyMFAToken,
  verifyBackupCode
} from "@/lib/auth-mfa";
import { getDb } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";

async function updateUserMfa(userId: string, updates: Record<string, unknown>) {
  const db = getDb();
  const sets = Object.entries(updates)
    .map(([col]) => `${col} = ?`)
    .join(", ");
  db.prepare(`UPDATE users SET ${sets} WHERE id = ?`).run(...Object.values(updates), userId);
}

export async function GET(_req: Request) {
  const user = await requireUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json({ enabled: Boolean(user.mfa_enabled), hasSecret: Boolean(user.mfa_secret) });
}

export async function POST(req: Request) {
  const user = await requireUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const limited = await rateLimit(`mfa:${user.id}`, { limit: 5, windowMs: 60_000, key: "mfa", fail: "closed" });
  if (!limited.allowed) {
    return NextResponse.json({ error: "Too many MFA operations. Try again later." }, { status: 429 });
  }

  const url = new URL(req.url);
  const action = url.searchParams.get("action") || "setup";
  let body: any = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  try {
    if (action === "setup") {
      if (user.mfa_enabled) {
        return NextResponse.json({ error: "MFA is already enabled" }, { status: 409 });
      }
      const secret = generateMFASecret(user.email);
      const qrCode = await getMFAQRCode(user.email, secret);
      const backupCodes = generateBackupCodes(8);
      const hashed: string[] = [];
      for (const code of backupCodes) hashed.push(await hashBackupCode(code));
      await updateUserMfa(user.id, { mfa_secret: secret, mfa_backup_hashes: JSON.stringify(hashed), mfa_enabled: 0 });
      logAudit(user, "MFA Setup Initiated", "auth", user.id, "", "Success");
      return NextResponse.json({ secret, qrCode, backupCodes });
    }

    if (action === "enable") {
      if (!user.mfa_secret) return NextResponse.json({ error: "MFA setup required first" }, { status: 400 });
      const valid = verifyMFAToken(user.mfa_secret, body.totp);
      if (!valid) {
        logAudit(user, "MFA Enable Failed", "auth", user.id, "", "Failed");
        return NextResponse.json({ error: "Invalid code" }, { status: 401 });
      }
      await updateUserMfa(user.id, { mfa_enabled: 1 });
      logAudit(user, "MFA Enabled", "auth", user.id, "", "Success");
      return NextResponse.json({ enabled: true });
    }

    if (action === "disable") {
      const valid =
        (body.totp && user.mfa_secret && verifyMFAToken(user.mfa_secret, body.totp)) ||
        (body.backupCode && verifyBackupCode(body.backupCode, user.mfa_backup_hashes));
      if (!valid) {
        logAudit(user, "MFA Disable Failed", "auth", user.id, "", "Failed");
        return NextResponse.json({ error: "Invalid code" }, { status: 401 });
      }
      await updateUserMfa(user.id, { mfa_enabled: 0 });
      logAudit(user, "MFA Disabled", "auth", user.id, "", "Success");
      return NextResponse.json({ enabled: false });
    }

    if (action === "regenerate") {
      const backupCodes = generateBackupCodes(8);
      const hashed: string[] = [];
      for (const code of backupCodes) hashed.push(await hashBackupCode(code));
      await updateUserMfa(user.id, { mfa_backup_hashes: JSON.stringify(hashed) });
      logAudit(user, "MFA Backup Codes Regenerated", "auth", user.id, "", "Success");
      return NextResponse.json({ backupCodes });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "MFA operation failed" }, { status: 500 });
  }
}
