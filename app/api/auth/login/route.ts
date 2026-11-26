import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { getDb } from "@/lib/db";
import { createSession, sessionCookieName, sessionCookieOptions } from "@/lib/auth";
import { logAudit } from "@/lib/api";
import { rateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/client-ip";
import { verifyMFAToken, verifyBackupCode } from "@/lib/auth-mfa";

export async function POST(req: Request) {
  let body: any = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  const { email, password } = body || {};
  const db = getDb();
  const ip = clientIp(req);
  const normalizedEmail = String(email || "").toLowerCase().trim();
  const [byIp, byAccount] = await Promise.all([
    rateLimit(ip, { limit: 10, windowMs: 60_000, key: "login", fail: "closed" }),
    rateLimit(normalizedEmail || "unknown", { limit: 10, windowMs: 60_000, key: "login-account", fail: "closed" }),
  ]);
  const limited = byIp.allowed ? byAccount : byIp;
  if (!limited.allowed) {
    return NextResponse.json(
      { error: "Too many login attempts. Please try again later." },
      { status: 429 }
    );
  }

  const user = db
    .prepare("SELECT * FROM users WHERE email = ? AND status = 'active'")
    .get(normalizedEmail) as any;

  if (!user || !user.password_hash || !bcrypt.compareSync(password || "", user.password_hash)) {
    if (user) {
      logAudit(user, "Login Failed", "auth", user.id, ip, "Failed");
    }
    return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
  }

  // MFA enforcement: second factor required when enabled.
  if (user.mfa_enabled && user.mfa_secret) {
    const { totp, backupCode } = body as { totp?: string; backupCode?: string };
    if (!totp && !backupCode) {
      return NextResponse.json({ mfaRequired: true }, { status: 401 });
    }
    let mfaValid = false;
    let usedBackup: string | null = null;
    if (totp && verifyMFAToken(user.mfa_secret, totp)) {
      mfaValid = true;
    } else if (backupCode) {
      const hashes: string[] = JSON.parse(user.mfa_backup_hashes || "[]");
      for (let i = 0; i < hashes.length; i++) {
        const ok = await verifyBackupCode(backupCode, hashes[i]);
        if (ok) {
          // Consume the backup code.
          const remaining = hashes.filter((_, idx) => idx !== i);
          db.prepare("UPDATE users SET mfa_backup_hashes = ? WHERE id = ?").run(JSON.stringify(remaining), user.id);
          usedBackup = backupCode;
          break;
        }
      }
      mfaValid = usedBackup !== null;
    }
    if (!mfaValid) {
      logAudit(user, "Login Failed", "auth", user.id, ip, "Failed");
      return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
    }
  }

  const token = await createSession(user.id);
  logAudit(user, "Login", "auth", user.id, ip);

  const res = NextResponse.json({ ok: true, user: { id: user.id, name: user.name, email: user.email } });
  res.cookies.set(sessionCookieName(), token, sessionCookieOptions());
  return res;
}
