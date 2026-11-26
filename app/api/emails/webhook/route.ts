/**
 * Nexus OS — Email delivery webhooks (Phase 9).
 *
 * Resend-style delivery callbacks: message.bounced / delivery.delivered /
 * delivery.failed. Updates the email's delivery status idempotently — only
 * the email ID from the provider is trusted as a key.
 */
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

const STATUS_BY_EVENT: Record<string, string> = {
  "message.bounced": "bounced",
  "delivery.delivered": "delivered",
  "delivery.failed": "failed",
  "bounced": "bounced",
  "delivered": "delivered",
  "failed": "failed",
};

export async function POST(req: Request) {
  let body: any = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const eventType = body?.type || body?.data?.type || "";
  const status = STATUS_BY_EVENT[eventType];
  const emailId = body?.data?.id || body?.message?.id;

  if (status && emailId) {
    const db = getDb();
    db.prepare("UPDATE emails SET delivery_status = ?, failure_reason = ? WHERE id = ?").run(
      status,
      status === "bounced" || status === "failed" ? String(eventType) : null,
      emailId
    );
  }

  return NextResponse.json({ ok: true });
}
