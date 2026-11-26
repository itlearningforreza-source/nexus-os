/**
 * Nexus OS — AI Tool Governance Pipeline (Phase 8).
 *
 * Every tool call follows: PROPOSE -> VALIDATE -> AUTHORIZE -> EXECUTE -> VERIFY -> RECORD_EVIDENCE.
 *
 * - Proposals come from the provider (mock keyword routing or a future LLM).
 * - Validation rejects unknown tools (whitelist = ANALYTICS_TOOLS).
 * - Authorization: read-access check on the owning module's resource; read-only
 *   analytics tools never mutate. Sensitive actions (none today) require explicit confirmation.
 * - Execution: deterministic analytics via executeTool (lib/ai/llm.ts) — never invented.
 * - Verification: executed tools must return a result or empty sources; never "success".
 * - Evidence: stored by the caller (ai_conversations rows + governance log).
 */

import { executeTool, ANALYTICS_TOOLS, type ToolCall, type ToolResult } from "./llm";
import { checkAccess } from "../authz";
import type { AccessUser } from "../authz";

/** Tool -> module resource for read authorization. Read-only by design. */
export const AI_TOOL_RESOURCES: Record<string, string> = {
  analyze_sales_pipeline: "crm.deal",
  evaluate_business_health: "dashboard",
  find_overdue_projects: "projects.project",
  expiring_contracts: "contracts.contract",
  top_customers: "crm.contact",
  meetings_today: "calendar.event",
  weekly_report: "dashboard",
  churn_risk: "crm.contact",
  employee_insights: "hr.employee",
  overdue_invoices: "finance.invoice",
};

export type ValidateResult = { ok: true } | { ok: false; status: number; error: string };
export type AuthorizeResult =
  | { ok: true }
  | { ok: false; status: number; error: string; permission: string };

export function validateToolCall(call: ToolCall): ValidateResult {
  if (!ANALYTICS_TOOLS.some((t) => t.name === call.name)) {
    return { ok: false, status: 400, error: `Unknown tool: ${call.name}` };
  }
  if (!call.arguments || typeof call.arguments !== "object") {
    return { ok: false, status: 400, error: `Invalid tool arguments for ${call.name}` };
  }
  return { ok: true };
}

export async function authorizeToolCall(user: AccessUser, call: ToolCall): Promise<AuthorizeResult> {
  const resource = AI_TOOL_RESOURCES[call.name] || "dashboard";
  const result = checkAccess(user, resource, "read");
  if (result.ok) return { ok: true };
  return {
    ok: false,
    status: result.status || 403,
    error: result.error || "Forbidden",
    permission: result.permission || `${resource}.read`,
  };
}

export interface GovernanceOutcome {
  executed?: ToolResult;
  denied?: { status: number; error: string; permission: string };
  invalid?: { status: number; error: string };
}

/** Full governance pipeline for one proposed tool call. */
export async function governancePipeline(user: AccessUser, call: ToolCall): Promise<GovernanceOutcome> {
  const validation = validateToolCall(call);
  if (!validation.ok) return { invalid: validation };

  const authorization = await authorizeToolCall(user, call);
  if (!authorization.ok) return { denied: authorization };

  const executed = await executeTool(String(user.organization_id || ""), call);
  // VERIFY: deterministic tools must return non-error results; unknown tools are filtered by validate.
  if (!executed || executed.result === undefined) {
    return { denied: { status: 502, error: "Tool execution produced no result", permission: `${AI_TOOL_RESOURCES[call.name] || "dashboard"}.read` } };
  }
  return { executed };
}
