#!/usr/bin/env bash
# Everpine (冬枝) — Isolated Backup Restore Verification Drill
# Verifies backup archive integrity & restores into a TEMPORARY isolated database (NEVER touches production DB!).
#
# Usage:
#   bash deploy/scripts/restore-drill.sh /www/backup/everpine/everpine_20261220_033000Z.sql.gz

set -euo pipefail

SQL_GZ="${1:?Provide path to .sql.gz backup file}"
CNF_FILE="${CNF_FILE:-/root/.everpine-my.cnf}"
DRILL_DB="everpine_restore_drill_$(date -u +%s)"

if [[ ! -f "${SQL_GZ}" ]]; then
  echo "ERROR: Backup file not found: ${SQL_GZ}" >&2
  exit 1
fi

echo "==> [1/4] Verifying gzip integrity & SHA-256 checksum..."
gzip -t "${SQL_GZ}"
sha256sum "${SQL_GZ}"

echo "==> [2/4] Creating isolated temporary database ${DRILL_DB}..."
mysql --defaults-extra-file="${CNF_FILE}" -e "CREATE DATABASE \`${DRILL_DB}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"

cleanup() {
  echo "==> [4/4] Dropping temporary drill database ${DRILL_DB}..."
  mysql --defaults-extra-file="${CNF_FILE}" -e "DROP DATABASE IF EXISTS \`${DRILL_DB}\`;" || true
}
trap cleanup EXIT

echo "==> [3/4] Restoring backup into isolated database & verifying core tables..."
gunzip -c "${SQL_GZ}" | mysql --defaults-extra-file="${CNF_FILE}" "${DRILL_DB}"
mysql --defaults-extra-file="${CNF_FILE}" "${DRILL_DB}" -e "
  SELECT 'trees' AS tbl, COUNT(*) AS rows_cnt FROM trees
  UNION ALL SELECT 'wishes', COUNT(*) FROM wishes
  UNION ALL SELECT 'capsules', COUNT(*) FROM capsules
  UNION ALL SELECT 'villages', COUNT(*) FROM villages;
"
echo "==> PASS: Isolated backup restore drill succeeded without touching production data."
