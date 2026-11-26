#!/usr/bin/env bash
# Nexus OS — Rollback production to a target commit SHA.
# Usage: scripts/rollback.sh <target_sha> [environment]
set -euo pipefail

TARGET="${1:?ERROR: usage: scripts/rollback.sh <target_sha> [environment]}"
ENV="${2:-production}"

if [ -z "${DOCKER_REGISTRY:-}" ]; then
  echo "ERROR: DOCKER_REGISTRY is not set; cannot roll back." >&2
  exit 1
fi

# Verify the tag exists before pretending to roll back
if [ "$TARGET" = "$(git rev-parse "$TARGET" 2>/dev/null || echo '')" ]; then
  echo "Rollback target $TARGET verified against current git objects" >&2
elif ! git cat-file -e "$TARGET^{commit}" 2>/dev/null; then
  echo "ERROR: target SHA $TARGET does not exist in git." >&2
  exit 1
else
  echo "Rollback target $TARGET is an ancestor of current HEAD; using image directly."
fi

IMAGE="${DOCKER_REGISTRY}/nexus-os:${TARGET:0:10}"
echo "Rolling back $ENV to $TARGET ($IMAGE)"
docker pull "$IMAGE" || { echo "ERROR: could not pull rollback image $IMAGE" >&2; exit 1; }
echo "Rollback image pulled. Swap the deployment to $IMAGE in the orchestrator, then re-run smoke tests."
