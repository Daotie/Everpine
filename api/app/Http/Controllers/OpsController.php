<?php

namespace App\Http\Controllers;

use App\Services\CollectiveService;
use App\Services\ReleaseClock;
use App\Services\WishPreview;
use App\Services\SiteSettingsService;
use App\Services\SystemMetricsService;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class OpsController extends Controller
{
    public function __construct(
        private readonly SystemMetricsService $metrics,
        private readonly SiteSettingsService $settings,
        private readonly CollectiveService $collective
    ) {}

    private function admin(Request $r): object
    {
        return $r->attributes->get('ops_admin');
    }

    private function requireConfirmPassword(Request $r): void
    {
        $password = (string) $r->input('confirmPassword', '');
        abort_unless($password !== '' && Hash::check($password, $this->admin($r)->password_hash), 403, '危险操作需要二次验证管理员密码');
    }

    private function audit(Request $r, string $action, ?string $targetType = null, ?string $targetId = null, array $meta = []): void
    {
        $admin = $this->admin($r);
        $forbidden = ['password', 'confirmPassword', 'secret', 'token', 'box', 'content', 'plaintext', 'owner_hash'];
        $safeMeta = array_diff_key($meta, array_flip($forbidden));
        DB::table('admin_audit_logs')->insert([
            'admin_id' => $admin->id,
            'admin_username' => $admin->username,
            'action' => $action,
            'target_type' => $targetType,
            'target_id' => $targetId,
            'meta' => json_encode($safeMeta, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR),
            'ip' => $r->ip(),
            'created_at' => now()->utc(),
        ]);
    }

    public function overview(): array
    {
        $live = $this->metrics->collectLive();
        $now = now()->utc();

        $totalTrees = DB::table('trees')->count();
        $publicTrees = DB::table('trees')->where('visibility', 'public')->count();
        $privateTrees = DB::table('trees')->where('visibility', 'private')->count();
        $collectiveTrees = DB::table('trees')
            ->where('visibility', 'public')
            ->where('collective_opt_in', true)
            ->whereNotNull('collective_slot')
            ->count();

        $totalWishes = DB::table('wishes')->count();
        $encryptedWishes = DB::table('wishes')->where('private', true)->count();
        $publicWishes = $totalWishes - $encryptedWishes;
        $unlockedWishes = DB::table('wishes')
            ->join('trees', 'wishes.tree_id', '=', 'trees.id')
            ->where(function ($q) use ($now) {
                $q->whereNull('trees.opens_at')->orWhere('trees.opens_at', '<=', $now);
            })
            ->count();

        $openReports = DB::table('wish_reports')->where('status','!=','resolved')->count();
        $activeTrees24h = DB::table('trees')->where('updated_at', '>=', $now->copy()->subDay())->count();

        // Real 14-day daily new tree & wish growth
        $since14d = $now->copy()->subDays(13)->startOfDay();
        $dailyTrees = DB::table('trees')
            ->select(DB::raw('DATE(created_at) as d'), DB::raw('COUNT(*) as c'))
            ->where('created_at', '>=', $since14d)
            ->groupBy('d')->pluck('c', 'd')->all();
        $dailyWishes = DB::table('wishes')
            ->select(DB::raw('DATE(created_at) as d'), DB::raw('COUNT(*) as c'))
            ->where('created_at', '>=', $since14d)
            ->groupBy('d')->pluck('c', 'd')->all();
        $daily = [];
        for ($i = 13; $i >= 0; $i--) {
            $day = $now->copy()->subDays($i)->format('Y-m-d');
            $daily[] = [
                'date' => $day,
                'trees' => (int) ($dailyTrees[$day] ?? 0),
                'wishes' => (int) ($dailyWishes[$day] ?? 0),
            ];
        }

        $activeAlerts = DB::table('system_alerts')
            ->where('status', 'active')
            ->orderByDesc('triggered_at')
            ->limit(20)
            ->get();

        return [
            'live' => $live,
            'business' => [
                'identityModel' => 'zero-registration-keypair',
                'treeOwners' => $totalTrees,
                'activeOwners24h' => $activeTrees24h,
                'totalTrees' => $totalTrees,
                'publicTrees' => $publicTrees,
                'privateTrees' => $privateTrees,
                'collectiveTrees' => $collectiveTrees,
                'totalWishes' => $totalWishes,
                'publicWishes' => $publicWishes,
                'encryptedWishes' => $encryptedWishes,
                'unlockedWishes' => $unlockedWishes,
                'openReports' => $openReports,
                'databaseSizeMb' => $live['application']['mysql']['databaseSizeMb'],
                'daily' => $daily,
            ],
            'alerts' => $activeAlerts,
            'settings' => $this->settings->all(),
        ];
    }

    public function metricsHistory(Request $r): array
    {
        $range = in_array($r->query('range'), ['1h', '24h', '7d'], true) ? (string) $r->query('range') : '1h';
        return [
            'range' => $range,
            'points' => $this->metrics->history($range),
        ];
    }

    public function collectNow(Request $r): array
    {
        $live = $this->metrics->collectAndStore();
        $this->audit($r, 'metrics.collected');
        return ['live' => $live];
    }

    public function trees(Request $r): array
    {
        $q = trim((string) $r->query('q', ''));
        $vis = (string) $r->query('visibility', '');
        $rows = DB::table('trees')
            ->when($q !== '', function ($query) use ($q) {
                $query->where(function ($sub) use ($q) {
                    $sub->where('nickname', 'like', "%{$q}%")
                        ->orWhere('id', 'like', "%{$q}%")
                        ->orWhere('share', 'like', "%{$q}%");
                });
            })
            ->when(in_array($vis, ['public', 'unlisted', 'private'], true), fn ($query) => $query->where('visibility', $vis))
            ->orderByDesc('created_at')
            ->limit(100)
            ->get([
                'id', 'share', 'nickname', 'greeting', 'style', 'scene', 'lights',
                'visibility', 'accepting', 'collective_opt_in', 'collective_slot',
                'wish_quota', 'opens_at', 'created_at', 'updated_at',
            ]);

        $ids = $rows->pluck('id')->all();
        $counts = $ids
            ? DB::table('wishes')->select('tree_id', DB::raw('COUNT(*) as total'), DB::raw('SUM(CASE WHEN private=1 THEN 1 ELSE 0 END) as enc'))
                ->whereIn('tree_id', $ids)->groupBy('tree_id')->get()->keyBy('tree_id')
            : collect();

        return [
            'trees' => $rows->map(static fn (object $t) => [
                'id' => $t->id,
                'share' => $t->share,
                'nickname' => $t->nickname,
                'greeting' => $t->greeting,
                'style' => (int) $t->style,
                'visibility' => $t->visibility,
                'accepting' => (bool) $t->accepting,
                'collectiveOptIn' => (bool) $t->collective_opt_in,
                'collectiveSlot' => $t->collective_slot !== null ? (int) $t->collective_slot : null,
                'wishQuota' => $t->wish_quota !== null ? (int) $t->wish_quota : null,
                'wishCount' => (int) ($counts[$t->id]->total ?? 0),
                'encryptedCount' => (int) ($counts[$t->id]->enc ?? 0),
                'opensAt' => $t->opens_at ? Carbon::parse($t->opens_at, 'UTC')->timestamp : null,
                'createdAt' => Carbon::parse($t->created_at, 'UTC')->timestamp,
            ])->all(),
        ];
    }

    public function updateTree(Request $r, string $id): array
    {
        $data = $r->validate([
            'visibility' => 'sometimes|in:public,unlisted,private',
            'accepting' => 'sometimes|boolean',
            'collectiveOptIn' => 'sometimes|boolean',
            'wishQuota' => 'nullable|integer|min:1|max:50000',
        ]);

        return DB::transaction(function () use ($r, $id, $data) {
            $row = DB::table('trees')->where('id', $id)->lockForUpdate()->first();
            abort_unless($row, 404, '未找到该圣诞树');

            $vis = $data['visibility'] ?? $row->visibility;
            $optIn = array_key_exists('collectiveOptIn', $data) ? (bool) $data['collectiveOptIn'] : (bool) $row->collective_opt_in;
            if ($vis !== 'public') {
                $optIn = false;
            }
            $slot = $row->collective_slot;
            $joinedAt = $row->collective_joined_at;
            if ($optIn && $slot === null) {
                $slot = $this->collective->allocateSlot();
                $joinedAt = now()->utc();
            } elseif (!$optIn) {
                $slot = null;
            }

            $updates = [
                'visibility' => $vis,
                'accepting' => array_key_exists('accepting', $data) ? (bool) $data['accepting'] : (bool) $row->accepting,
                'collective_opt_in' => $optIn,
                'collective_slot' => $slot,
                'collective_joined_at' => $joinedAt,
                'collective_updated_at' => now()->utc()->format('Y-m-d H:i:s.u'),
                'updated_at' => now()->utc(),
            ];
            if (array_key_exists('wishQuota', $data)) {
                $updates['wish_quota'] = $data['wishQuota'];
            }

            DB::table('trees')->where('id', $id)->update($updates);
            $this->collective->invalidateCache();
            $this->audit($r, 'tree.updated', 'tree', $id, $data);

            return ['ok' => true, 'id' => $id, 'visibility' => $vis, 'collectiveSlot' => $slot];
        });
    }

    public function renewTreeShare(Request $r, string $id): array
    {
        $row = DB::table('trees')->where('id', $id)->first();
        abort_unless($row, 404, '未找到该圣诞树');
        $nextShare = bin2hex(random_bytes(16));
        DB::table('trees')->where('id', $id)->update([
            'share' => $nextShare,
            'collective_updated_at' => now()->utc()->format('Y-m-d H:i:s.u'),
            'updated_at' => now()->utc(),
        ]);
        $this->collective->invalidateCache();
        $this->audit($r, 'tree.share_renewed', 'tree', $id);
        return ['ok' => true, 'share' => $nextShare];
    }

    public function deleteTree(Request $r, string $id): array
    {
        $this->requireConfirmPassword($r);
        $deleted = DB::table('trees')->where('id', $id)->delete();
        abort_unless($deleted > 0, 404, '未找到该圣诞树');
        $this->collective->invalidateCache();
        $this->audit($r, 'tree.deleted', 'tree', $id);
        return ['ok' => true];
    }

    /**
     * List wishes for moderation.
     * E2EE PRIVACY INVARIANT: Private wishes NEVER expose ciphertext or plaintext to admins.
     */
    public function wishes(Request $r): array
    {
        $scope = (string) $r->query('scope', 'public');
        $rows = DB::table('wishes')
            ->join('trees', 'wishes.tree_id', '=', 'trees.id')
            ->when($scope === 'public', fn ($q) => $q->where('wishes.private', false))
            ->when($scope === 'private', fn ($q) => $q->where('wishes.private', true))
            ->orderByDesc('wishes.created_at')
            ->limit(100)
            ->get([
                'wishes.id', 'wishes.tree_id', 'trees.nickname as tree_nickname',
                'wishes.author', 'wishes.ornament', 'wishes.paper', 'wishes.slot',
                'wishes.private', 'wishes.content', 'wishes.created_at', 'trees.opens_at',
            ]);

        // Only group public attachments. Never join media files, paths or private metadata.
        $attachments = [];
        $publicIds = $rows->where('private', false)->pluck('id');
        if ($publicIds->isNotEmpty()) {
            $counts = DB::table('wish_attachments')->whereIn('wish_id', $publicIds)
                ->where('encrypted', false)->groupBy('wish_id', 'kind')
                ->select('wish_id', 'kind')->selectRaw('COUNT(*) AS total')->get();
            foreach ($counts as $a) $attachments[$a->wish_id][$a->kind] = (int) $a->total;
        }
        return [
            'wishes' => $rows->map(static function (object $w) use ($attachments) {
                $isPrivate = (bool) $w->private;
                $deadline = ReleaseClock::deadline($w->opens_at);
                $sealed = $deadline !== null && ReleaseClock::now() < $deadline;
                return [
                    'id' => $w->id,
                    'treeId' => $w->tree_id,
                    'treeNickname' => $w->tree_nickname,
                    'author' => $w->author,
                    'ornament' => (int) $w->ornament,
                    'paper' => $isPrivate ? null : $w->paper,
                    'hidden' => $w->slot === null,
                    'private' => $isPrivate,
                    // Strictly NULL for E2EE wishes — admins can NEVER read private wish plaintext.
                    'sealed' => $sealed,
                    'opensAt' => $deadline,
                    ...($isPrivate ? [] : ['attachmentKinds' => (object) ($attachments[$w->id] ?? [])]),
                    'contentPreview' => $isPrivate || $sealed ? null : mb_substr(
                        WishPreview::withoutBlankPrefix((string) $w->content), 0, 240
                    ),
                    'createdAt' => Carbon::parse($w->created_at, 'UTC')->timestamp,
                ];
            })->all(),
        ];
    }

    public function deleteWish(Request $r, string $id): array
    {
        $wish = DB::table('wishes')->where('id', $id)->first();
        abort_unless($wish, 404, '未找到该祝福');
        DB::table('wishes')->where('id', $id)->delete();
        $this->collective->invalidateCache();
        $this->audit($r, 'wish.deleted', 'wish', $id, ['treeId' => $wish->tree_id, 'private' => (bool) $wish->private]);
        return ['ok' => true];
    }

    public function reports(): array
    {
        $rows = DB::table('wish_reports')
            ->leftJoin('trees', 'trees.id', '=', 'wish_reports.tree_id')
            ->select('wish_reports.*', 'trees.opens_at')
            ->orderByRaw("CASE WHEN wish_reports.status = 'resolved' THEN 1 ELSE 0 END")
            ->orderByDesc('wish_reports.created_at')
            ->limit(100)
            ->get()->map(static function (object $row) {
                $deadline = ReleaseClock::deadline($row->opens_at);
                if ($deadline !== null && ReleaseClock::now() < $deadline) $row->reported_content = null;
                unset($row->opens_at);
                return $row;
            });
        return ['reports' => $rows];
    }

    public function updateReport(Request $r, string $id): array
    {
        return $this->setReviewStatus($r, 'wish_reports', $id);
    }

    public function updateFeedback(Request $r, string $id): array
    {
        return $this->setReviewStatus($r, 'feedback_reports', $id);
    }

    private function setReviewStatus(Request $r, string $table, string $id): array
    {
        $data = $r->validate(['status' => 'required|string|in:open,reviewing,resolved']);
        return DB::transaction(function () use ($r, $table, $id, $data) {
            $entry = DB::table($table)->where('id', $id);
            $row = (clone $entry)->lockForUpdate()->first(['status']);
            abort_unless($row, 404);
            if ($row->status !== $data['status']) {
                $entry->update($data);
                $this->audit($r, 'review.updated', $table, $id, $data);
            }
            return $data;
        });
    }

    public function feedbackImage(string $id): array
    {
        $image = DB::table('feedback_reports')->where('id',$id)->value('screenshot');
        abort_unless($image, 404);
        return ['image' => 'data:image/jpeg;base64,'.$image];
    }

    public function deleteReport(Request $r, string $id): array
    {
        $deleted = DB::table('wish_reports')->where('id', $id)->delete();
        abort_unless($deleted > 0, 404);
        $this->audit($r, 'report.deleted', 'wish_report', $id);
        return ['ok' => true];
    }

    public function collectiveOverview(): array
    {
        return $this->collective->snapshot();
    }

    public function removeFromCollective(Request $r, string $id): array
    {
        $updated = DB::table('trees')->where('id', $id)->update([
            'collective_opt_in' => false,
            'collective_slot' => null,
            'collective_updated_at' => now()->utc()->format('Y-m-d H:i:s.u'),
            'updated_at' => now()->utc(),
        ]);
        abort_unless($updated > 0, 404, '未找到该圣诞树');
        $this->collective->invalidateCache();
        $this->audit($r, 'collective.tree_removed', 'tree', $id);
        return ['ok' => true];
    }

    public function security(): array
    {
        $auditLogs = DB::table('admin_audit_logs')->orderByDesc('id')->limit(80)->get();
        $events = DB::table('security_events')->orderByDesc('id')->limit(80)->get();
        $eventStats = DB::table('security_events')
            ->select('type', DB::raw('COUNT(*) as count'))
            ->where('created_at', '>=', now()->utc()->subDays(7))
            ->groupBy('type')->pluck('count', 'type')->all();

        $filterCategories = array_map(
            static fn (string $key, array $cfg) => [
                'key' => $key,
                'label' => $cfg['label'] ?? $key,
                'patternCount' => isset($cfg['patterns']) ? count($cfg['patterns']) : (isset($cfg['bare_tlds']) ? count($cfg['bare_tlds']) : 0),
            ],
            array_keys(config('content_filter.categories', [])),
            array_values(config('content_filter.categories', []))
        );

        return [
            'auditLogs' => $auditLogs,
            'securityEvents' => $events,
            'eventStats7d' => $eventStats,
            'contentFilter' => [
                'enabled' => (bool) $this->settings->get('content_filter_enabled', true),
                'categories' => $filterCategories,
            ],
            'errorLogTail' => $this->readRedactedErrorLog(),
        ];
    }

    private function readRedactedErrorLog(): array
    {
        $logPath = storage_path('logs/laravel.log');
        if (!is_file($logPath) || !is_readable($logPath)) {
            return [];
        }
        // Never forward free-form messages, query parameters, bindings or stack traces to the browser.
        $file = @fopen($logPath, 'rb');
        if (!$file) {
            return [];
        }
        try {
            $length = (int) (fstat($file)['size'] ?? 0);
            fseek($file, max(0, $length - 131072));
            $lines = [];
            while (($line = fgets($file, 8192)) !== false) {
                if (preg_match('/^\[([0-9-]{10} [0-9:]{8})\] [\w.-]+\.(ERROR|CRITICAL|ALERT|EMERGENCY):/', $line, $matches)) {
                    $lines[] = $matches[1] . ' ' . $matches[2];
                }
            }
            return array_slice($lines, -40);
        } finally {
            fclose($file);
        }
    }

    public function backups(): array
    {
        return $this->metrics->inspectBackups();
    }

    public function alerts(): array
    {
        return [
            'alerts' => DB::table('system_alerts')->orderByDesc('triggered_at')->limit(60)->get(),
            'thresholds' => $this->settings->get('alert_thresholds', config('ops.alert_thresholds', [])),
        ];
    }

    public function resolveAlert(Request $r, string $id): array
    {
        $updated = DB::table('system_alerts')->where('id', $id)->update([
            'status' => 'resolved',
            'resolved_at' => now()->utc(),
            'updated_at' => now()->utc(),
        ]);
        abort_unless($updated > 0, 404);
        $this->audit($r, 'alert.resolved', 'system_alert', $id);
        return ['ok' => true];
    }

    public function getSettings(): array
    {
        return ['settings' => $this->settings->all()];
    }

    public function updateSettings(Request $r): array
    {
        $data = $r->validate([
            'maintenance_mode' => 'sometimes|boolean',
            'announcement' => 'sometimes|nullable|string|max:4000',
            'pause_tree_creation' => 'sometimes|boolean',
            'pause_wish_submission' => 'sometimes|boolean',
            'content_filter_enabled' => 'sometimes|boolean',
            'default_wish_quota' => 'sometimes|integer|min:10|max:50000',
            'ceremony_at' => 'sometimes|nullable|integer|min:1|max:4102444799',
            'peak_protection' => 'sometimes|boolean',
            'feature_flags' => 'sometimes|array',
            'feature_flags.*' => 'boolean',
            'media_quotas' => 'sometimes|array',
            'media_quotas.max_image_mb' => 'sometimes|integer|min:1|max:50',
            'media_quotas.max_audio_sec' => 'sometimes|integer|min:10|max:600',
            'media_quotas.max_audio_mb' => 'sometimes|integer|min:1|max:50',
            'media_quotas.max_attachments_per_wish' => 'sometimes|integer|min:1|max:30',
            'media_quotas.tree_storage_quota_mb' => 'sometimes|integer|min:10|max:5000',
            'alert_thresholds' => 'sometimes|array',
            'alert_thresholds.cpu_percent' => 'sometimes|numeric|min:10|max:100',
            'alert_thresholds.mem_percent' => 'sometimes|numeric|min:10|max:100',
            'alert_thresholds.disk_percent' => 'sometimes|numeric|min:10|max:100',
            'alert_thresholds.http_5xx_rate' => 'sometimes|numeric|min:0.1|max:100',
            'alert_thresholds.db_connections' => 'sometimes|integer|min:5|max:10000',
            'alert_thresholds.backup_max_age_hours' => 'sometimes|integer|min:1|max:720',
            'alert_thresholds.ssl_min_days' => 'sometimes|integer|min:1|max:180',
            'confirmPassword' => 'sometimes|nullable|string',
        ]);

        // Require secondary password verification for high-impact operational switches.
        $dangerousKeys = ['maintenance_mode', 'pause_tree_creation', 'pause_wish_submission', 'content_filter_enabled', 'peak_protection', 'feature_flags'];
        foreach ($dangerousKeys as $dk) {
            if (array_key_exists($dk, $data)) {
                $this->requireConfirmPassword($r);
                break;
            }
        }

        unset($data['confirmPassword']);
        $updated = $this->settings->update($data);
        \Illuminate\Support\Facades\Cache::forget('everpine.ceremony.schedule.v1');
        $this->audit($r, 'settings.updated', 'site_settings', 'global', $data);
        return ['settings' => $updated];
    }

    /** 17.1 Cloud Cost Monitor — honest integration status (never fabricates billing numbers). */
    public function cloudCost(): array
    {
        $provider = (string) config('ops.billing_provider', 'gcp');
        $exportFile = (string) config('ops.billing_json_path', '');
        if ($exportFile !== '' && is_file($exportFile) && is_readable($exportFile) && filesize($exportFile) <= 1048576) {
            $parsed = json_decode((string) file_get_contents($exportFile), true);
            if (is_array($parsed) && $parsed !== []) {
                return [
                    'configured' => true,
                    'provider' => $provider,
                    'dataFreshness' => 'delayed-billing-export',
                    'billing' => $parsed,
                ];
            }
        }
        return [
            'configured' => false,
            'provider' => $provider,
            'supportedProviders' => ['gcp', 'aliyun', 'generic'],
            'message' => '尚未配置只读云账单导出数据源。为防止虚假数据，当前显示未配置状态。',
            'setupGuide' => [
                'GCP：开启 Cloud Billing BigQuery 导出后，由最小权限定时任务生成只读 JSON 摘要并设置 CLOUD_BILLING_JSON_PATH。',
                '阿里云 ECS：迁移后可切换 CLOUD_BILLING_PROVIDER=aliyun 并接入只读 BSSOpenApi 账单摘要。',
            ],
        ];
    }

    /** 17.2 Capacity Forecasting — real growth rate calculation with explicit low-sample notice. */
    public function capacityForecast(): array
    {
        $live = $this->metrics->collectLive();
        $mediaBreakdown = DB::table('wish_attachments')
            ->select('kind', 'encrypted', DB::raw('COUNT(*) as cnt'), DB::raw('SUM(size_bytes) as bytes'))
            ->groupBy('kind', 'encrypted')
            ->get();

        $ciphertextBytes = (int) (DB::selectOne('SELECT COALESCE(SUM(OCTET_LENGTH(box)), 0) AS b FROM wishes WHERE private = 1')->b ?? 0);
        $logBytes = is_file(storage_path('logs/laravel.log')) ? (int) filesize(storage_path('logs/laravel.log')) : 0;

        $samples = DB::table('system_metrics')
            ->whereNotNull('disk_used_gb')
            ->where('recorded_at', '>=', now()->utc()->subDays(7))
            ->orderByDesc('recorded_at')
            ->limit(10080)
            ->get(['disk_used_gb', 'recorded_at'])->reverse();

        $forecast = [
            'sufficient' => false,
            'sampleCount' => $samples->count(),
            'dailyGrowthGb' => null,
            'estimatedDaysUntilFull' => null,
            'note' => '至少需要 3 个磁盘样本，且时间跨度达到 6 小时。',
        ];

        if ($samples->count() >= 3) {
            $first = $samples->first();
            $last = $samples->last();
            $spanDays = max(0.0, Carbon::parse($first->recorded_at, 'UTC')->diffInSeconds(Carbon::parse($last->recorded_at, 'UTC')) / 86400);
            if ($spanDays >= 0.25 && is_numeric($live['disk']['availableGb'])) {
                $deltaGb = max(0.0, (float) $last->disk_used_gb - (float) $first->disk_used_gb);
                $dailyGb = round($deltaGb / $spanDays, 4);
                $availGb = (float) ($live['disk']['availableGb'] ?? 0);
                $forecast = [
                    'sufficient' => true,
                    'sampleCount' => $samples->count(),
                    'spanDays' => round($spanDays, 2),
                    'dailyGrowthGb' => $dailyGb,
                    'estimatedDaysUntilFull' => $dailyGb > 0.001 ? (int) floor($availGb / $dailyGb) : null,
                    'note' => $dailyGb <= 0.001 ? '采样期间磁盘未持续增长，无法推算耗尽日期。' : null,
                ];
            }
        }

        return [
            'disk' => $live['disk'],
            'databaseSizeMb' => $live['application']['mysql']['databaseSizeMb'],
            'ciphertextMb' => round($ciphertextBytes / 1048576, 3),
            'logMb' => round($logBytes / 1048576, 3),
            'backups' => $live['backups'],
            'media' => $mediaBreakdown,
            'forecast' => $forecast,
        ];
    }

    /** 17.5 Version Management & Deployment Report (Ops-only, never exposed on public /status). */
    public function versionInfo(): array
    {
        $migrations = DB::table('migrations')->orderByDesc('id')->limit(10)->get(['migration', 'batch']);
        $commitFile = base_path('../.last_deployed_commit');
        $commit = is_file($commitFile) ? trim((string) file_get_contents($commitFile)) : 'untracked-local';
        $distIndex = base_path('../web/dist/index.html');
        return [
            'appVersion' => config('everpine.app_version', '3.2.0'),
            'cryptoProtocol' => config('everpine.crypto_protocol_version', 'EP1/EP2/EP3'),
            'gitCommit' => $commit,
            'frontendBuiltAt' => is_file($distIndex) ? filemtime($distIndex) : null,
            'phpVersion' => PHP_VERSION,
            'laravelVersion' => app()->version(),
            'migrationsCount' => DB::table('migrations')->count(),
            'recentMigrations' => $migrations,
        ];
    }

    /** 17.6 Isolated Backup Integrity Verification Drill (read-only, never touches production DB). */
    public function backupDrill(Request $r): array
    {
        $backups = $this->metrics->inspectBackups();
        $latest = $backups['latest'];
        if (!$latest) {
            return [
                'ok' => false,
                'checkedAt' => time(),
                'message' => '备份目录中未找到 .sql.gz 备份文件，无法执行完整性演练。',
            ];
        }
        $fullPath = rtrim($backups['directory'], '/\\') . DIRECTORY_SEPARATOR . basename($latest['name']);
        $gz = @gzopen($fullPath, 'rb');
        $head = $gz ? (string) gzread($gz, 2048) : '';
        if ($gz) gzclose($gz);
        $validSql = str_contains($head, 'CREATE TABLE') || str_contains($head, 'MySQL dump');
        $this->audit($r, 'backup.drill_verified', 'backup', $latest['name'], ['validSql' => $validSql, 'sizeMb' => $latest['sizeMb']]);
        return [
            'ok' => $validSql && $latest['valid'],
            'file' => $latest['name'],
            'sizeMb' => $latest['sizeMb'],
            'sha256' => $latest['sha256'],
            'validSqlHeader' => $validSql,
            'checkedAt' => time(),
            'note' => '完整导入恢复演练请在隔离临时库运行 deploy/scripts/restore-drill.sh，切勿覆盖生产库。',
        ];
    }

    /** 17.7 Server Migration Readiness Check (GCP -> Aliyun ECS / generic Linux, zero secrets). */
    public function migrationReadiness(): array
    {
        $live = $this->metrics->collectLive();
        $mediaCount = DB::table('wish_attachments')->count();
        $mediaBytes = (int) DB::table('wish_attachments')->sum('size_bytes');
        return [
            'portable' => true,
            'cloudLockIn' => 'none',
            'requirements' => [
                'os' => 'Ubuntu 22.04 / 24.04 LTS (Baota Panel or native Nginx)',
                'php' => 'PHP 8.3 (pdo_mysql, openssl, mbstring, fileinfo, curl, zip, opcache)',
                'mysql' => 'MySQL 8.4 (utf8mb4_unicode_ci)',
                'node' => 'Node 22 (build time only)',
            ],
            'inventory' => [
                'trees' => DB::table('trees')->count(),
                'wishes' => DB::table('wishes')->count(),
                'encryptedWishes' => DB::table('wishes')->where('private', true)->count(),
                'capsules' => DB::table('capsules')->count(),
                'villages' => DB::table('villages')->count(),
                'mediaFiles' => $mediaCount,
                'mediaMb' => round($mediaBytes / 1048576, 2),
                'databaseMb' => $live['application']['mysql']['databaseSizeMb'],
            ],
            'script' => 'deploy/scripts/migrate-assistant.sh',
            'securityNote' => '迁移导出包严禁包含 .env、数据库密码或私钥；请在新机单独配置 api/.env 并验证 SHA-256 校验值。',
        ];
    }

    /** 16. Feedback & Public Status Incidents management */
    public function feedbackList(): array
    {
        return [
            'feedback' => DB::table('feedback_reports')
                ->select('id', 'category', 'title', 'description', 'status', 'device_info', 'contact', 'created_at')
                ->selectRaw('screenshot IS NOT NULL AS has_image')
                ->orderByRaw("CASE WHEN status = 'resolved' THEN 1 ELSE 0 END")
                ->orderByDesc('created_at')->limit(100)->get(),
            'incidents' => DB::table('ops_incidents')->orderByDesc('created_at')->limit(30)->get(),
        ];
    }

    public function createIncident(Request $r): array
    {
        $data = $r->validate([
            'severity' => 'required|in:info,degraded,outage,maintenance',
            'status' => 'required|in:active,resolved,scheduled',
            'title' => 'required|string|max:160',
            'summary' => 'nullable|string|max:1000',
        ]);
        $id = (string) \Illuminate\Support\Str::uuid();
        $now = now()->utc();
        DB::table('ops_incidents')->insert([
            'id' => $id,
            'severity' => $data['severity'],
            'status' => $data['status'],
            'title' => $data['title'],
            'summary' => $data['summary'] ?? null,
            'starts_at' => $now,
            'resolved_at' => $data['status'] === 'resolved' ? $now : null,
            'created_at' => $now,
            'updated_at' => $now,
        ]);
        $this->audit($r, 'incident.created', 'ops_incident', $id, ['severity' => $data['severity']]);
        return ['id' => $id, 'ok' => true];
    }

    public function resolveIncident(Request $r, string $id): array
    {
        DB::table('ops_incidents')->where('id', $id)->update([
            'status' => 'resolved',
            'resolved_at' => now()->utc(),
            'updated_at' => now()->utc(),
        ]);
        $this->audit($r, 'incident.resolved', 'ops_incident', $id);
        return ['ok' => true];
    }
}
