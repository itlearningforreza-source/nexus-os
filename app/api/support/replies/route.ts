import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";

import { logAudit } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { clientIp } from "@/lib/client-ip";
import { qAll, qGet, qRun } from "@/lib/db-client";
import { hasPermission } from "@/lib/permissions";
import { parseJsonBody, parseQuery, uuid } from "@/lib/validation";

const ticketIdQuerySchema = z.object({ ticket_id: uuid });
const createReplySchema = z.object({
  ticket_id: uuid,
  body: z.string().trim().min(1).max(5000),
});

function unauthorized() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

function forbidden(permission: string) {
  return NextResponse.json({ error: "Forbidden", permission }, { status: 403 });
}

function notFound() {
  return NextResponse.json({ error: "Not found" }, { status: 404 });
}

export async function GET(req: Request) {
  const user = await requireUser();
  if (!user) return unauthorized();
  if (!hasPermission(user.role, "support.ticket.read")) return forbidden("support.ticket.read");

  const query = parseQuery(new URL(req.url), ticketIdQuerySchema);
  if (!query.ok) return query.response;

  const { ticket_id } = query.data;
  const ticket = await qGet("SELECT id FROM tickets WHERE id = ? AND organization_id = ?", [
    ticket_id,
    user.organization_id,
  ]);
  if (!ticket) return notFound();

  const replies = await qAll(
    `SELECT r.*, u.name author_name, u.avatar_color
     FROM ticket_replies r
     LEFT JOIN users u ON u.id = r.user_id
     WHERE r.ticket_id = ? AND r.organization_id = ?
     ORDER BY r.created_at ASC, r.id ASC`,
    [ticket_id, user.organization_id],
  );

  return NextResponse.json({ replies });
}

export async function POST(req: Request) {
  const user = await requireUser();
  if (!user) return unauthorized();
  if (!hasPermission(user.role, "support.ticket.update")) {
    return forbidden("support.ticket.update");
  }

  const body = await parseJsonBody(req, createReplySchema);
  if (!body.ok) return body.response;

  const { ticket_id, body: replyBody } = body.data;
  const ticket = await qGet("SELECT id FROM tickets WHERE id = ? AND organization_id = ?", [
    ticket_id,
    user.organization_id,
  ]);
  if (!ticket) return notFound();

  const replyId = randomUUID();
  await qRun(
    `INSERT INTO ticket_replies (id, organization_id, ticket_id, user_id, body)
     VALUES (?, ?, ?, ?, ?)`,
    [replyId, user.organization_id, ticket_id, user.id, replyBody],
  );

  logAudit(user, "Create", "ticket_replies", replyId, clientIp(req));

  const reply = await qGet(
    `SELECT r.*, u.name author_name, u.avatar_color
     FROM ticket_replies r
     LEFT JOIN users u ON u.id = r.user_id
     WHERE r.id = ? AND r.organization_id = ?`,
    [replyId, user.organization_id],
  );

  return NextResponse.json({ ok: true, reply }, { status: 201 });
}
