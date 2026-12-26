# Everpine long-term cost audit / Everpine 长期降本审计

## Scope and evidence / 范围与证据

This audit uses repository inspection. It does not claim production CPU, bandwidth, storage, or database spend because no production metrics or billing export was available in the workspace. Record a baseline from the target deployment before changing capacity.

本审计基于仓库静态检查。当前工作区没有生产 CPU、流量、存储、数据库负载或账单数据，因此不虚构生产成本和节省比例。扩缩容前应从实际部署记录基线。

### Verified implementation facts / 已核对的实现事实

- `api/routes/console.php` runs reminders and alert delivery once per minute. Device-pairing cleanup is minutely. Device and memory cleanup are hourly. These schedules are bounded and can run on a short-lived scheduler process.
- `AlertWorker::timings()` scans at most 500 rows per timing kind. `AlertWorker::broadcast()` scans at most 500 trees per page. Delivery batches are limited by `alerts.batch`.
- `VillagePresenceController` stores one encrypted, bounded village snapshot with a 10-second TTL. It does not append a movement row for every heartbeat.
- Firework and scene rendering happen in the browser. The API stores validated design parameters and does not render particles or images server-side.
- Existing alert tables already have status/due, channel/status/due, expiry, and opening-time indexes.

## Implemented safe change / 已实施的安全改动

Migration `api/database/migrations/2026_12_20_000002_cost_query_indexes.php` adds query-shape indexes for existing bounded workers. It preserves all rows and historical data and has a complete rollback. The new indexes target PushPlus retry cleanup, contact challenge retry cleanup, and alert event history lookup. The subscription index was deliberately not added because the existing unique `(tree_id, channel)` key already covers the per-tree subscription lookup and a second prefix-duplicate index would add write and storage cost.

These indexes can reduce database pages scanned when the corresponding filters are selective. The exact improvement must be measured with `EXPLAIN ANALYZE` on a staging copy because selectivity and table size vary by deployment.

## Baseline commands / 基线命令

Run against a disposable or read-only replica, never against a live production database without an approved change window.

```sh
php artisan schedule:list
php artisan route:list --path=api
php artisan migrate:status
php artisan everpine:metrics --help
```

For MySQL, capture query plans for the worker shapes after migration.

```sql
EXPLAIN ANALYZE
SELECT id FROM alert_subscriptions
WHERE tree_id = ? AND channel = ? AND status = ? AND expires <= ?;

EXPLAIN ANALYZE
SELECT nonce_hash FROM pushplus_bindings
WHERE expires_at > ? AND retry_at <= ? AND candidate IS NOT NULL AND code_hash IS NULL
ORDER BY retry_at LIMIT 4;

EXPLAIN ANALYZE
SELECT id FROM contact_challenges
WHERE purpose = ? AND expires > ? AND retry_at <= ? AND candidate IS NOT NULL
ORDER BY retry_at LIMIT 2;
```

The migration uses `(retry_at, expires_at)` for PushPlus and `(purpose, retry_at, expires)` for contact challenges. Both workers use `retry_at` as their ordered batch cursor. The existing single-column `expires_at` and `expires` keys remain available for expiry-only cleanup.

Record before and after values for rows examined, execution time, buffer reads, database connections, API p95 latency, scheduler duration, outbound request count, and storage bytes.

## Preserved behavior / 保留的能力

- No activity, notification channel, rendering quality setting, user entitlement, or historical record is removed.
- Notification and scheduled release semantics remain unchanged.
- Realtime presence remains event/snapshot based with bounded TTL.
- Client-side scenes and fireworks retain their existing quality ceiling and deterministic seeds.
- The migration is reversible with `php artisan migrate:rollback` when applied as the latest migration.

## Follow-up measurements / 后续测量

Actual cost reduction requires deployment metrics. The next safe steps are to measure idle scheduler duration, database index hit rates, cache hit rates, object storage bytes by content hash, CDN cache ratio, and peak versus idle concurrency. Any storage deduplication or cold-data move must first run a content hash inventory and a restore drill.
