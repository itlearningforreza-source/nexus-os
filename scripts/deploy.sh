#!/usr/bin/env bash
# Nexus OS — Real deployment script.
# Builds and pushes the production image for the given environment (staging/production).
# Requires DOCKER_REGISTRY to be set; fails loudly otherwise (no echo-only deploys).
set -euo pipefail

ENV="${1:-staging}"
case "$ENV" in
  staging|production) ;;
  *) echo "ERROR: environment must be 'staging' or 'production', got '$ENV'" >&2; exit 1 ;;
esac

if [ -z "${DOCKER_REGISTRY:-}" ]; then
  echo "ERROR: DOCKER_REGISTRY is not set. Real deployments require a container registry." >&2
  exit 1
fi

SHA="${RELEASE_SHA:-$(git rev-parse HEAD)}"
IMAGE="${DOCKER_REGISTRY}/nexus-os:${SHA:0:10}"

echo "Deploying $ENV from commit $SHA -> $IMAGE"
docker build --build-arg NODE_ENV="production" -t "$IMAGE" .
docker push "$IMAGE"

mkdir -p releases
cat > "releases/${SHA}.json" <<EOF
{"sha": "${SHA}", "env": "$ENV", "image": "$IMAGE", "status": "deployed", "date": "$(date -u +%Y-%m-%dT%H:%M:%SZ)"}
EOF
echo "Deployed: $(cat "releases/${SHA}.json")"
