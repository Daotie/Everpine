#!/usr/bin/env bash
# Everpine (冬枝) — Automated MySQL 8.4 Logical Backup Script
#
# Prerequisites:
#   Create /root/.everpine-my.cnf with chmod 600:
#     [client]
#     host=127.0.0.1
#     port=3306
#     user=everpine_backup
#     password=YOUR_STRONG_BACKUP_PASSWORD
#
# Recommended Baota Cron Job (Daily at 03:30 UTC+8):
#   bash /www/wwwroot/everpine/deploy/scripts/backup-db.sh

set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/www/backup/everpine}"
DB_NAME="${DB_NAME:-everpine}"
CNF_FILE="${CNF_FILE:-/root/.everpine-my.cnf}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
STAMP="$(date -u +%Y%m%d_%H%M%SZ)"
OUT_FILE="${BACKUP_DIR}/${DB_NAME}_${STAMP}.sql.gz"

mkdir -p "${BACKUP_DIR}"
chmod 700 "${BACKUP_DIR}"

if [[ ! -f "${CNF_FILE}" ]]; then
  echo "ERROR: MySQL client config ${CNF_FILE} not found." >&2
  exit 1
fi

mysqldump \
  --defaults-extra-file="${CNF_FILE}" \
  --single-transaction \
  --quick \
  --routines \
  --triggers \
  --default-character-set=utf8mb4 \
  "${DB_NAME}" | gzip -9 > "${OUT_FILE}"

chmod 600 "${OUT_FILE}"
echo "[Everpine Backup] Saved ${OUT_FILE} ($(du -h "${OUT_FILE}" | cut -f1))"

# Prune backups older than retention window
find "${BACKUP_DIR}" -type f -name "${DB_NAME}_*.sql.gz" -mtime +"${RETENTION_DAYS}" -delete
