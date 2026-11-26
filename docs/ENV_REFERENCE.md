# Environment Variable Reference — Nexus OS

Every `process.env` variable used across the codebase, grouped by layer. Default values are marked
(`= value` means the code falls back to this when unset). Variables without a default are required in
their context (check the call site). `NODE_ENV` is a Next.js convention: `development` or `production`.

## 1. Core runtime

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `NODE_ENV` | implicit | — | Next.js + app behaviour; `production` enables prod guards (e.g. `lib/auth.ts`) |
| `DATABASE_PATH` | | `./data/nexus.db` | SQLite path (used by `lib/db.ts`; `lib/db-unified.ts` for PG) |
| `DATABASE_URL` | prod (PG) | — | PostgreSQL DSN for `lib/db-unified.ts` |
| `USE_POSTGRES` | | unset | `true` → use the PostgreSQL adapter (`lib/db-unified.ts`); else SQLite (`lib/db.ts`) |
| `AUTH_SECRET` | prod (validated) | `nexus-os-dev-secret-key-change-me` | HS256 signing secret for JWTs; >=32 chars required in prod (see `lib/auth.ts`) |
| `NEXTAUTH_URL` | | `http://localhost:3000` | Public base URL (login URLs, emails, realtime CORS) |

## 2. Database & PostgreSQL

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `PG_POOL_MAX` | | `20` | pg pool size (`lib/db-unified.ts`) |
| `PG_IDLE_TIMEOUT` | | `30000` | Idle timeout in ms |
| `PG_CONNECTION_TIMEOUT` | | `2000` | Connect timeout in ms |
| `PG_SSL` | | unset | `true` → require TLS certs when connecting |
| `SEED_DB` | | — | Injected by `scripts/setup.mjs` |

## 3. Rate limiting (`lib/rate-limit.ts`)

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `REDIS_URL` | | unset (memory) | `redis://`/`rediss://[:password@]host:port` — when set, Redis store is used |

Without Redis, limits are per-process. Per-route defaults are 10 req/min per IP unless overridden.

## 4. Auth / security

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `ADMIN_ROLES` | | `owner,admin` | CSV of admin roles (`lib/api.ts`, `lib/authz.ts`) |
| `TRUST_PROXY` | | unset | `true` → trust X-Forwarded-For/X-Real-IP for `clientIp()` (`lib/client-ip.ts`) |
| `CSRF_ENABLED` | | `true` | `false` disables the middleware CSRF origin check |
| `AUDIT_LOG_ENABLED` | | `true` | Set `false` to skip `logAudit` DB writes (`lib/api.ts`) |
| `SAML_ISSUER`, `SAML_CERT`, `SAML_CALLBACK_URL`, `OKTA_ISSUER`, `AZURE_ISSUER`, `GOOGLE_ISSUER` | prod (SAML) | — | SSO provider config (`lib/auth-sso.ts`) |

Rate limits: login (10/min per IP + per account), register (10/min), password change (5/min per user),
MFA (5/min per user), API keys (5/min per user).

## 5. Email & MFA

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `EMAIL_PROVIDER` | | — | `resend` etc. for real delivery (`lib/email/provider.ts`) |
| `EMAIL_API_KEY` | | — | Provider API key |
| `EMAIL_FROM` | | — | Default sender |

MFA has built-in rate limiting (5 ops/min per user); backup codes are 8 codes x 4 bytes.

## 6. Real-time (Socket.IO)

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `REALTIME_PING_INTERVAL_MS` | | `25000` | `lib/realtime-server.ts` ping interval |
| Token delivery | — | `handshake.auth.token` | Pass the JWT as `{ token }` auth payload |

## 7. Storage (`lib/storage.ts`)

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `STORAGE_PROVIDER` | | `local` | `local` or `s3` |
| `STORAGE_LOCAL_DIR` | | `./data/storage` | Local upload root |
| `STORAGE_QUOTA_BYTES` | | `1073741824` (1 GB) | Per-org file quota (`saveUploadedFile`) |
| `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_REGION`, `S3_ENDPOINT` | prod (S3) | — | Required for S3 provider |
| `REQUIRE_MALWARE_SCAN` | | `false` | When `true` + `MALWARE_SCAN_URL`, uploads rejected if scanner down |
| `MALWARE_SCAN_URL` | | — | POST `{size, mimeType}` (see `scanUpload`) |

## 8. AI features (`lib/ai/*`)

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `AI_PROVIDER` | | — | e.g. `openai`, `anthropic` |
| `OPENAI_API_KEY`, `ANTHROPIC_API_KEY` | | — | LLM credentials (`lib/ai/llm.ts`) |
| `ENABLED_FEATURES` | | — | CSV e.g. `ai,automation,webhooks` |

## 9. Billing (Stripe)

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `STRIPE_SECRET_KEY` | | — | Core Stripe client secret |
| `STRIPE_WEBHOOK_SECRET` | | — | Verify Stripe webhook signatures |
| `STRIPE_PRICE_ID_*` | | — | Plan price IDs |

## 10. Development overrides

| Variable | Purpose |
|---|---|
| `NODE_ENV=development` | Disables prod guards (e.g. `lib/auth.ts` secret policy) |
| `LOG_LEVEL` | pino level: `trace|debug|info|warn|error` |
