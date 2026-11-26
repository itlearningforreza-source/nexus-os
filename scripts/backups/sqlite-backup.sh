#!/usr/bin/env bash
#nexus:backup-sqlite
# Nexus OS — SQLite online backup (VACUUM INTO). Usage:
#   ./sqlite-backup.sh [destination]          (default: ./data/backups/nexus-<YYYYMMDDHHMM>.sqlite)
set -euo pipefail

cd "$(dirname "$0")/../.."
DEST="${1:-./data/backups/nexus-$(date +%Y%m%d%H%M).sqlite}"
mkdir -p "$(dirname "$DEST")"
DB="${DATABASE_PATH:-./data/nexus.db}"

echo "Backing up $DB -> $DEST"
sqlite3 "$DB" ".backup '$DEST'" 2>/dev/null || {
  # fallback when sqlite3 CLI missing: use the VACUUM INTO method via node/bun
  node -e "
    const Database = require('better-sqlite3');
    const db = new Database(process.argv[1]);
    db.pragma('wal_checkpoint(TRUNCATE)');
    db.pragma('vacuum into "' + process.argv[2] + '"');
    db.close();
  " "$DB" "$DEST";
}
echo "Backup complete: $DEST"
echo "Next: verify with `sqlite3 $DEST 'PRAGMA integrity_check;'`"
