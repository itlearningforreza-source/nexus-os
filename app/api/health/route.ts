import { NextResponse } from "next/server";
import { getAdapter } from "@/lib/db-unified";
import { logger, logApiRequest } from "@/lib/logger";

export async function GET(req: Request) {
  const start = Date.now();
  const heap = process.memoryUsage();
  logApiRequest(req as any);
  let db: any = { ok: false, error: "not-queried" };
  try {
    db = await getAdapter().then((a) => a.healthCheck());
  } catch (err) {
    db = { ok: false, error: String(err) };
  }
  const extra: Record<string, unknown> = {};
  try {
    if (process.env.USE_POSTGRES === "true") {
      const adapter = (await getAdapter()) as { pool?: { totalCount: number; waiting: number } | null };
      extra.pool = adapter.pool?.totalCount ?? null;
      extra.active = adapter.pool?.totalCount
        ? adapter.pool.totalCount - adapter.pool.waiting
        : null;
    }
  } catch {
    // pool metrics not available
  }
  return NextResponse.json({
    status: db.ok ? "ok" : "degraded",
    service: "nexus-os",
    env: process.env.NODE_ENV,
    stage: process.env.STAGE || "dev",
    uptime: process.uptime(),
    memory: {
      rss: heap.rss,
      heapUsed: heap.heapUsed,
      heapTotal: heap.heapTotal,
    },
    db,
    latencyMs: Date.now() - start,
    timestamp: new Date().toISOString(),
    ...extra,
  });
}

// Readiness: used by orchestrators (and CI smoke tests).
export function HEAD(): Response {
  return new Response(null, { status: 200 });
}

export async function POST(req: Request) {
  void req;
  logger.info("health POST probe");
  return NextResponse.json({ ok: true });
}
