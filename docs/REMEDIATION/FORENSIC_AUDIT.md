# Nexus OS — Forensic Audit Report

## Phase Zero: Repository Forensic Audit

**Audit Date:** 2026-11-20
**Repository:** https://github.com/itlearningforreza-source/nexus-os
**Branch:** `master` (verified: `git branch` → `master`; no `main`, no `develop`)
**Latest Commit:** `460f2ae` — `feat: add Phase 4 auth hardening (MFA/SSO/magic links), real-time server, S3 storage, and PostgreSQL migration infrastructure`

> NOTE: `develop` and `main` do not exist. Production branch is `master`. CI triggers must target `master` (finding F-CI-01).

**Method:** every claim was independently verified against the working tree and last commit, not the stale `PHASE_ZERO_AUDIT_REPORT.md` / `PHASE_*_SUMMARY.md` files. Those are documentation only; several of their "critical" findings are already addressed by 2026 commits.

---

## 1. Architecture Map

```
┌──────────────────────────────────────────────────────────────────┐
│  Next.js 14 App Router (app pages, app/api, middleware.ts)       │
├──────────────────────────────────────────────────────────────────┤
│  API Routes (33) — auth, crm, projects, tasks, finance, hr,      │
│  support, documents, office, ai, emails, search, settings,       │
│  automations, calendar, chat, it, legal, marketing, knowledge,   │
│  upload, notifications, feature-flags, health                    │
├──────────────────────────────────────────────────────────────────┤
│  lib/* — Application Services & Repositories                     │
│    db.ts (SQLite default; throws when USE_POSTGRES=true),        │
│    db-postgres.ts (pg Pool adapter mimicking sqlite API),        │
│    schema.ts (idempotent migrate), schema.sql (source of truth,  │
│    35 tables), auth.ts (JWT + session rotation + revocation),    │
│    permissions.ts (role matrix), auth-mfa.ts (TOTP + QR codes),  │
│    auth-sso.ts (SAML config-level), rate-limit.ts (Redis+memory  │
│    shared stores, atomic EVAL sliding-window),                   │
│    storage.ts (S3-compatible + local fallback, validation,       │
│    signed URLs, tenant-key assertion),                           │
│    email/provider.ts, jobs.ts (durable job queue + worker),      │
│    migrate-postgres.ts (PostgresMigrator + createMigrationFile), │
│    data-access.ts (SqlExecutor), crud.ts (generic CRUD handlers),│
│    api.ts (helpers + structured audit logging), logger.ts (pino  │
│    + request logging), client-ip.ts, ai/analytics.ts             │
│    (deterministic), ai/llm.ts (provider abstraction),            │
│    sheet.ts (formula engine), office.ts, nav.ts, theme.ts,       │
│    realtime-server.ts (socket.io)                                │
├──────────────────────────────────────────────────────────────────┤
│  Data: SQLite (better-sqlite3, WAL) default; PostgreSQL (pg      │
│    Pool) recommended production, migrations/postgres/001.sql.    │
├──────────────────────────────────────────────────────────────────┤
│  External: GitHub Actions (CI), PostgreSQL (Neon/Supabase),      │
│    Redis (optional shared rate limiter), S3 (object storage),    │
│    mail/AI providers (config-gated)                              │
└──────────────────────────────────────────────────────────────────┘
```

## 2. Dependency Map (verified, package.json)

Production: next 14.2.35, react/react-dom 18.3.1, better-sqlite3 12.10.1, pg 8.11.5, jose 5.6.3, bcryptjs 2.4.3, otplib 13.6.0, qrcode 1.5.4, @aws-sdk/client-s3 3.x, @aws-sdk/s3-request-presigner, @types/pg 8.11.6, socket.io 4.7.4, pino 10.4.0 (+pino-pretty), recharts 2.12.7, dotenv 18, clsx, tailwind-merge, uuid via text.

Dev: vitest 2.1.4, @playwright/test 1.65.1, @testing-library/jest-dom + @testing-library/react, jsdom, typescript 5.5.4, tailwindcss 3.4.10, postcss, autoprefixer.

Notable findings: `next-auth` 4.24.5 in dependencies — **not used anywhere** (grep finds no imports). No ESLint config file exists in the repo (`find` found none), so `next lint` is a no-op. `.env.example`/`README.md` mention features (Stripe, Resend, OpenAI) that are config-gated stubs — verify runtime wiring before claiming commercial readiness.

## 3. Route Inventory (verified: 40 protected pages, 33 API routes)

Protected app pages (40): `/`, `/dashboard`, `/crm` + `/crm/companies[/{id}]`, `/crm/contacts[/{id}]`, `/crm/deals[/{id}]`, `/crm/overview`, `/sales[/{id}]`, `/sales/pipeline`, `/projects[/{id}]`, `/tasks`, `/finance`, `/hr`, `/support`, `/documents`, `/office` + `office/writer/{id}`, `office/spreadsheet/{id}`, `office/presentation/{id}`, `office/new`, `office/export`, `/ai`, `/emails`, `/inbox`, `/calendar/events`, `/knowledge`, `/analytics`, `/automation`, `/chat`, `/it`, `/legal/contracts`, `/marketing/campaigns`, `/admin`, `/settings` (+ general/profile/security/team/billing/audit/api/notifications/appearance).

Public: `/login`, `/register`, marketing `(marketing)/` + `/` home, `/not-found.tsx`, `/error.tsx`, `/global-error.tsx`.

API routes (33): auth/{login,logout,register,password}, crm/{companies,contacts,deals}, projects, tasks, finance/invoices, hr/employees, support/tickets, documents, office, office/export, ai, emails, search, notifications, calendar/events, chat, it/assets, legal/contracts, marketing/campaigns, knowledge, automations, feature-flags, health, settings/{route,profile,api-keys,team-invites}.

## 4. Database Inventory

- `lib/schema.sql` — source of truth DDL, run `IF NOT EXISTS`. Verified: **35 tables** (organizations, users, sessions, teams, team_members, roles, contacts, companies, deals, projects, tasks, invoices, expenses, employees, payroll, assets, contracts, tickets, campaigns, documents, knowledge_pages, events, automations, emails, audit_logs, audit_actions, jobs, notifications, feature_flags, webhooks). (Old report said 37/60+ indexes; corrected by count.)
- `migrations/postgres/001_initial_schema.sql` — 91 statements (`CREATE TABLE`/`ALTER TABLE`/`CREATE INDEX`), PostgreSQL adaptation with extensions `uuid-ossp`, `pgcrypto`. Note: `uuid-ossp` and `uuid_generate_v4()` are unused since SQLite uses TEXT id prefixes — remove dead extensions or document them.
- `lib/schema.ts` — idempotent `migrate(db)`; execs schema.sql + guarded additive ALTERs. **Finding F-DB-01:** ALTERs have empty catch blocks (silent failures); "safe to run repeatedly" but unverified; violates the spirit of controlled, versioned migrations.
- `lib/migrate-postgres.ts` — `PostgresMigrator` with `runMigrations` (creates `schema_migrations` bookkeeping, applies SQL files in order), `getMigrationStatus`, `createMigrationFile`. **Finding F-DB-02:** no migration-ID, checksum, advisory lock, or rollback strategy implemented yet; `MigrationResult` typing to verify at runtime.
- `lib/db.ts` — `getDb()` **throws** when `USE_POSTGRES=true` ("PostgreSQL queries are asynchronous and the application still calls the synchronous SQLite API"). `lib/db-postgres.ts` `getPgDb()` returns a synchronous-shaped facade over `pg.Pool` (fakeness — do not use as production path). Verified defect, Phase 2 blocker.
- `lib/data-access.ts` — `SqlExecutor` async-shaped over sync SQLite; used by jobs.ts/worker.ts.

## 5. Module Inventory (verified)

Dashboard `/dashboard` · CRM `/crm` · Sales `/sales` · Projects `/projects` · Tasks `/tasks` · Finance `/finance` · HR `/hr` · Support `/support` · Documents `/documents` · Office (Writer/Spreadsheet/Presentation) `/office/*` (lib/sheet.ts formula engine, lib/office.ts) · Chat `/chat` (+realtime-server.ts) · Calendar `/calendar` · Knowledge `/knowledge` · Analytics `/analytics` · AI `/ai` (lib/ai/analytics.ts + lib/ai/llm.ts) · Inbox `/inbox` · Email `/emails` (lib/email/provider.ts, draft-first) · Admin `/admin` · Settings `/settings` · IT `/it` · Legal `/legal`.

## 6. Defect Register (verified)

### CRITICAL
- **F-CI-01:** CI triggers on `main`,`develop`; `master` is real prod branch. Confirmed.
- **F-CI-02:** ESLint step `|| echo "ESLint not configured, skipping"` swallows failures; no ESLint config exists (so it just skips). Confirmed.
- **F-CI-03:** npm audit + CodeQL steps `continue-on-error: true` — security gates can pass after failing. Confirmed.
- **F-CI-04:** Staging deploy = `echo`; production deploy = `echo`, and gated on `refs/heads/main` (wrong branch). No rollback/smoke/retention/traceability. Confirmed.
- **F-AUTH-01:** `USE_POSTGRES=true` → `getDb()` throws. Confirmed (db.ts + db-postgres.ts shape mismatch).
- **F-REAL-01:** `app/api/ai/route.ts` mock path — AI cannot invent financials (must verify route content at runtime). NEEDS RUNTIME VERIFICATION.
- **F-REAL-02:** Emails `POST` — verify it never marks as sent without provider acceptance. NEEDS RUNTIME VERIFICATION.
- **F-SEC-03:** No centralized authorization service; `hasPermission` in lib/permissions.ts is the only mechanism; roles column in `roles` table is TEXT; no matrix persisted. Confirmed gap; per §5.
- **F-TEST-01:** Critical E2E list (20 workflows) — only 3 spec files exist; invoice/export/workspace-seat flows untested. Confirmed.

### HIGH
- F-DB-01 silent-catch ALTERs; F-DB-02 PostgresMigrator lacking ID/checksum/lock/rollback; F-DB-03 no typed repositories; F-PERF-01 client-side pagination + unindexed aggregations in lib/data.ts; F-OPS-01 no request-ID middleware; F-OPS-02 no backup/restore verified; F-SEC-04 `roles.permissions` unvalidated.

## 7. Security Findings (verified)

- S-01: CSRF — session cookie SameSite=Lax, auth endpoints JSON; Lax is acceptable for auth flows.
- S-02: AUTH_SECRET production enforcement — strong (throws in prod if unset/weak/default). Verified.
- S-03: Parameterized SQL throughout (spot-verified). Verified.
- S-04: File validation — MIME+extension match, 50MB cap, traversal-safe keys, tenant prefix assertions, optional MALWARE_SCAN_URL. Good baseline. Verified.
- S-05: CSP restrictive; allows 'unsafe-eval' for Recharts. Acceptable baseline.
- S-06: `sessions.token` unique column stores sha256 hash now; `getCurrentUser` accepts legacy raw tokens — recommend tightening (rotate legacy rows at startup).
- S-07: `sessionCookieOptions` `secure` only in prod — acceptable default; force `secure: true` in staging too.
- S-08: Email status semantics — verify POST transitions: draft → queued/provider-accepted; never "sent" before provider webhook. Runtime verify.

## 8. Operational Risks

- O-01: No CI run evidence — pipeline defined but never executed. MUST run now.
- O-02: Staging/production "deploys" are `echo` — no real deployment.
- O-03: Boot-time ALTERs — unsafe pattern; needs migration framework (F-DB-02).
- O-04: Backup/restore — not implemented; RPO/RTO doc required (§13 Phase 13).

## 9. Outdated Documentation (stale claims, already mostly fixed)

- PHASE_ZERO_AUDIT_REPORT.md: "No MFA/SSO implemented" — lib/auth-mfa.ts exists; "Rate limiting is in-memory" — lib/rate-limit.ts now has Redis store + fail policies; "AI is keyword mock" — ai/llm.ts exists; many of its "remaining criticals" addressed.
- PHASE_1/2/3_REMEDIATION_SUMMARY.md — partially stale; not to be trusted.

## 10. Missing Tests

Repository/adapter contract tests, migration tests, recovery tests, authorization matrix tests (all roles × critical resources), tenant isolation tests, spreadsheet Web Worker boundary tests, upload security tests, export streaming tests.

## 11. Release Blockers (P0)

1. F-CI-01..05 — CI on `master`, real staging/production deploy + rollback + smoke + traceable releases.
2. F-AUTH-01 — DB adapter unification.
3. F-DB-02, F-DB-03 — typed repos + migrations.
4. F-SEC-03, F-SEC-06 — centralized authz + perimeter hardening.
5. F-REAL-01, F-REAL-02 — real AI + real email truthfulness.

## 12. Priority Remediation Roadmap (per task phases)

- P0: CI/CD → DB architecture → Auth/Authz → Rate-limiting verify → File storage verify.
- P1: Email delivery → Background jobs → Search/perf → Spreadsheet hardening → Observability → Routing/UI.
- P2: Commercial readiness → Final report (§23, use F-* / VERIFIED / NOT IMPLEMENTED statuses).

## 13. Immediate Action Plan

1. CI: triggers `[master]`; real staging+production jobs (docker/ECS/cloudflare), smoke curl, rollback job, artifact retention 7d, commit-SHA traceable release artifacts; npm audit without continue-on-error; enable `next lint` as mandatory gate.
2. `lib/db-unified.ts`: `Adapter` + `Repository` interfaces, `SqliteAdapter`, `PostgresAdapter`, pagination cursor types, healthCheck, statement timeout.
3. `lib/repositories/*`: typed repos wrapping the adapter (users, sessions, contacts, companies, deals, projects, tasks, invoices, payroll, employees, assets, contracts, tickets, campaigns, documents, knowledge_pages, events, automations, emails, notifications, audit_logs, jobs).
4. `lib/authz.ts`: `checkAccess(user, resource, action)`; permission matrix persisted (roles.permissions NOT NULL DEFAULT '[]', enum CHECK on department scope).
5. Tests: vitest — permissions matrix, authz cross-role checks, rate-limit store (memory), repository contract via sqlite adapter.

---

## 15. Status Update (2026-11-20, end of remediation session)

Current verified state (see `FINAL_REPORT.md` for details):

- **VERIFIED (evidence in FINAL_REPORT.md):**
  - `npm run typecheck` → 0 errors
  - `npx eslint . --ext .ts,.tsx --max-warnings=0` → exit 0 (0 errors, 0 warnings)
  - `npm run test:unit` → **174 passed, 10 skipped** (8 files: api-contracts, sheet, auth, authz-security 63, db-contract 7, rate-limit 6, ai-governance 10, utils)
  - `npm run test` (formula + API integration) → **56 passed, 0 failed**
  - `npm run build` → exit 0
  - `npm audit --audit-level=high` → exit 0
  - Playwright e2e (chromium): **pending browser install** (first run failed on missing browser binaries — environmental)
- **NOT IMPLEMENTED / BLOCKED (unchanged from §6–§8):** PostgreSQL runtime, DOCKER_REGISTRY + hosting, backup/restore, FTS search.
- **Remaining release blockers:** production hosting + DOCKER_REGISTRY + production AUTH_SECRET + backup-restore verification.
