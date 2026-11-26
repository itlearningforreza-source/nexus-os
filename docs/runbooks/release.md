# Runbook — Release Process (Nexus OS)

See `docs/RELEASING.md` for the full flow. Actionables:

1. Build (`npm run build`) and smoke (`npm run smoke`) before tag.
2. Tag `v*` and push — `scripts/deploy.sh` builds + pushes Docker images via `DOCKER_REGISTRY`.
3. Rollback within 5 minutes if anything breaks post-deploy (`scripts/rollback.sh <sha>`).
4. Confirm via `releases/<sha>.json` artifact + update incident runbook.
