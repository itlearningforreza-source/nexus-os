#!/usr/bin/env bash
# Nexus OS — Smoke tests after deploy.
# Verifies the deployment responds: health endpoint and public pages return 200.
set -euo pipefail

BASE="${BASE_URL:-http://localhost:3000}"
if [ "${SKIP_SMOKE:-false}" = "true" ]; then
  echo "Smoke skipped (SKIP_SMOKE=true)"
  exit 0
fi

fail() { echo "SMOKE FAIL: $1"; exit 1; }

curl -fsS --max-time 10 "$BASE/api/health" >/dev/null || fail "GET /api/health failed"

for p in /login /register "/dashboard" "/settings"; do
  code=$(curl -s -o /dev/null -w "%{http_code}" --max-time 10 "$BASE$p")
  [ "$code" = "200" ] || fail "GET $p -> HTTP $code"
done

echo "SMOKE OK: $BASE responds, /api/health healthy"
