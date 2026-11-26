// LLM Integration Layer
// Provides provider abstraction, tool calling, and governance
// Deterministic analytics are exposed as tools the LLM can call

import { analyzeSalesPipeline, evaluateBusinessHealth, findOverdueProjects, expiringContracts, topCustomers, meetingsToday, weeklyReport, churnRisk, employeeInsights, overdueInvoices, AnalyticsResult } from "./analytics";

export type AIProvider = "openai" | "anthropic" | "mock";

export interface ToolDefinition {
  name: string;
  description: string;
  parameters: {
    type: "object";
    properties: Record<string, { type: string; description: string }>;
    required: string[];
  };
}

export interface ToolCall {
  name: string;
  arguments: Record<string, unknown>;
  id: string;
}

export interface ToolResult {
  toolCallId: string;
  result: AnalyticsResult;
}

export interface LLMMessage {
  role: "system" | "user" | "assistant" | "tool";
  content?: string;
  toolCalls?: ToolCall[];
  toolCallId?: string;
  name?: string;
}

export interface LLMResponse {
  message: LLMMessage;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  cost?: number;
  deterministic?: boolean;
  provider?: string;
}

/**
 * Available analytics tools for LLM function calling
 */
export const ANALYTICS_TOOLS: ToolDefinition[] = [
  {
    name: "analyze_sales_pipeline",
    description: "Analyze sales pipeline: total value, open deals, win rate, high-probability deals, top opportunities",
    parameters: { type: "object", properties: {}, required: [] },
  },
  {
    name: "evaluate_business_health",
    description: "Comprehensive company health: revenue, pipeline, projects, tasks, tickets, contracts, invoices, employees",
    parameters: { type: "object", properties: {}, required: [] },
  },
  {
    name: "find_overdue_projects",
    description: "Find projects past their end date with status and progress",
    parameters: { type: "object", properties: {}, required: [] },
  },
  {
    name: "expiring_contracts",
    description: "Find contracts expiring within 60 days with values",
    parameters: { type: "object", properties: {}, required: [] },
  },
  {
    name: "top_customers",
    description: "Top customers by open pipeline value",
    parameters: { type: "object", properties: {}, required: [] },
  },
  {
    name: "meetings_today",
    description: "Get today's meetings with times and types",
    parameters: { type: "object", properties: {}, required: [] },
  },
  {
    name: "weekly_report",
    description: "Generate weekly activity report: tasks, deals, contacts, tickets",
    parameters: { type: "object", properties: {}, required: [] },
  },
  {
    name: "churn_risk",
    description: "Analyze customer churn risk: critical/at-risk accounts and revenue exposure",
    parameters: { type: "object", properties: {}, required: [] },
  },
  {
    name: "employee_insights",
    description: "Employee analytics: headcount, departments, salaries, leave status",
    parameters: { type: "object", properties: {}, required: [] },
  },
  {
    name: "overdue_invoices",
    description: "Find overdue invoices with amounts and due dates",
    parameters: { type: "object", properties: {}, required: [] },
  },
];

/**
 * Execute a tool call against deterministic analytics
 */
export async function executeTool(orgId: string, toolCall: ToolCall): Promise<ToolResult> {
  let result: AnalyticsResult;
  
  switch (toolCall.name) {
    case "analyze_sales_pipeline":
      result = analyzeSalesPipeline(orgId);
      break;
    case "evaluate_business_health":
      result = evaluateBusinessHealth(orgId);
      break;
    case "find_overdue_projects":
      result = findOverdueProjects(orgId);
      break;
    case "expiring_contracts":
      result = expiringContracts(orgId);
      break;
    case "top_customers":
      result = topCustomers(orgId);
      break;
    case "meetings_today":
      result = meetingsToday(orgId);
      break;
    case "weekly_report":
      result = weeklyReport(orgId);
      break;
    case "churn_risk":
      result = churnRisk(orgId);
      break;
    case "employee_insights":
      result = employeeInsights(orgId);
      break;
    case "overdue_invoices":
      result = overdueInvoices(orgId);
      break;
    default:
      result = { text: "Unknown tool: " + toolCall.name, sources: [] };
  }
  
  return { toolCallId: toolCall.id, result };
}

/**
 * System prompt for the AI assistant
 */
export const SYSTEM_PROMPT = `You are the Nexus OS AI Assistant, an intelligent business analyst with access to real-time company data through deterministic analytics tools.

You have access to the following tools that query live business data:
- analyze_sales_pipeline: Sales pipeline value, stages, win rates, top deals
- evaluate_business_health: Complete company health across revenue, projects, tasks, HR, support
- find_overdue_projects: Projects past due date
- expiring_contracts: Contracts expiring within 60 days
- top_customers: Customers ranked by open pipeline
- meetings_today: Today's scheduled meetings
- weekly_report: Weekly activity summary
- churn_risk: Customer health and revenue at risk
- employee_insights: Headcount, departments, compensation
- overdue_invoices: Unpaid invoices past due date

Guidelines:
1. ALWAYS use tools for factual questions - never guess or hallucinate numbers
2. When users ask for analysis, call the appropriate tool(s) first
3. Present data clearly with sources cited
4. Offer actionable insights based on the data
5. If a tool fails, acknowledge it and try alternative approaches
6. For "what if" or predictive questions, clearly label as speculation
7. Never invent data - if tools don't have it, say so

Response format:
- Start with a brief summary
- Present key metrics with formatting
- Include "Sources:" section listing data sources
- End with suggested follow-up actions if relevant`;

/** Governance hook invoked per proposed tool call before execution. */
export interface ChatHooks {
  /** Return { ok: false } to veto the tool call. */
  beforeExecute?: (_call: ToolCall) => Promise<{ ok: boolean; status?: number; error?: string; permission?: string }>;
  /** Optional retry wrapper (use for timeouts). */
  timeoutMs?: number;
}

/**
 * Mock LLM provider for development/testing
 * In production, replace with OpenAI/Anthropic integration
 *
 * Label accuracy (product honesty): this provider is keyword-based and deterministic —
 * it executes the whitelist of analytics tools and produces a summary from their
 * real database results. It never invents figures.
 */
export class MockLLMProvider {
  async chat(messages: LLMMessage[], orgId: string, _hooks?: ChatHooks): Promise<LLMResponse> {
    const lastMessage = messages[messages.length - 1];
    const userQuery = lastMessage.content?.toLowerCase() || "";
    
    // Simple keyword-based routing to tools (mock behavior)
    const toolCalls: ToolCall[] = [];
    
    if (userQuery.includes("sales") || userQuery.includes("pipeline") || userQuery.includes("deal")) {
      toolCalls.push({ id: "call_1", name: "analyze_sales_pipeline", arguments: {} });
    }
    if (userQuery.includes("health") || userQuery.includes("overview") || userQuery.includes("company")) {
      toolCalls.push({ id: "call_2", name: "evaluate_business_health", arguments: {} });
    }
    if (userQuery.includes("overdue") && userQuery.includes("project")) {
      toolCalls.push({ id: "call_3", name: "find_overdue_projects", arguments: {} });
    }
    if (userQuery.includes("contract") && userQuery.includes("expir")) {
      toolCalls.push({ id: "call_4", name: "expiring_contracts", arguments: {} });
    }
    if (userQuery.includes("top") && (userQuery.includes("customer") || userQuery.includes("account"))) {
      toolCalls.push({ id: "call_5", name: "top_customers", arguments: {} });
    }
    if (userQuery.includes("meeting") || userQuery.includes("calendar") || userQuery.includes("today")) {
      toolCalls.push({ id: "call_6", name: "meetings_today", arguments: {} });
    }
    if (userQuery.includes("week") || userQuery.includes("report")) {
      toolCalls.push({ id: "call_7", name: "weekly_report", arguments: {} });
    }
    if (userQuery.includes("churn") || userQuery.includes("risk") || userQuery.includes("at risk")) {
      toolCalls.push({ id: "call_8", name: "churn_risk", arguments: {} });
    }
    if (userQuery.includes("employee") || userQuery.includes("staff") || userQuery.includes("team") || userQuery.includes("people")) {
      toolCalls.push({ id: "call_9", name: "employee_insights", arguments: {} });
    }
    if (userQuery.includes("invoice") && userQuery.includes("overdue")) {
      toolCalls.push({ id: "call_10", name: "overdue_invoices", arguments: {} });
    }
    
    // If no specific tool matched, run all analytics
    if (toolCalls.length === 0) {
      toolCalls.push({ id: "call_all", name: "evaluate_business_health", arguments: {} });
    }
    
    // Execute tools (with optional governance veto)
    const toolResults: ToolResult[] = [];
    for (const tc of toolCalls) {
      if (_hooks?.beforeExecute) {
        const authz = await _hooks.beforeExecute(tc);
        if (!authz.ok) {
          toolResults.push({
            toolCallId: tc.id,
            result: { text: `Tool call vetoed: ${authz.error || "forbidden"}`, sources: [] },
          });
          continue;
        }
      }
      toolResults.push(await executeTool(orgId, tc));
    }
    
    // Build response
    let responseText = "";
    const allSources = new Set<string>();
    
    for (const tr of toolResults) {
      responseText += tr.result.text + "\n\n";
      tr.result.sources.forEach(s => allSources.add(s));
    }
    
    responseText += "Sources: " + Array.from(allSources).join(", ");
    
    return {
      message: { role: "assistant", content: responseText.trim() },
      deterministic: true,
      provider: "deterministic",
    };
  }
}

/**
 * Factory to get LLM provider
 */
export function getLLMProvider(_provider: AIProvider = "mock"): MockLLMProvider {
  // In production, return actual provider implementations
  // switch (provider) {
  //   case "openai": return new OpenAIProvider();
  //   case "anthropic": return new AnthropicProvider();
  //   default: return new MockLLMProvider();
  // }
  return new MockLLMProvider();
}
