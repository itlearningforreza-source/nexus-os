#!/usr/bin/env bash
#nexus:backup-pg
# Nexus OS — Postgres logical backup. Usage:
#   DATABASE_URL=... ./postgres-backup.sh [destination]
set -euo pipefail
cd "$(dirname "$0")/../.."
DEST="${1:-./data/backups/pg-$(date +%Y%m%d%H%M).sql.gz}"
mkdir -p "$(dirname "$DEST")"
echo "Backing up DATABASE_URL -> $DEST"
pg_dump "${DATABASE_URL:?DATABASE_URL is required}" | gzip > "$DEST"
echo "Backup complete: $DEST"
