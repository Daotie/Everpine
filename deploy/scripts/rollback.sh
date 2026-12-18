#!/usr/bin/env bash
# Everpine (冬枝) — Production Rollback Script
#
# Usage:
#   Rollback code to previous recorded commit:
#     sudo bash deploy/scripts/rollback.sh /www/wwwroot/everpine
#   Rollback code AND restore a specific database dump:
#     sudo bash deploy/scripts/rollback.sh /www/wwwroot/everpine /www/backup/everpine/everpine_20261220_033000Z.sql.gz

set -euo pipefail

APP_DIR="${1:-/www/wwwroot/everpine}"
SQL_GZ="${2:-}"
PHP_BIN="${PHP_BIN:-/www/server/php/83/bin/php}"
CNF_FILE="${CNF_FILE:-/root/.everpine-my.cnf}"

cd "${APP_DIR}"

if [[ -n "${SQL_GZ}" ]]; then
  if [[ ! -f "${SQL_GZ}" ]]; then
    echo "ERROR: Backup file not found: ${SQL_GZ}" >&2
    exit 1
  fi
  echo "==> Restoring MySQL database from ${SQL_GZ}..."
  gunzip -c "${SQL_GZ}" | mysql --defaults-extra-file="${CNF_FILE}" everpine
fi

if [[ -d ".git" && -f ".last_deployed_commit" ]]; then
  PREV="$(cat .last_deployed_commit)"
  echo "==> Reverting source to commit ${PREV}..."
  git checkout "${PREV}"
fi

echo "==> Rebuilding frontend & refreshing Laravel caches..."
cd "${APP_DIR}/api"
composer install --no-dev --prefer-dist --optimize-autoloader --no-interaction
${PHP_BIN} artisan config:clear
${PHP_BIN} artisan route:clear
${PHP_BIN} artisan config:cache
${PHP_BIN} artisan route:cache

cd "${APP_DIR}/web"
npm ci --no-audit --no-fund
npm run build

systemctl reload php-fpm-83 2>/dev/null || /etc/init.d/php-fpm-83 reload 2>/dev/null || true
nginx -t && (systemctl reload nginx 2>/dev/null || /etc/init.d/nginx reload 2>/dev/null || true)

echo "==> [Everpine] Rollback completed."
