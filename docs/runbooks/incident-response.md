# Runbook — Incident Response (Nexus OS)

## Triage steps

1. Check `GET /api/health` (liveness + DB latency + memory). If unhealthy: restart first, then DB.
2. Look at `x-request-id` / `x-trace-id` on failing requests in logs (`LOG_LEVEL=debug` locally).
3. If `/api/health` reports `degraded`: check `lib/logger.ts` output and `npm run db:pg:health` (PG mode).
4. Route-specific errors: read route (logs have `operation`, `table`).

## Escalation

See PagerDuty (add runbook owner name + channel there).
