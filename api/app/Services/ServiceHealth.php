<?php

namespace App\Services;

use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Throwable;

/** Local readiness samples do not measure Internet reachability. */
final class ServiceHealth
{
    public function __construct(private readonly SiteSettingsService $settings) {}

    public function current(): array
    {
        $media = storage_path('app/everpine_media');
        $storageOk = is_dir($media) ? is_writable($media) : (!file_exists($media) && is_writable(storage_path('app')));
        $index = base_path('../web/dist/index.html');
        $webOk = is_readable($index) && filesize($index) > 0;
        $incidents = [];
        $announcement = '';
        $state = 'operational';
        $dbOk = false;
        try {
            $dbOk = (int) DB::selectOne('SELECT 1 AS ok')->ok === 1;
            $config = $this->settings->all();
            $announcement = (string) ($config['announcement'] ?? '');
            $incidents = DB::table('ops_incidents')
                ->orderByRaw("CASE WHEN status = 'active' THEN 0 ELSE 1 END")
                ->orderByDesc('created_at')
                ->limit(15)
                ->get(['id', 'severity', 'status', 'title', 'summary', 'starts_at', 'resolved_at', 'created_at']);
            $active = DB::table('ops_incidents')->where('status', 'active')->distinct()->pluck('severity');
            if ($active->contains('outage')) {
                $state = 'outage';
            } elseif (!empty($config['maintenance_mode']) || $active->contains('maintenance')) {
                $state = 'maintenance';
            } elseif (!empty($config['peak_protection']) || !$storageOk || $active->contains('degraded')) {
                $state = 'degraded';
            }
        } catch (Throwable) {
            $state = 'outage';
        }
        if (!$dbOk || !$webOk) {
            $state = 'outage';
        }

        return [
            'overall' => $state,
            'announcement' => $announcement,
            'services' => [
                ['key' => 'web', 'name' => '首页文件', 'status' => $webOk ? 'operational' : 'outage'],
                ['key' => 'api', 'name' => '状态查询', 'status' => 'operational'],
                ['key' => 'database', 'name' => '数据库连接', 'status' => $dbOk ? 'operational' : 'outage'],
                ['key' => 'storage', 'name' => '附件存储', 'status' => $storageOk ? 'operational' : 'degraded'],
                ['key' => 'mail', 'name' => '邮件投递', 'status' => !empty($config['feature_flags']['email_notify']) ? 'unknown' : 'standby'],
            ],
            'incidents' => $incidents,
            'checkedAt' => now()->timestamp,
        ];
    }

    /** Only meter explicit checks. Legacy telemetry and missing intervals are unknown. */
    public function history(): array
    {
        $end = now()->utc();
        $start = $end->copy()->startOfHour()->subHours(23);
        $hours = [];
        for ($i = 0; $i < 24; ++$i) {
            $hours[] = ['at' => $start->copy()->addHours($i)->timestamp, 'total' => 0, 'healthy' => 0];
        }
        try {
            $samples = DB::table('system_metrics')
                ->where('granularity', 'raw')
                ->whereBetween('recorded_at', [$start, $end])
                ->whereNotNull('payload->readiness')
                ->get(['recorded_at', 'payload->readiness as readiness']);
            foreach ($samples as $sample) {
                if (!in_array($sample->readiness, ['operational', 'degraded', 'maintenance', 'outage'], true)) {
                    continue;
                }
                $hour = intdiv(Carbon::parse($sample->recorded_at, 'UTC')->timestamp - $start->timestamp, 3600);
                ++$hours[$hour]['total'];
                if ($sample->readiness === 'operational') {
                    ++$hours[$hour]['healthy'];
                }
            }
        } catch (Throwable) {
            return [];
        }

        return $hours;
    }
}
