import { getCurrentUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import { SupportClient } from "./support-client";
import { qAll, qGet, qRun } from "@/lib/db-client";

export const dynamic = "force-dynamic";

export default async function SupportPage({
  searchParams,
}: {
  searchParams: Promise<{ create?: string }>;
}) {
  const { create } = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const tickets = (await qAll(
    `SELECT t.*, c.name company_name, u.name assignee_name, u.avatar_color
     FROM tickets t
     LEFT JOIN companies c ON c.id = t.company_id
     LEFT JOIN users u ON u.id = t.assignee_id
     WHERE t.organization_id = ? ORDER BY t.created_at DESC`,
    [user.organization_id],
  )) as any[];
  const counts = (await qGet(
    `SELECT
      SUM(CASE WHEN status IN ('Open','In Progress','Waiting') THEN 1 ELSE 0 END) open,
      SUM(CASE WHEN priority = 'Critical' AND status NOT IN ('Resolved','Closed') THEN 1 ELSE 0 END) critical,
      SUM(CASE WHEN status = 'Resolved' THEN 1 ELSE 0 END) resolved,
      SUM(CASE WHEN EXISTS (
        SELECT 1 FROM ticket_replies tr
        WHERE tr.ticket_id = tickets.id AND tr.organization_id = tickets.organization_id
      ) THEN 1 ELSE 0 END) responded
     FROM tickets WHERE tickets.organization_id = ?`,
    [user.organization_id],
  )) as any;
  const byStatus = (await qAll(
    "SELECT status, COUNT(*) c FROM tickets WHERE organization_id = ? GROUP BY status",
    [user.organization_id],
  )) as any[];

  return (
    <SupportClient
      tickets={tickets}
      counts={counts}
      byStatus={byStatus}
      initialCreateOpen={create === "true"}
    />
  );
}
