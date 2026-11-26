/**
 * Nexus OS — AI governance pipeline tests (Phase 8).
 *
 * PROPOSE -> VALIDATE -> AUTHORIZE -> EXECUTE -> VERIFY -> RECORD_EVIDENCE:
 * validate rejects unknown tools, authorize uses checkAccess per tool->module resource,
 * pipeline denies on unauthorized tools without executing them.
 */
import { describe, it, expect, beforeAll, vi } from "vitest";
import { validateToolCall, authorizeToolCall, governancePipeline, AI_TOOL_RESOURCES } from "../../lib/ai/governance";
import { ANALYTICS_TOOLS } from "../../lib/ai/llm";
import fs from "fs";
import os from "os";
import path from "path";

// The pipeline executes deterministic analytics over the real DB — unmock the
// global setup's @/lib/db and point it at a temp database.
vi.unmock("@/lib/db");
vi.unmock("@/lib/api");

let tmpDir: string;
beforeAll(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-ai-governance-"));
  process.env.DATABASE_PATH = path.join(tmpDir, "test.db");
});

describe("AI tool governance (Phase 8)", () => {
  it("validateToolCall: accepts whitelisted tools with object arguments", () => {
    const call = { name: ANALYTICS_TOOLS[0].name, arguments: {}, id: "1" };
    expect(validateToolCall(call).ok).toBe(true);
  });

  it("validateToolCall: rejects unknown tools", () => {
    const res = validateToolCall({ name: "delete_everything", arguments: {}, id: "2" });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.status).toBe(400);
  });

  it("validateToolCall: rejects non-object arguments", () => {
    expect(validateToolCall({ name: ANALYTICS_TOOLS[0].name, arguments: null, id: "3" }).ok).toBe(false);
  });

  it("authorizeToolCall follows the role matrix for every role (all AI tools are read-only)", async () => {
    const call = { name: "top_customers", arguments: {}, id: "4b" };
    const owner = { id: "u1", organization_id: "o1", role: "owner" };
    const viewer = { id: "u2", organization_id: "o1", role: "viewer" };
    expect((await authorizeToolCall(owner, call)).ok).toBe(true);
    expect((await authorizeToolCall(viewer, call)).ok).toBe(true); // viewer reads
  });

  it("authorizeToolCall: denies when there is no permission (null role)", async () => {
    const call = { name: "top_customers", arguments: {}, id: "4c" };
    const denied = await authorizeToolCall({ organization_id: "o1" }, call);
    expect(denied.ok).toBe(false);
    if (!denied.ok) {
      expect(denied.status).toBe(403);
      expect(denied.permission).toBe("crm.contact.read");
    }
  });

  it("governancePipeline: invalid tool -> { invalid }", async () => {
    const outcome = await governancePipeline({ organization_id: "o1", role: "owner" }, { name: "bogus", arguments: {}, id: "5" });
    expect(outcome.invalid).toBeDefined();
  });

  it("governancePipeline: denies when there is no permission (null role)", async () => {
    const outcome = await governancePipeline(
      { organization_id: "o1" },
      { name: "evaluate_business_health", arguments: {}, id: "6" }
    );
    expect(outcome.denied).toBeDefined();
    if (outcome.denied) expect(outcome.denied.permission).toBe("dashboard.read");
  });

  it("governancePipeline: authorized tool executes -> { executed } with real data", async () => {
    const outcome = await governancePipeline(
      { organization_id: "o1", role: "owner" },
      { name: "overdue_invoices", arguments: {}, id: "7" }
    );
    expect(outcome.executed).toBeDefined();
    if (outcome.executed) {
      expect(outcome.executed.toolCallId).toBe("7");
      expect(Array.isArray(outcome.executed.result.sources)).toBe(true);
    }
  });

  it("governancePipeline: viewer is allowed read analytics (matrix)", async () => {
    const outcome = await governancePipeline(
      { organization_id: "o1", role: "viewer" },
      { name: "overdue_invoices", arguments: {}, id: "8" }
    );
    expect(outcome.executed).toBeDefined();
  });

  it("AI_TOOL_RESOURCES maps every whitelisted tool to a module", () => {
    for (const tool of ANALYTICS_TOOLS) {
      expect(AI_TOOL_RESOURCES[tool.name]).toBeTruthy();
    }
  });
});
