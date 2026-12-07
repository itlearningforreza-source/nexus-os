# Changelog

All notable changes. Semantic Versioning. (Unreleased.)

## [Unreleased]

### Fixed / Security

- **PostgreSQL production**: full async unified DB adapter (`lib/db-client.ts`, `lib/db-unified.ts`); removed illusory `USE_POSTGRES` SQLite; `?`→`$n`; SQL dialect; type parsers; tx `client.release()`; PG schema fixes + billing/token migration `003`. Verified on PostgreSQL 18 + 56 API + 175 unit tests.
- API errors no longer leak `error.message`.
- bcrypt 12; strong password policy; **password reset**; **email verification**; session revocation.
- **Billing**: real subscription engine + server plans + feature gating + idempotent signed webhooks + Stripe/Xendit adapters + honest `payments_disabled`.
- **AI**: real provider abstraction (OpenAI-compatible + Anthropic); honest disabled; quota; governance; not fake.
- CSP `unsafe-eval` removed; health sanitized; `/api/health/live|ready`.
- **Money**: `lib/money.ts` decimal-safe + NUMERIC.
- Hardcoded marketing pricing → server `listPlans()`; honest copy; legal pages.
- Env validation at startup; `.env.example`.

### Added

- CI rebuilt (blocking; PG+SQLite matrix; format; audit; secret scan; tenant; migration; artifact; release; real deploy; rollback). Required docs. `lib/validation.ts` (Zod).
- Support ticket conversations: persisted per-tenant replies, author attribution, ticket descriptions, conversation counts, and real empty/loading/error states; removed placeholder/fake messages and unsupported SLA figures.

### Notes

- Not launch-ready; external blockers in `docs/PRODUCTION_READINESS_AUDIT.md`.
