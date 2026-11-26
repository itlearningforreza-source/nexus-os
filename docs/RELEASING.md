# Release Process — Nexus OS

1. Tag `vX.Y.Z` and push: `git tag vX.Y.Z && git push origin --tags`.
2. CI: `.github/workflows/ci.yml` runs on tags; `deploy-production` job via `scripts/deploy.sh`.
3. Rollback within 5 minutes of production incident: `scripts/rollback.sh <sha>`.
4. All releases recorded via `releases/<sha>.json` (see `.github/workflows/ci.yml`).
5. Changelog: generated from PR titles (`docs/CHANGELOG.md`).
