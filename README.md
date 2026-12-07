# Nexus OS

> One Platform. One Workspace. One Company Operating System.

**Status: Beta / NOT READY FOR PUBLIC PAID LAUNCH.** No "100% secure"/"bug-free"/"enterprise certified". Evidence-based readiness in [`docs/PRODUCTION_READINESS_AUDIT.md`](docs/PRODUCTION_READINESS_AUDIT.md). **No production deploy performed.**

Modular-monolith SaaS: **Next.js 16 + TypeScript strict + React 18 + Tailwind**. **Production DB = PostgreSQL** (SQLite local/dev/demo only).

## Features (honest)

Dashboard; CRM; Sales; Projects/Tasks; Documents; Office (Writer/Spreadsheet sandboxed-formula/Presentation); HR; **Finance Lite** (not certified accounting); Support (tickets + conversation replies); Legal; IT; Marketing; Chat (+optional realtime); Calendar; Knowledge; Analytics; Automation (DB jobs); **AI Assistant** (real provider **or honest disabled**; read-only tenant tools + governance; not fake); Inbox/Email; Admin/Settings; **Billing** (server plans; lifecycle; feature gating; idempotent webhooks; Stripe/Xendit adapters; **no card storage**; honest `payments_disabled`); API keys. See [`docs/PRODUCT_FEATURE_MATRIX.md`](docs/PRODUCT_FEATURE_MATRIX.md).

## Quick start (local, SQLite)

```bash
npm ci
cp .env.example .env          # set AUTH_SECRET (openssl rand -hex 32)
npm run setup                 # schema + optional seed
npm run dev                   # http://localhost:3000
```

## Production (PostgreSQL)

```bash
USE_POSTGRES=true DATABASE_URL=postgres://... AUTH_SECRET=... npm ci
npm run migration:migrate     # migrations/postgres + advisory lock; additive
npm run build && npm start
```

See [`docs/PRODUCTION_DEPLOYMENT.md`](docs/PRODUCTION_DEPLOYMENT.md), [`.env.example`](.env.example), [`docs/ENVIRONMENT_VARIABLES.md`](docs/ENVIRONMENT_VARIABLES.md). Env validated at startup; **production refuses weak `AUTH_SECRET`/missing `DATABASE_URL`.**

## Verify

```bash
npm run typecheck && npx eslint . --max-warnings=0 && npm run format:check
npm run test:unit             # 183 vitest
node scripts/test-formula.mjs
node scripts/test-api.mjs     # 56 API + tenant + security (run against a server; verified on PostgreSQL)
npx playwright test           # E2E
npm audit --audit-level=high
npm run build
```

CI `.github/workflows/ci.yml` runs all blocking; PG+SQLite matrix; no `|| echo skipped`; no `continue-on-error` on security.

## Docs

`docs/ARCHITECTURE.md`, `PRODUCTION_READINESS_AUDIT`, `SECURITY_ASSESSMENT`, `PRODUCTION_DEPLOYMENT`, `ENVIRONMENT_VARIABLES`, `DATABASE_MIGRATION`, `DISASTER_RECOVERY`, `RELEASE_CHECKLIST`, `RELEASE_RUNBOOK`, `ROLLBACK_RUNBOOK`, `PRODUCT_FEATURE_MATRIX`, `PRODUCTION_COST_ESTIMATE`, `INCIDENT_RESPONSE`, `PRIVACY_AND_DATA`, `CHANGELOG.md`. Legal drafts at `/terms /privacy ...` (**require legal review**).

## Not claimed

No compliance certification; no guaranteed uptime; no production deploy; Finance Lite not accounting-certified; AI not infallible; billing requires provider keys.
