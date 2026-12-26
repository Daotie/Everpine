# Everpine

*A little warmth, privately shared.*

**Languages** · [简体中文](README.md) · [English](README.en.md)

Everpine is a free, privacy-first space for planting a winter tree, collecting messages from friends, and opening them on a date everyone agrees on. It also includes a lightweight winter village, time capsules, memories, and the 2027 New Year observatory.

| Directory | Contents |
| --- | --- |
| [web](web/) | Vue 3, TypeScript, Vite, Three.js, Web Crypto, service worker, and browser tests |
| [api](api/) | Laravel 12, migrations, wishes, time capsules, anonymous identities, notifications, and backend tests |
| [android](android/) | Android client, reminders, and Windows build scripts |
| [film](film/) | Animation, soundtrack synthesis, and subtitle tools |
| [deploy](deploy/) | Local development and deployment examples |

## Local development

Recommended tools are PHP 8.3, Composer 2, MySQL 8.4, Node.js 22.24, and npm. PHP must have Laravel's required extensions plus PDO MySQL, OpenSSL, mbstring, cURL, and XML.

Create an isolated utf8mb4 database, or start the local database with Docker Compose.

~~~sh
docker compose -f deploy/docker-compose.dev.yml up -d
~~~

Configure api/.env, then run:

~~~sh
cd api
php -r "if (!file_exists('.env')) copy('.env.example', '.env');"
composer install
php artisan config:clear
php artisan migrate
cd ../web
npm ci
npm run build
cd ..
php -S 127.0.0.1:8787 -t web/dist router.php
~~~

Open <http://127.0.0.1:8787/>. Use a separate browser profile to test a shared tree. Run php artisan schedule:work only in a local development environment.

## Testing

Run backend and browser tests against a disposable database. Never use real user data, production keys, or live notification credentials.

~~~sh
cd api
php artisan config:clear
php artisan test
cd ../web
npm test
~~~

## Self-hosting

- Serve web/dist as the static web root and route /api/ to api/public/index.php.
- Use HTTPS, a separate database account, a production APP_KEY, and disabled debug mode.
- Run php artisan schedule:run once per minute for scheduled releases and notifications.
- Do not expose .env, backups, logs, recovery cards, or database exports.
- The client holds user credentials and private keys. Users must keep a recovery card or another independent recovery method.
- Visual effects render in the browser. Idle realtime rooms should be closed on a free host.

See [docs/hosting-application.md](docs/hosting-application.md) for a bilingual hosting application summary and free-tier checklist.

## License

Everpine is licensed under [GNU GPL v3](LICENSE) (GPL-3.0-only). Fonts and third-party components keep their own licenses. See [THIRD_PARTY.md](THIRD_PARTY.md).
