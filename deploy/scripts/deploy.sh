#!/usr/bin/env bash
# Everpine (冬枝) — Production Update & Deployment Script for Ubuntu + Baota Panel
# Portable across GCP Compute Engine, Aliyun ECS, or any standard Linux VPS.
#
# Usage:
#   sudo bash deploy/scripts/deploy.sh /www/wwwroot/everpine

set -euo pipefail

APP_DIR="${1:-/www/wwwroot/everpine}"
PHP_BIN="${PHP_BIN:-/www/server/php/83/bin/php}"
COMPOSER_BIN="${COMPOSER_BIN:-composer}"
WEB_USER="${WEB_USER:-www}"
BACKUP_SCRIPT="${APP_DIR}/deploy/scripts/backup-db.sh"

echo "==> [Everpine] Deploying in ${APP_DIR}"
cd "${APP_DIR}"

if [[ ! -f "api/.env" ]]; then
  echo "ERROR: api/.env missing. Copy api/.env.production.example to api/.env and configure credentials first." >&2
  exit 1
fi

if grep -qE '^APP_DEBUG=true' api/.env; then
  echo "ERROR: APP_DEBUG must be false in production!" >&2
  exit 1
fi

# 1. Pre-deploy database backup if backup script is configured
if [[ -x "${BACKUP_SCRIPT}" && -f "/root/.everpine-my.cnf" ]]; then
  echo "==> Running pre-deploy MySQL backup..."
  bash "${BACKUP_SCRIPT}"
fi

# 2. Record previous commit for rollback reference (if git repo)
if [[ -d ".git" ]]; then
  git rev-parse HEAD > .last_deployed_commit || true
fi

# 3. Install PHP production dependencies
echo "==> Installing Laravel production dependencies..."
cd "${APP_DIR}/api"
${COMPOSER_BIN} install --no-dev --prefer-dist --optimize-autoloader --no-interaction

# 4. Run database migrations
echo "==> Running MySQL 8.4 migrations..."
${PHP_BIN} artisan migrate --force

# 5. Rebuild Laravel production caches
echo "==> Refreshing Laravel config/route caches..."
${PHP_BIN} artisan config:clear
${PHP_BIN} artisan route:clear
${PHP_BIN} artisan config:cache
${PHP_BIN} artisan route:cache

# 6. Build frontend production bundle
echo "==> Building Vue 3 + Vite production bundle..."
cd "${APP_DIR}/web"
npm ci --no-audit --no-fund
npm run build

# 7. Enforce least-privilege ownership & file permissions
echo "==> Applying file permissions..."
cd "${APP_DIR}"
chown -R "${WEB_USER}:${WEB_USER}" api/storage api/bootstrap/cache web/dist
chmod 600 api/.env
chmod -R 755 web/dist
chmod -R 775 api/storage api/bootstrap/cache

# 8. Reload PHP-FPM & Nginx gracefully if available
systemctl reload php-fpm-83 2>/dev/null || /etc/init.d/php-fpm-83 reload 2>/dev/null || true
nginx -t && (systemctl reload nginx 2>/dev/null || /etc/init.d/nginx reload 2>/dev/null || true)

# 9. Health check
echo "==> Verifying local API health..."
curl -fsS -H "Host: $(grep -E '^APP_URL=' api/.env | sed -E 's|^APP_URL=https?://||; s|/.*||')" http://127.0.0.1/api/health || true
echo ""
echo "==> [Everpine] Deployment complete."
