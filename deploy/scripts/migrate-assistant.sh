#!/usr/bin/env bash
# Everpine (冬枝) — Server Migration Assistant (GCP -> Aliyun ECS / Any Ubuntu Linux Host)
# Creates a sanitized, checksum-verified migration archive containing ONLY:
#   - MySQL 8.4 utf8mb4 dump (preserves all trees, wishes, E2EE ciphertexts, capsules, villages)
#   - Encrypted & public media storage directory (api/storage/app/everpine_media)
#   - SHA-256 manifest
# STRICTLY EXCLUDES api/.env, database passwords, APP_KEY, and SSH private keys.
#
# Usage:
#   bash deploy/scripts/migrate-assistant.sh export /www/wwwroot/everpine /tmp/everpine-migration
#   bash deploy/scripts/migrate-assistant.sh verify /tmp/everpine-migration

set -euo pipefail

ACTION="${1:-export}"
APP_DIR="${2:-/www/wwwroot/everpine}"
OUT_DIR="${3:-/tmp/everpine-migration}"
CNF_FILE="${CNF_FILE:-/root/.everpine-my.cnf}"
DB_NAME="${DB_NAME:-everpine}"

if [[ "${ACTION}" == "verify" ]]; then
  echo "==> Verifying migration bundle checksums in ${APP_DIR}..."
  cd "${APP_DIR}"
  sha256sum -c SHA256SUMS.txt
  echo "==> Checking PHP 8.3 & MySQL 8.4 target environment..."
  php -v | head -n 1
  mysql --version
  echo "==> Migration bundle integrity verified!"
  exit 0
fi

mkdir -p "${OUT_DIR}"
chmod 700 "${OUT_DIR}"
STAMP="$(date -u +%Y%m%d_%H%M%SZ)"

echo "==> [1/4] Exporting MySQL 8.4 database (${DB_NAME})..."
mysqldump --defaults-extra-file="${CNF_FILE}" --single-transaction --quick --routines --triggers \
  --default-character-set=utf8mb4 "${DB_NAME}" | gzip -9 > "${OUT_DIR}/everpine_db_${STAMP}.sql.gz"

echo "==> [2/4] Archiving media directory (without .env or secrets)..."
MEDIA_DIR="${APP_DIR}/api/storage/app/everpine_media"
if [[ -d "${MEDIA_DIR}" ]]; then
  tar -czf "${OUT_DIR}/everpine_media_${STAMP}.tar.gz" -C "${APP_DIR}/api/storage/app" everpine_media
fi

echo "==> [3/4] Writing sanitized config template & SHA-256 manifest..."
cp "${APP_DIR}/api/.env.production.example" "${OUT_DIR}/env.production.template"
cd "${OUT_DIR}"
sha256sum everpine_* env.production.template > SHA256SUMS.txt

echo "==> [4/4] Migration bundle ready in ${OUT_DIR}."
echo "NOTE: Transfer ${OUT_DIR} over SSH/SCP to the new server, configure api/.env separately (do NOT commit or expose secrets), import DB, extract media, run deploy.sh, and switch DNS after HTTPS check."
