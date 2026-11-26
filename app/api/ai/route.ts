import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getLLMProvider, SYSTEM_PROMPT, LLMMessage } from "@/lib/ai/llm";
import { governancePipeline } from "@/lib/ai/governance";
import crypto from "crypto";

export async function POST(req: Request) {
  const user = await requireUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  
  let body: any = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  
  const { message, history } = body || {};
  const orgId = user.organization_id;
  const provider = getLLMProvider(process.env.AI_PROVIDER as any || "mock");
  
  // Build conversation history
  const messages: LLMMessage[] = [
    { role: "system", content: SYSTEM_PROMPT },
  ];
  
  // Add previous conversation history if provided
  if (Array.isArray(history)) {
    for (const msg of history.slice(-10)) { // Last 10 messages for context
      if (msg.role && msg.content) {
        messages.push({ role: msg.role, content: msg.content });
      }
    }
  }
  
  // Add current user message
  messages.push({ role: "user", content: String(message || "") });
  
  try {
    // Call LLM with tools. Governance hooks authorize every proposed tool call
    // before execution; a timeout bounds how long a hung provider can block.
    const chat = provider.chat(messages, orgId, {
      beforeExecute: (call) => governanceAuthorize(user, call),
    });
    const response = await Promise.race([
      chat,
      new Promise<never>((_resolve, reject) => {
        const t = setTimeout(() => reject(new Error("AI provider timed out")), 15_000);
        if (typeof t === "object" && t && typeof t.unref === "function") t.unref();
      }),
    ]);

    // Store conversation in database
    const db = getDb();
    const userMsgId = crypto.randomUUID();
    db.prepare(
      "INSERT INTO ai_conversations (id, organization_id, user_id, role, content, created_at) VALUES (?, ?, ?, 'user', ?, datetime('now'))"
    ).run(userMsgId, orgId, user.id, String(message || ""));
    
    const assistantMsgId = crypto.randomUUID();
    db.prepare(
      "INSERT INTO ai_conversations (id, organization_id, user_id, role, content, meta, created_at) VALUES (?, ?, ?, 'assistant', ?, ?, datetime('now'))"
    ).run(assistantMsgId, orgId, user.id, response.message.content || "", JSON.stringify({ 
      sources: extractSources(response.message.content || ""),
      usage: response.usage,
      cost: response.cost,
    }));
    
    return NextResponse.json({ 
      answer: response.message.content,
      sources: extractSources(response.message.content || ""),
      usage: response.usage,
      // Truthful labeling: mock providers are deterministic business insights over live data.
      provider: provider.constructor.name || "unknown",
      deterministic: provider.constructor.name === "MockLLMProvider",
    });
  } catch (error) {
    console.error("AI error:", error);
    return NextResponse.json({ error: "AI processing failed" }, { status: 500 });
  }
}

async function governanceAuthorize(user: any, call: any): Promise<{ ok: boolean; error?: string; permission?: string }> {
  const outcome = await governancePipeline(user, call);
  if (outcome.denied) {
    return { ok: false, error: outcome.denied.error, permission: outcome.denied.permission };
  }
  if (outcome.invalid) {
    return { ok: false, error: outcome.invalid.error };
  }
  return { ok: true };
}

function extractSources(text: string): string[] {
  const match = text.match(/Sources:\s*(.+)$/);
  if (!match) return [];
  return match[1].split(",").map(s => s.trim()).filter(Boolean);
}

export async function GET() {
  const user = await requireUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const db = getDb();
  const history = db
    .prepare("SELECT role, content, meta FROM ai_conversations WHERE organization_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 20")
    .all(user.organization_id, user.id) as any[];
  return NextResponse.json({ history: history.reverse() });
}
