#!/usr/bin/env bash
# Nexus OS — Backup & Restore procedures.
# Supports SQLite (dev) and PostgreSQL (prod).
# Usage:
#   ./scripts/backup-restore.sh backup [sqlite|postgres] [output-file]
#   ./scripts/backup-restore.sh restore [sqlite|postgres] [input-file]
#   ./scripts/backup-restore.sh verify [sqlite|postgres] [backup-file]
set -euo pipefail

MODE="${1:-}"
DB_TYPE="${2:-sqlite}"
FILE="${3:-}"

if [ -z "$MODE" ] || [ -z "$DB_TYPE" ]; then
  echo "Usage: $0 <backup|restore|verify> <sqlite|postgres> [file]"
  exit 1
fi

TIMESTAMP=$(date -u +%Y%m%d_%H%M%S)
DEFAULT_FILE="backup_${DB_TYPE}_${TIMESTAMP}.sql"
BACKUP_FILE="${FILE:-${DEFAULT_FILE}}"
BACKUP_DIR="./backups"
mkdir -p "$BACKUP_DIR"
BACKUP_PATH="${BACKUP_DIR}/${BACKUP_FILE}"

sqlite_backup() {
  local output="$1"
  local db_path="${DATABASE_PATH:-./data/nexus.db}"
  echo "Backing up SQLite: $db_path -> $output"
  sqlite3 "$db_path" .dump | gzip > "$output.gz"
  echo "Backup written to $output.gz"
}

sqlite_restore() {
  local input="$1"
  local db_path="${DATABASE_PATH:-./data/nexus.db}"
  echo "Restoring SQLite: $input -> $db_path"
  if [ -f "$db_path" ]; then
    cp "$db_path" "${db_path}.pre-restore-$(date +%s)"
  fi
  gunzip -c "$input" | sqlite3 "$db_path"
  echo "Restore complete"
}

sqlite_verify() {
  local input="$1"
  echo "Verifying backup integrity..."
  gunzip -c "$input" | head -20
  echo "..."
  gunzip -t "$input" && echo "GZIP integrity: OK" || { echo "GZIP integrity: FAILED"; exit 1; }
  local tables=$(gunzip -c "$input" | grep -c "CREATE TABLE" || true)
  echo "Tables found in dump: $tables"
  [ "$tables" -gt 0 ] || { echo "No tables in dump"; exit 1; }
  echo "Verification: OK"
}

postgres_backup() {
  local output="$1"
  local url="${DATABASE_URL}"
  if [ -z "$url" ]; then
    echo "ERROR: DATABASE_URL not set"
    exit 1
  fi
  echo "Backing up PostgreSQL -> $output"
  pg_dump "$url" --no-owner --no-privileges --format=custom --compress=9 > "$output"
  echo "Backup written to $output"
}

postgres_restore() {
  local input="$1"
  local url="${DATABASE_URL}"
  if [ -z "$url" ]; then
    echo "ERROR: DATABASE_URL not set"
    exit 1
  fi
  echo "Restoring PostgreSQL: $input"
  pg_restore --clean --if-exists --no-owner --no-privileges -d "$url" "$input"
  echo "Restore complete"
}

postgres_verify() {
  local input="$1"
  echo "Verifying PostgreSQL backup..."
  pg_restore --list "$input" | head -20
  local tables=$(pg_restore --list "$input" | grep -c "TABLE DATA" || true)
  echo "Tables with data: $tables"
  [ "$tables" -gt 0 ] || { echo "No table data in dump"; exit 1; }
  echo "Verification: OK"
}

case "$MODE" in
  backup)
    if [ "$DB_TYPE" = "sqlite" ]; then
      sqlite_backup "$BACKUP_PATH"
    elif [ "$DB_TYPE" = "postgres" ]; then
      postgres_backup "$BACKUP_PATH"
    else
      echo "Unknown DB type: $DB_TYPE"
      exit 1
    fi
    ;;
  restore)
    if [ -z "$FILE" ]; then
      echo "Restore requires input file"
      exit 1
    fi
    if [ "$DB_TYPE" = "sqlite" ]; then
      sqlite_restore "$FILE"
    elif [ "$DB_TYPE" = "postgres" ]; then
      postgres_restore "$FILE"
    else
      echo "Unknown DB type: $DB_TYPE"
      exit 1
    fi
    ;;
  verify)
    if [ -z "$FILE" ]; then
      echo "Verify requires input file"
      exit 1
    fi
    if [ "$DB_TYPE" = "sqlite" ]; then
      sqlite_verify "$FILE"
    elif [ "$DB_TYPE" = "postgres" ]; then
      postgres_verify "$FILE"
    else
      echo "Unknown DB type: $DB_TYPE"
      exit 1
    fi
    ;;
  *)
    echo "Unknown mode: $MODE"
    exit 1
    ;;
esac
