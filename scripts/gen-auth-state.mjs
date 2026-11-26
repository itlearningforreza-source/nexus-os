import fs from "fs";
import crypto from "crypto";

/**
 * Nexus OS — Generate a shared Playwright storageState for the E2E specs.
 *
 * Default mode: one login against the running server (localhost:3111) and
 * export the cookie as e2e/auth.state.json. Specs use `test.use({ storageState })`
 * so all tests share one session — avoiding the login rate limit (10/min) that
 * caused flaky e2e runs.
 *
 * Advanced mode (SEED_DB set): create a session token directly against the
 * SQLite DB via lib/auth.ts (no HTTP login needed).
 */
const baseURL = process.env.BASE_URL || "http://localhost:3111";
const seedDB = process.env.SEED_DB;

let state;

if (seedDB) {
  const Database = (await import("better-sqlite3")).default;
  const db = new Database(seedDB);
  const user = db.prepare("SELECT id, organization_id FROM users LIMIT 1").get();
  if (!user) throw new Error("no users in seed DB");
  const { createToken } = await import("../lib/auth.ts");
  const token = await createToken(user.id);
  const hash = crypto.createHash("sha256").update(token).digest("hex");
  db.prepare(
    "INSERT INTO sessions (id, user_id, token, created_at, expires_at) VALUES (?, ?, ?, datetime('now'), datetime('now', '+7 days'))"
  ).run(crypto.randomUUID(), user.id, hash);
  db.close();
  const u = new URL(baseURL);
  state = {
    cookies: [{ name: "nexus_token", value: token, domain: u.hostname, path: "/", sameSite: "Lax", httpOnly: true, secure: u.protocol === "https:" }],
    origins: [{ origin: baseURL, localStorage: [] }],
  };
} else {
  const response = await fetch(`${baseURL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "demo@example.com", password: "demo123" }),
  });
  if (!response.ok) {
    console.error("login failed", response.status, await response.text());
    process.exit(1);
  }
  const setCookie = response.headers.get("set-cookie") || "";
  const m = setCookie.match(/(?:^|,\s*)nexus_token=([^;]+)/);
  if (!m) {
    console.error("no nexus_token cookie in response");
    process.exit(1);
  }
  const u = new URL(baseURL);
  state = {
    cookies: [{ name: "nexus_token", value: m[1].trim(), domain: u.hostname, path: "/", sameSite: "Lax", httpOnly: true, secure: u.protocol === "https:" }],
    origins: [{ origin: baseURL, localStorage: [] }],
  };
}

fs.writeFileSync("e2e/auth.state.json", JSON.stringify(state, null, 2));
console.log(`wrote e2e/auth.state.json (baseURL ${baseURL})`);
