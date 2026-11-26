# Backups — Nexus OS (A3)

Two scripts:
- `sqlite-backup.sh` — backup for the default SQLite database (uses `sqlite3` CLI, falls back to better-sqlite3 VACUUM INTO).
- `postgres-backup.sh` — pg_dump for PostgreSQL mode (requires DATABASE_URL).

## Usage

```bash
./scripts/backups/sqlite-backup.sh            # -> ./data/backups/nexus-YYYYMMDDHHMM.sqlite
./scripts/backups/postgres-backup.sh          # -> ./data/backups/pg-YYYYMMDDHHMM.sql.gz
```

Verify integrity after backup:

```bash
sqlite3 ./data/backups/<file> 'PRAGMA integrity_check;'   # expect "ok"
```

## Scheduling

- Local dev: `crontab -e` with `@daily bash scripts/backups/sqlite-backup.sh >> logs/backups.log 2>&1`
- Production: the repo expects an external cron/GC job in Cloud (e.g. Cloud Scheduler or systemd timer) — see `docs/runbooks/disaster-recovery.md` placeholders.

## Rollback

```bash
# SQLite: swap the backup into ./data/nexus.db after stopping the server, or restore via:
node -e "const Database=require('better-sqlite3'); const db=new Database('./data/backups/<file>'); console.log(db.prepare('SELECT COUNT(*) AS c FROM users').get())"
```
