<?php

namespace App\Services;

use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Least-privilege system & application resource telemetry collector.
 * Reads standard Linux /proc & /sys interfaces directly (no root, no arbitrary shell exec).
 * On Windows development hosts, reports real PHP/disk/MySQL telemetry transparently.
 */
class SystemMetricsService
{
    private const PREV_SAMPLE_KEY = 'everpine.ops.prev_proc_sample';
    private const HTTP_METRICS_KEY = 'everpine.ops.http_window';
    private const BREACH_STATE_KEY = 'everpine.ops.breach_counts';

    public function __construct(private readonly SiteSettingsService $settings) {}

    public function recordHttpSample(int $status, float $durationMs): void
    {
        try {
            $bucket = Cache::get(self::HTTP_METRICS_KEY, [
                'startedAt' => time(),
                'total' => 0,
                's2xx' => 0,
                's3xx' => 0,
                's4xx' => 0,
                's5xx' => 0,
                'latencySum' => 0.0,
                'maxLatency' => 0.0,
            ]);
            // Reset rolling window every 5 minutes if not already drained.
            if (time() - ($bucket['startedAt'] ?? 0) > 300) {
                $bucket = [
                    'startedAt' => time(),
                    'total' => 0,
                    's2xx' => 0,
                    's3xx' => 0,
                    's4xx' => 0,
                    's5xx' => 0,
                    'latencySum' => 0.0,
                    'maxLatency' => 0.0,
                ];
            }
            $bucket['total']++;
            if ($status >= 500) $bucket['s5xx']++;
            elseif ($status >= 400) $bucket['s4xx']++;
            elseif ($status >= 300) $bucket['s3xx']++;
            else $bucket['s2xx']++;
            $bucket['latencySum'] += $durationMs;
            $bucket['maxLatency'] = max((float) $bucket['maxLatency'], $durationMs);
            $samples = is_array($bucket['samples'] ?? null) ? $bucket['samples'] : [];
            $samples[] = round($durationMs, 2);
            if (count($samples) > 200) {
                $samples = array_slice($samples, -200);
            }
            $bucket['samples'] = $samples;
            Cache::put(self::HTTP_METRICS_KEY, $bucket, 600);
        } catch (\Throwable) {
            // Never impact user requests if telemetry cache is unavailable.
        }
    }

    public function collectLive(): array
    {
        $isLinux = PHP_OS_FAMILY === 'Linux' && is_readable('/proc/stat');
        $cpu = $isLinux ? $this->readLinuxCpu() : $this->readFallbackCpu();
        $memory = $isLinux ? $this->readLinuxMemory() : $this->readFallbackMemory();
        $disk = $this->readDisk();
        $network = $isLinux ? $this->readLinuxNetwork() : $this->readFallbackNetwork();
        $system = $this->readSystemInfo($isLinux);
        $app = $this->readApplicationMetrics();
        $backups = $this->inspectBackups();
        $ssl = $this->inspectSslCert();

        return [
            'source' => $isLinux ? 'linux-proc' : 'local-' . strtolower(PHP_OS_FAMILY),
            'collectedAt' => time(),
            'cpu' => $cpu,
            'memory' => $memory,
            'disk' => $disk,
            'network' => $network,
            'system' => $system,
            'application' => $app,
            'backups' => $backups,
            'ssl' => $ssl,
        ];
    }

    /** Persist a downsampled snapshot, evaluate alert rules, and prune old samples. */
    public function collectAndStore(): array
    {
        $live = $this->collectLive();
        $now = now()->utc();

        DB::table('system_metrics')->insert([
            'granularity' => 'raw',
            'cpu_percent' => $live['cpu']['usagePercent'],
            'load_1' => $live['cpu']['load'][0] ?? null,
            'mem_total_mb' => $live['memory']['totalMb'],
            'mem_used_mb' => $live['memory']['usedMb'],
            'mem_percent' => $live['memory']['usedPercent'],
            'disk_total_gb' => $live['disk']['totalGb'],
            'disk_used_gb' => $live['disk']['usedGb'],
            'disk_percent' => $live['disk']['usedPercent'],
            'net_rx_kbps' => $live['network']['rxKbps'],
            'net_tx_kbps' => $live['network']['txKbps'],
            'db_connections' => $live['application']['mysql']['connections'],
            'http_requests' => $live['application']['http']['total'],
            'http_5xx' => $live['application']['http']['s5xx'],
            'avg_latency_ms' => $live['application']['http']['avgLatencyMs'],
            'payload' => json_encode([
                'source' => $live['source'],
                'readiness' => (new ServiceHealth($this->settings))->current()['overall'],
                'cores' => $live['cpu']['cores'],
            ], JSON_THROW_ON_ERROR),
            'recorded_at' => $now,
        ]);

        $this->evaluateAlerts($live);
        $this->pruneAndRollup();

        return $live;
    }

    public function history(string $range = '1h'): array
    {
        $now = now()->utc();
        if ($range === '7d') {
            $since = $now->copy()->subDays(7);
            $rows = DB::table('system_metrics')
                ->where('recorded_at', '>=', $since)
                ->orderBy('recorded_at')
                ->limit(336)
                ->get();
        } elseif ($range === '24h') {
            $since = $now->copy()->subHours(24);
            $rows = DB::table('system_metrics')
                ->where('recorded_at', '>=', $since)
                ->orderBy('recorded_at')
                ->limit(288)
                ->get();
        } else {
            $since = $now->copy()->subHour();
            $rows = DB::table('system_metrics')
                ->where('recorded_at', '>=', $since)
                ->orderBy('recorded_at')
                ->limit(180)
                ->get();
        }

        return $rows->map(static fn (object $r) => [
            't' => Carbon::parse($r->recorded_at, 'UTC')->timestamp,
            'cpu' => $r->cpu_percent !== null ? (float) $r->cpu_percent : null,
            'load1' => $r->load_1 !== null ? (float) $r->load_1 : null,
            'mem' => $r->mem_percent !== null ? (float) $r->mem_percent : null,
            'disk' => $r->disk_percent !== null ? (float) $r->disk_percent : null,
            'rxKbps' => $r->net_rx_kbps !== null ? (float) $r->net_rx_kbps : null,
            'txKbps' => $r->net_tx_kbps !== null ? (float) $r->net_tx_kbps : null,
            'dbConn' => $r->db_connections !== null ? (int) $r->db_connections : null,
            'httpReq' => (int) $r->http_requests,
            'http5xx' => (int) $r->http_5xx,
            'latencyMs' => $r->avg_latency_ms !== null ? (float) $r->avg_latency_ms : null,
        ])->all();
    }

    private function readLinuxCpu(): array
    {
        $lines = @file('/proc/stat', FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [];
        $current = [];
        foreach ($lines as $line) {
            if (!preg_match('/^(cpu\d*)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)/', $line, $m)) {
                continue;
            }
            $idle = (int) $m[5] + (int) $m[6];
            $total = (int) $m[2] + (int) $m[3] + (int) $m[4] + $idle + (int) $m[7] + (int) $m[8];
            $current[$m[1]] = ['idle' => $idle, 'total' => $total];
        }

        $prev = Cache::get(self::PREV_SAMPLE_KEY . '.cpu');
        Cache::put(self::PREV_SAMPLE_KEY . '.cpu', $current, 300);

        $usage = null;
        $cores = [];
        foreach ($current as $name => $vals) {
            $pct = null;
            if (is_array($prev) && isset($prev[$name])) {
                $dt = $vals['total'] - $prev[$name]['total'];
                $di = $vals['idle'] - $prev[$name]['idle'];
                if ($dt > 0) {
                    $pct = round((1 - ($di / $dt)) * 100, 2);
                }
            }
            if ($name === 'cpu') {
                $usage = $pct;
            } else {
                $cores[] = ['core' => $name, 'percent' => $pct];
            }
        }

        $loadRaw = @file_get_contents('/proc/loadavg');
        $load = [null, null, null];
        if (is_string($loadRaw)) {
            $parts = preg_split('/\s+/', trim($loadRaw));
            $load = [
                isset($parts[0]) ? (float) $parts[0] : null,
                isset($parts[1]) ? (float) $parts[1] : null,
                isset($parts[2]) ? (float) $parts[2] : null,
            ];
        }

        return [
            'usagePercent' => $usage,
            'coreCount' => count($cores) ?: 1,
            'cores' => $cores,
            'load' => $load,
        ];
    }

    private function readFallbackCpu(): array
    {
        $load = function_exists('sys_getloadavg') ? (@sys_getloadavg() ?: [null, null, null]) : [null, null, null];
        return [
            'usagePercent' => null,
            'coreCount' => (int) (getenv('NUMBER_OF_PROCESSORS') ?: 1),
            'cores' => [],
            'load' => array_map(static fn ($v) => $v !== null ? round((float) $v, 2) : null, array_slice($load, 0, 3)),
            'note' => '非 Linux 环境无 /proc/stat；部署至 Ubuntu 生产机后自动采集实时 CPU 与分核占用。',
        ];
    }

    private function readLinuxMemory(): array
    {
        $raw = @file('/proc/meminfo', FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [];
        $info = [];
        foreach ($raw as $line) {
            if (preg_match('/^([A-Za-z0-9_()]+):\s+(\d+)\s*kB/i', $line, $m)) {
                $info[$m[1]] = (int) $m[2];
            }
        }
        $totalKb = $info['MemTotal'] ?? 0;
        $availKb = $info['MemAvailable'] ?? (($info['MemFree'] ?? 0) + ($info['Buffers'] ?? 0) + ($info['Cached'] ?? 0));
        $usedKb = max(0, $totalKb - $availKb);
        $cachedKb = ($info['Cached'] ?? 0) + ($info['Buffers'] ?? 0);
        $swapTotalKb = $info['SwapTotal'] ?? 0;
        $swapUsedKb = max(0, $swapTotalKb - ($info['SwapFree'] ?? 0));

        return [
            'totalMb' => (int) round($totalKb / 1024),
            'usedMb' => (int) round($usedKb / 1024),
            'availableMb' => (int) round($availKb / 1024),
            'cachedMb' => (int) round($cachedKb / 1024),
            'usedPercent' => $totalKb > 0 ? round(($usedKb / $totalKb) * 100, 2) : null,
            'swapTotalMb' => (int) round($swapTotalKb / 1024),
            'swapUsedMb' => (int) round($swapUsedKb / 1024),
        ];
    }

    private function readFallbackMemory(): array
    {
        return [
            'totalMb' => null,
            'usedMb' => null,
            'availableMb' => null,
            'cachedMb' => null,
            'usedPercent' => null,
            'swapTotalMb' => null,
            'swapUsedMb' => null,
            'phpProcessMb' => round(memory_get_usage(true) / 1048576, 2),
            'note' => '非 Linux 环境无 /proc/meminfo；部署至 Ubuntu 生产机后自动采集完整系统内存与 Swap。',
        ];
    }

    private function readDisk(): array
    {
        $path = base_path();
        $total = @disk_total_space($path);
        $free = @disk_free_space($path);
        $totalGb = is_numeric($total) ? round($total / 1073741824, 2) : null;
        $freeGb = is_numeric($free) ? round($free / 1073741824, 2) : null;
        $usedGb = ($totalGb !== null && $freeGb !== null) ? round(max(0, $totalGb - $freeGb), 2) : null;
        $pct = ($totalGb && $usedGb !== null) ? round(($usedGb / $totalGb) * 100, 2) : null;

        $io = ['readKbps' => null, 'writeKbps' => null];
        if (PHP_OS_FAMILY === 'Linux' && is_readable('/proc/diskstats')) {
            $readSectors = 0;
            $writeSectors = 0;
            foreach (@file('/proc/diskstats', FILE_IGNORE_NEW_LINES) ?: [] as $line) {
                $p = preg_split('/\s+/', trim($line));
                if (count($p) >= 10 && preg_match('/^(?:sd[a-z]|vd[a-z]|nvme\d+n\d+)$/', $p[2])) {
                    $readSectors += (int) $p[5];
                    $writeSectors += (int) $p[9];
                }
            }
            $now = microtime(true);
            $prev = Cache::get(self::PREV_SAMPLE_KEY . '.disk');
            Cache::put(self::PREV_SAMPLE_KEY . '.disk', ['t' => $now, 'r' => $readSectors, 'w' => $writeSectors], 300);
            if (is_array($prev) && ($dt = $now - $prev['t']) > 0.5) {
                $io['readKbps'] = round(max(0, ($readSectors - $prev['r']) * 0.5) / $dt, 2);
                $io['writeKbps'] = round(max(0, ($writeSectors - $prev['w']) * 0.5) / $dt, 2);
            }
        }

        return [
            'mount' => $path,
            'totalGb' => $totalGb,
            'usedGb' => $usedGb,
            'availableGb' => $freeGb,
            'usedPercent' => $pct,
            'io' => $io,
        ];
    }

    private function readLinuxNetwork(): array
    {
        $rxBytes = 0;
        $txBytes = 0;
        foreach (@file('/proc/net/dev', FILE_IGNORE_NEW_LINES) ?: [] as $line) {
            if (!str_contains($line, ':')) {
                continue;
            }
            [$iface, $rest] = explode(':', $line, 2);
            $iface = trim($iface);
            if ($iface === 'lo' || $iface === '') {
                continue;
            }
            $cols = preg_split('/\s+/', trim($rest));
            if (count($cols) >= 9) {
                $rxBytes += (int) $cols[0];
                $txBytes += (int) $cols[8];
            }
        }
        $now = microtime(true);
        $prev = Cache::get(self::PREV_SAMPLE_KEY . '.net');
        Cache::put(self::PREV_SAMPLE_KEY . '.net', ['t' => $now, 'rx' => $rxBytes, 'tx' => $txBytes], 300);
        $rxKbps = null;
        $txKbps = null;
        if (is_array($prev) && ($dt = $now - $prev['t']) > 0.5) {
            $rxKbps = round(max(0, $rxBytes - $prev['rx']) / 1024 / $dt, 2);
            $txKbps = round(max(0, $txBytes - $prev['tx']) / 1024 / $dt, 2);
        }

        $tcpCount = 0;
        foreach (['/proc/net/tcp', '/proc/net/tcp6'] as $file) {
            if (is_readable($file)) {
                $lines = @file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [];
                $tcpCount += max(0, count($lines) - 1);
            }
        }

        return [
            'rxKbps' => $rxKbps,
            'txKbps' => $txKbps,
            'totalRxMb' => round($rxBytes / 1048576, 2),
            'totalTxMb' => round($txBytes / 1048576, 2),
            'connections' => $tcpCount,
        ];
    }

    private function readFallbackNetwork(): array
    {
        return [
            'rxKbps' => null,
            'txKbps' => null,
            'totalRxMb' => null,
            'totalTxMb' => null,
            'connections' => null,
            'note' => '非 Linux 环境无 /proc/net/dev；部署至 Ubuntu 生产机后自动采集实时网络流量与连接数。',
        ];
    }

    private function readSystemInfo(bool $isLinux): array
    {
        $uptimeSeconds = null;
        $osPretty = php_uname('s') . ' ' . php_uname('r');
        if ($isLinux) {
            $up = @file_get_contents('/proc/uptime');
            if (is_string($up)) {
                $uptimeSeconds = (int) floor((float) explode(' ', trim($up))[0]);
            }
            if (is_readable('/etc/os-release')) {
                $release = @file_get_contents('/etc/os-release') ?: '';
                if (preg_match('/^PRETTY_NAME="([^"]+)"/m', $release, $m)) {
                    $osPretty = $m[1];
                }
            }
        }
        return [
            'os' => $osPretty,
            'phpVersion' => PHP_VERSION,
            'laravelVersion' => app()->version(),
            'uptimeSeconds' => $uptimeSeconds,
            'timezone' => config('app.timezone', 'UTC'),
            'env' => config('app.env'),
            'debug' => (bool) config('app.debug'),
        ];
    }

    private function readApplicationMetrics(): array
    {
        $mysql = [
            'ready' => false,
            'version' => null,
            'connections' => null,
            'slowQueries' => null,
            'uptimeSeconds' => null,
            'databaseSizeMb' => null,
        ];

        try {
            $ver = DB::selectOne('SELECT VERSION() AS v');
            $mysql['ready'] = true;
            $mysql['version'] = $ver->v ?? null;

            foreach (DB::select("SHOW GLOBAL STATUS WHERE Variable_name IN ('Threads_connected','Slow_queries','Uptime','Questions')") as $row) {
                $name = $row->Variable_name ?? '';
                $val = (int) ($row->Value ?? 0);
                if ($name === 'Threads_connected') $mysql['connections'] = $val;
                elseif ($name === 'Slow_queries') $mysql['slowQueries'] = $val;
                elseif ($name === 'Uptime') $mysql['uptimeSeconds'] = $val;
                elseif ($name === 'Questions') $mysql['questions'] = $val;
            }

            $dbName = config('database.connections.mysql.database');
            $sizeRow = DB::selectOne(
                'SELECT ROUND(SUM(data_length + index_length) / 1048576, 2) AS mb FROM information_schema.TABLES WHERE table_schema = ?',
                [$dbName]
            );
            $mysql['databaseSizeMb'] = $sizeRow && $sizeRow->mb !== null ? (float) $sizeRow->mb : 0.0;
        } catch (\Throwable) {
            $mysql['ready'] = false;
        }

        $http = Cache::get(self::HTTP_METRICS_KEY, [
            'startedAt' => time(),
            'total' => 0,
            's2xx' => 0,
            's3xx' => 0,
            's4xx' => 0,
            's5xx' => 0,
            'latencySum' => 0.0,
            'maxLatency' => 0.0,
        ]);
        $totalReq = (int) ($http['total'] ?? 0);
        $avgLatency = $totalReq > 0 ? round(((float) $http['latencySum']) / $totalReq, 2) : 0.0;
        $errRate = $totalReq > 0 ? round((((int) $http['s5xx']) / $totalReq) * 100, 2) : 0.0;
        $samples = is_array($http['samples'] ?? null) ? $http['samples'] : [];
        sort($samples, SORT_NUMERIC);
        $percentile = static function (array $sorted, float $p): float {
            $n = count($sorted);
            if ($n === 0) return 0.0;
            $idx = min($n - 1, max(0, (int) ceil($p * $n) - 1));
            return round((float) $sorted[$idx], 2);
        };

        $queuePending = 0;
        try {
            if (\Illuminate\Support\Facades\Schema::hasTable('jobs')) {
                $queuePending = DB::table('jobs')->count();
            }
        } catch (\Throwable) {}

        return [
            'mysql' => $mysql,
            'http' => [
                'windowSeconds' => max(1, time() - (int) ($http['startedAt'] ?? time())),
                'total' => $totalReq,
                's2xx' => (int) ($http['s2xx'] ?? 0),
                's3xx' => (int) ($http['s3xx'] ?? 0),
                's4xx' => (int) ($http['s4xx'] ?? 0),
                's5xx' => (int) ($http['s5xx'] ?? 0),
                'errorRate5xx' => $errRate,
                'avgLatencyMs' => $avgLatency,
                'p50LatencyMs' => $percentile($samples, 0.50),
                'p95LatencyMs' => $percentile($samples, 0.95),
                'p99LatencyMs' => $percentile($samples, 0.99),
                'maxLatencyMs' => round((float) ($http['maxLatency'] ?? 0), 2),
            ],
            'queue' => [
                'driver' => config('queue.default'),
                'pending' => $queuePending,
            ],
            'services' => [
                'laravel' => 'ok',
                'mysql' => $mysql['ready'] ? 'ok' : 'down',
                'cache' => Cache::getStore() ? 'ok' : 'unknown',
                'phpFpm' => PHP_SAPI === 'fpm-fcgi' ? 'fpm-fcgi' : PHP_SAPI,
            ],
        ];
    }

    public function inspectBackups(): array
    {
        $dir = (string) config('ops.backup_dir', '/www/backup/everpine');
        $retentionDays = (int) config('ops.backup_retention_days', 14);
        $files = [];
        if (is_dir($dir) && is_readable($dir)) {
            $glob = glob(rtrim($dir, '/\\') . DIRECTORY_SEPARATOR . '*.sql.gz') ?: [];
            usort($glob, static fn (string $a, string $b) => filemtime($b) <=> filemtime($a));
            foreach (array_slice($glob, 0, 20) as $path) {
                $size = @filesize($path) ?: 0;
                $mtime = @filemtime($path) ?: 0;
                $files[] = [
                    'name' => basename($path),
                    'sizeBytes' => $size,
                    'sizeMb' => round($size / 1048576, 3),
                    'modifiedAt' => $mtime,
                    'sha256' => $size > 0 && $size < 100 * 1048576 ? @hash_file('sha256', $path) : null,
                    'valid' => $size > 32,
                ];
            }
        }
        $latest = $files[0] ?? null;
        return [
            'directory' => $dir,
            'retentionDays' => $retentionDays,
            'count' => count($files),
            'latest' => $latest,
            'ageHours' => $latest ? round((time() - $latest['modifiedAt']) / 3600, 1) : null,
            'files' => $files,
        ];
    }

    public function inspectSslCert(): array
    {
        $path = (string) config('ops.ssl_cert_path', '');
        if ($path === '' || !is_file($path) || !is_readable($path)) {
            return ['configured' => false, 'daysRemaining' => null, 'expiresAt' => null];
        }
        $raw = @file_get_contents($path);
        $parsed = is_string($raw) ? @openssl_x509_parse($raw) : false;
        if (!is_array($parsed) || !isset($parsed['validTo_time_t'])) {
            return ['configured' => true, 'valid' => false, 'daysRemaining' => null, 'expiresAt' => null];
        }
        $exp = (int) $parsed['validTo_time_t'];
        return [
            'configured' => true,
            'valid' => $exp > time(),
            'expiresAt' => $exp,
            'daysRemaining' => (int) floor(($exp - time()) / 86400),
            'subject' => $parsed['subject']['CN'] ?? null,
        ];
    }

    private function evaluateAlerts(array $live): void
    {
        $thresholds = $this->settings->get('alert_thresholds', config('ops.alert_thresholds', []));
        $sustained = (int) config('ops.sustained_breaches', 2);

        $checks = [
            ['key' => 'cpu_high', 'value' => $live['cpu']['usagePercent'], 'limit' => (float) ($thresholds['cpu_percent'] ?? 85), 'op' => '>', 'severity' => 'warning', 'title' => 'CPU 使用率持续偏高'],
            ['key' => 'mem_high', 'value' => $live['memory']['usedPercent'], 'limit' => (float) ($thresholds['mem_percent'] ?? 85), 'op' => '>', 'severity' => 'warning', 'title' => '内存使用率持续偏高'],
            ['key' => 'disk_high', 'value' => $live['disk']['usedPercent'], 'limit' => (float) ($thresholds['disk_percent'] ?? 80), 'op' => '>', 'severity' => 'critical', 'title' => '磁盘空间使用率超过阈值'],
            ['key' => 'http_5xx', 'value' => $live['application']['http']['total'] >= 10 ? $live['application']['http']['errorRate5xx'] : null, 'limit' => (float) ($thresholds['http_5xx_rate'] ?? 5), 'op' => '>', 'severity' => 'critical', 'title' => 'HTTP 5xx 错误率异常'],
            ['key' => 'db_conn', 'value' => $live['application']['mysql']['connections'], 'limit' => (float) ($thresholds['db_connections'] ?? 120), 'op' => '>', 'severity' => 'warning', 'title' => 'MySQL 连接数偏高'],
            ['key' => 'mysql_down', 'value' => $live['application']['mysql']['ready'] ? 0.0 : 1.0, 'limit' => 0.5, 'op' => '>', 'severity' => 'critical', 'title' => 'MySQL 数据库不可用'],
            ['key' => 'ssl_expiry', 'value' => $live['ssl']['daysRemaining'], 'limit' => (float) ($thresholds['ssl_min_days'] ?? 14), 'op' => '<', 'severity' => 'warning', 'title' => 'SSL 证书即将到期'],
        ];

        $breaches = Cache::get(self::BREACH_STATE_KEY, []);
        $now = now()->utc();

        foreach ($checks as $c) {
            $key = $c['key'];
            $val = $c['value'];
            if ($val === null) {
                continue;
            }
            $isBreached = $c['op'] === '>' ? ((float) $val > $c['limit']) : ((float) $val < $c['limit']);
            $existing = DB::table('system_alerts')->where('rule_key', $key)->where('status', 'active')->first();

            if ($isBreached) {
                $breaches[$key] = ($breaches[$key] ?? 0) + 1;
                if ($breaches[$key] >= $sustained || $key === 'mysql_down') {
                    if ($existing) {
                        DB::table('system_alerts')->where('id', $existing->id)->update([
                            'metric_value' => $val,
                            'threshold' => $c['limit'],
                            'breach_count' => $existing->breach_count + 1,
                            'updated_at' => $now,
                        ]);
                    } else {
                        DB::table('system_alerts')->insert([
                            'id' => (string) Str::uuid(),
                            'rule_key' => $key,
                            'severity' => $c['severity'],
                            'status' => 'active',
                            'title' => $c['title'],
                            'detail' => sprintf('当前值 %s（阈值 %s）', $val, $c['limit']),
                            'metric_value' => $val,
                            'threshold' => $c['limit'],
                            'breach_count' => $breaches[$key],
                            'triggered_at' => $now,
                            'updated_at' => $now,
                        ]);
                    }
                }
            } else {
                $breaches[$key] = 0;
                if ($existing) {
                    DB::table('system_alerts')->where('id', $existing->id)->update([
                        'status' => 'resolved',
                        'resolved_at' => $now,
                        'updated_at' => $now,
                    ]);
                }
            }
        }
        Cache::put(self::BREACH_STATE_KEY, $breaches, 3600);
    }

    private function pruneAndRollup(): void
    {
        $rawHours = (int) config('ops.raw_retention_hours', 24);
        $hourlyDays = (int) config('ops.hourly_retention_days', 30);
        DB::table('system_metrics')
            ->where('granularity', 'raw')
            ->where('recorded_at', '<', now()->utc()->subHours($rawHours))
            ->delete();
        DB::table('system_metrics')
            ->where('granularity', 'hourly')
            ->where('recorded_at', '<', now()->utc()->subDays($hourlyDays))
            ->delete();
        DB::table('security_events')
            ->where('created_at', '<', now()->utc()->subDays(30))
            ->delete();
    }
}
