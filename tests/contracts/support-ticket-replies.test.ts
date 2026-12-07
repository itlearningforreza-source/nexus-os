import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  qAll: vi.fn(),
  qGet: vi.fn(),
  qRun: vi.fn(),
  requireUser: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({ requireUser: db.requireUser }));
vi.mock("@/lib/db-client", () => ({ qAll: db.qAll, qGet: db.qGet, qRun: db.qRun }));
vi.mock("@/lib/client-ip", () => ({ clientIp: vi.fn(() => "127.0.0.1") }));

const { GET, POST } = await import("../../app/api/support/replies/route");

const ticketId = "11111111-1111-4111-8111-111111111111";
const organizationId = "22222222-2222-4222-8222-222222222222";
const userId = "33333333-3333-4333-8333-333333333333";

function request(method = "GET", body?: unknown) {
  return new Request(
    `http://localhost/api/support/replies${method === "GET" ? `?ticket_id=${ticketId}` : ""}`,
    {
      method,
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
  );
}

function member(role = "member") {
  return { id: userId, organization_id: organizationId, role, name: "Support Agent" };
}

beforeEach(() => {
  vi.clearAllMocks();
  db.requireUser.mockResolvedValue(member());
  db.qAll.mockResolvedValue([]);
  db.qGet.mockResolvedValue(undefined);
  db.qRun.mockResolvedValue({ changes: 1 });
});

describe("support ticket replies API", () => {
  it("requires authentication", async () => {
    db.requireUser.mockResolvedValue(null);
    const response = await GET(request());
    expect(response.status).toBe(401);
    expect(db.qGet).not.toHaveBeenCalled();
  });

  it("lists replies only after finding the ticket inside the caller organization", async () => {
    db.qGet.mockResolvedValueOnce({ id: ticketId });
    db.qAll.mockResolvedValueOnce([
      { id: "reply-1", ticket_id: ticketId, body: "Real reply", author_name: "Support Agent" },
    ]);

    const response = await GET(request());
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.replies).toHaveLength(1);
    expect(db.qGet).toHaveBeenCalledWith(
      "SELECT id FROM tickets WHERE id = ? AND organization_id = ?",
      [ticketId, organizationId],
    );
    expect(db.qAll).toHaveBeenCalledWith(expect.stringContaining("r.organization_id = ?"), [
      ticketId,
      organizationId,
    ]);
  });

  it("returns not found for a missing or foreign-organization ticket", async () => {
    const response = await GET(request());
    expect(response.status).toBe(404);
    expect(db.qAll).not.toHaveBeenCalled();
    expect(db.qGet).toHaveBeenCalledWith(expect.any(String), [ticketId, organizationId]);
  });

  it("rejects malformed ticket ids and invalid query shapes", async () => {
    const response = await GET(
      new Request("http://localhost/api/support/replies?ticket_id=not-a-uuid"),
    );
    expect(response.status).toBe(400);
    expect(db.qGet).not.toHaveBeenCalled();
  });

  it("creates a trimmed reply scoped to the authenticated user and organization", async () => {
    db.qGet.mockResolvedValueOnce({ id: ticketId }).mockResolvedValueOnce({
      id: "44444444-4444-4444-8444-444444444444",
      organization_id: organizationId,
      ticket_id: ticketId,
      user_id: userId,
      body: "Real reply",
      created_at: "2026-12-07 00:00:00",
      author_name: "Support Agent",
    });

    const response = await POST(
      request("POST", {
        ticket_id: ticketId,
        body: "  Real reply  ",
        organization_id: "attacker-controlled-org",
      }),
    );
    const payload = await response.json();

    expect(response.status).toBe(201);
    expect(payload.ok).toBe(true);
    expect(db.qRun).toHaveBeenCalledTimes(1);

    const insertCall = db.qRun.mock.calls[0] as [string, unknown[]];
    expect(insertCall[0]).toContain("INSERT INTO ticket_replies");
    expect(insertCall[1].slice(1)).toEqual([organizationId, ticketId, userId, "Real reply"]);
    expect(insertCall[1]).not.toContain("attacker-controlled-org");
  });

  it("rejects empty and oversized replies before touching the database", async () => {
    for (const body of ["", "   ", "x".repeat(5001)]) {
      vi.clearAllMocks();
      db.requireUser.mockResolvedValue(member());
      const response = await POST(request("POST", { ticket_id: ticketId, body }));
      expect(response.status).toBe(400);
      expect(db.qGet).not.toHaveBeenCalled();
      expect(db.qRun).not.toHaveBeenCalled();
    }
  });

  it("does not create replies on foreign-organization or missing tickets", async () => {
    const response = await POST(request("POST", { ticket_id: ticketId, body: "Real reply" }));
    expect(response.status).toBe(404);
    expect(db.qRun).not.toHaveBeenCalled();
  });

  it("requires permission to reply", async () => {
    db.requireUser.mockResolvedValue(member("viewer"));
    const response = await POST(request("POST", { ticket_id: ticketId, body: "Real reply" }));
    expect(response.status).toBe(403);
    expect(db.qGet).not.toHaveBeenCalled();
    expect(db.qRun).not.toHaveBeenCalled();
  });
});
