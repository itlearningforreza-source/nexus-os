# Runbook — Disaster Recovery (Nexus OS)

1. Restore database from backup (SQLite path or `pg_restore` for PG).
2. Run schema migration if needed: `npm run migration:migrate`.
3. Postmortem within 24h (policy in `docs/runbooks/postmortem.md`).
