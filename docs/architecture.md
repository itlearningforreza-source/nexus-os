# Architecture — Nexus OS

Layered flow:

```
HTTP → middleware.ts (security headers, CSRF, HSTS) → app/ routes → lib/
```

## Layers

1. **Edge (`middleware.ts`)** — adds `x-request-id`, security headers, HSTS (prod), CSRF origin check on state-changing methods.
2. **API routes** — `lib/crud.ts` (generic CRUD w/ authz + tenant filter) or custom routes (`app/api/auth/*` etc.).
3. **Auth** — JWT (jose HS256) + server-side session revocation table (`lib/auth.ts`). Also enforced in `lib/realtime-server.ts`.
4. **Authorization** — `lib/authz.ts` + `lib/permissions.ts` (granular role matrix).
5. **Data** — SQLite (`lib/db.ts`) or PostgreSQL (`lib/db-unified.ts`), migrations via `npm run migration:create`/`migrate`.
6. **Realtime** — Socket.IO (`lib/realtime-server.ts`), rooms per org/user/conversation.
7. **Background jobs** — `lib/jobs.ts` + `lib/worker.ts`.

## Data flow

```
route handler → requireUser/verifyToken → checkAccess/checkRowAccess
  → lib/crud.ts or lib/repositories.ts → SQLite/PostgreSQL
```

## Security posture (current state)

- Auth: JWT + session revocation, rate limits on login/register/password/mfa/api-keys.
- Authorization: granular role matrix + tenant scoping (`WHERE organization_id = ?` everywhere).
- Input validation: route-level (`lib/crud.ts` + custom routes).
- Secrets: `.env` only (gitignored); `AUTH_SECRET` required in prod.
- Transport: `Strict-Transport-Security` in prod, CSP, `nosniff`, frames denied.
- CSRF: origin check middleware (state-changing methods, non-browser allowed).
