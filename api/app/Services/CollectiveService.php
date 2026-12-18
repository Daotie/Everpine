<?php

namespace App\Services;

use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

class CollectiveService
{
    public const CACHE_KEY = 'everpine.collective.snapshot.v2';

    public function invalidateCache(): void
    {
        Cache::forget(self::CACHE_KEY);
    }

    /**
     * Allocate the earliest vacant non-negative triangular slot for a participating public tree.
     * Existing trees keep their slots permanently, avoiding layout reshuffles on new joins.
     */
    public function allocateSlot(): int
    {
        $used = DB::table('trees')
            ->whereNotNull('collective_slot')
            ->lockForUpdate()
            ->orderBy('collective_slot')
            ->pluck('collective_slot')
            ->all();

        $slot = 0;
        foreach ($used as $taken) {
            if ((int) $taken === $slot) {
                $slot++;
            } elseif ((int) $taken > $slot) {
                break;
            }
        }
        return $slot;
    }

    /** Compute stage metrics from real tree count. Never caps growth. */
    public function stageSummary(int $totalTrees, int $maxSlot = -1): array
    {
        $stages = config('collective.stages', []);
        $currentIdx = 0;
        foreach ($stages as $i => $st) {
            $currentIdx = $i;
            if ($st['capacity'] === null || $totalTrees < $st['capacity']) {
                break;
            }
        }
        $current = $stages[$currentIdx] ?? ['key' => 'starlight', 'name' => '星海', 'capacity' => null, 'rows' => null, 'tagline' => ''];
        $next = $stages[$currentIdx + 1] ?? null;

        // Calculate outline rows to show (always accommodates the highest occupied slot cleanly).
        $minRowsForSlots = $maxSlot >= 0 ? (int) ceil((sqrt(8 * ($maxSlot + 1) + 1) - 1) / 2) : 0;
        if ($current['rows'] !== null) {
            $outlineRows = max((int) $current['rows'], $minRowsForSlots);
        } else {
            // Infinite Starlight expansion: grow smoothly in bands of 6 rows ahead of current count.
            $outlineRows = max(48, $minRowsForSlots + 4);
        }
        $outlineSlots = intdiv($outlineRows * ($outlineRows + 1), 2);

        $capacity = $current['capacity'];
        $prevCap = $currentIdx > 0 ? (int) ($stages[$currentIdx - 1]['capacity'] ?? 0) : 0;
        $progress = $capacity === null
            ? 1.0
            : min(1.0, max(0.0, ($totalTrees - $prevCap) / max(1, $capacity - $prevCap)));

        return [
            'index' => $currentIdx,
            'key' => $current['key'],
            'name' => $current['name'],
            'tagline' => $current['tagline'],
            'capacity' => $capacity,
            'previousCapacity' => $prevCap,
            'progress' => round($progress, 4),
            'neededForNext' => $capacity === null ? 0 : max(0, $capacity - $totalTrees),
            'nextStageName' => $next['name'] ?? null,
            'outlineRows' => $outlineRows,
            'outlineSlots' => $outlineSlots,
            'stages' => array_map(static fn (array $s, int $i) => [
                'index' => $i,
                'key' => $s['key'],
                'name' => $s['name'],
                'capacity' => $s['capacity'],
            ], $stages, array_keys($stages)),
        ];
    }

    public function growthStage(object $row, int $visibleCount, int $now): int
    {
        $fraction = 1.0;
        if ($row->growth === 'count') {
            $fraction = sqrt(min(1.0, max(0, $visibleCount) / 100.0));
        } elseif ($row->growth === 'time' && $row->opens_at) {
            $created = Carbon::parse($row->created_at, 'UTC')->timestamp;
            $opens = Carbon::parse($row->opens_at, 'UTC')->timestamp;
            if ($opens > $created) {
                $t = min(1.0, max(0.0, ($now - $created) / ($opens - $created)));
                $fraction = $t * $t * (3 - 2 * $t);
            }
        }
        if ($fraction < 0.2) return 0;
        if ($fraction < 0.45) return 1;
        if ($fraction < 0.72) return 2;
        if ($fraction < 0.92) return 3;
        return 4;
    }

    /**
     * Build the real public-only dataset for The Everpine Collective.
     * NEVER exposes internal tree UUIDs, owner hashes, private keys, private wishes, or unopened text.
     */
    public function snapshot(): array
    {
        $ttl = (int) config('collective.cache_ttl', 10);
        return Cache::remember(self::CACHE_KEY, $ttl, function () {
            $now = time();
            $rows = DB::table('trees')
                ->where('visibility', 'public')
                ->where('collective_opt_in', true)
                ->whereNotNull('collective_slot')
                ->orderBy('collective_slot')
                ->get([
                    'id', 'year', 'share', 'public_key', 'nickname', 'greeting',
                    'style', 'scene', 'lights', 'topper', 'foreground', 'growth',
                    'accepting', 'opens_at', 'created_at',
                    'collective_slot', 'collective_joined_at', 'collective_updated_at',
                ]);

            $treeIds = $rows->pluck('id')->all();
            [$wishCounts, $ornamentSamples, $publicCounts] = $this->decorations($treeIds);

            $trees = [];
            $maxSlot = -1;
            $latestCursor = '';
            foreach ($rows as $row) {
                $slot = (int) $row->collective_slot;
                if ($slot > $maxSlot) {
                    $maxSlot = $slot;
                }
                $visibleCount = $wishCounts[$row->id] ?? 0;
                $rawPub = base64_decode((string) $row->public_key, true);
                $fingerprint = $rawPub ? hash('sha256', $rawPub) : '';
                $updatedStr = (string) ($row->collective_updated_at ?? $row->collective_joined_at ?? $row->created_at);
                if ($updatedStr > $latestCursor) {
                    $latestCursor = $updatedStr;
                }

                $trees[] = [
                    'slot' => $slot,
                    'year' => (int) $row->year,
                    'share' => $row->share,
                    'fingerprint' => $fingerprint,
                    'nickname' => $row->nickname,
                    'greeting' => $row->greeting,
                    'style' => (int) $row->style,
                    'scene' => (int) $row->scene,
                    'lights' => (int) $row->lights,
                    'topper' => $row->topper !== null ? (int) $row->topper : null,
                    'foreground' => (int) $row->foreground,
                    'growth' => $row->growth,
                    'growthStage' => $this->growthStage($row, $visibleCount, $now),
                    'wishCount' => $visibleCount,
                    'ornaments' => array_column($ornamentSamples[$row->id] ?? [], 'ornament'),
                    'ornamentSlots' => array_column($ornamentSamples[$row->id] ?? [], 'slot'),
                    'publicWishCount' => $publicCounts[$row->id] ?? 0,
                    'accepting' => (bool) $row->accepting,
                    'joinedAt' => $row->collective_joined_at ? Carbon::parse($row->collective_joined_at, 'UTC')->timestamp : Carbon::parse($row->created_at, 'UTC')->timestamp,
                    'updatedAt' => $updatedStr,
                ];
            }

            $total = count($trees);
            return [
                'stats' => [
                    'totalTrees' => $total,
                    'participants' => $total,
                    'totalPublicWishes' => array_sum($publicCounts),
                ],
                'stage' => $this->stageSummary($total, $maxSlot),
                'years' => array_values(array_unique(array_column($trees, 'year'))),
                'cursor' => $latestCursor,
                'serverTime' => $now,
                'trees' => $trees,
            ];
        });
    }

    // Do not fetch letter bodies, author names, attachments or private decorations for shared views.
    public function decorations(array $ids): array
    {
        $totals = $samples = $public = [];
        foreach (array_chunk($ids, 1000) as $batch) {
            $visible = DB::table('wishes')->whereIn('tree_id', $batch)->whereNotNull('slot');
            $counts = (clone $visible)->select('tree_id', DB::raw('COUNT(*) AS total'),
                DB::raw('SUM(CASE WHEN private = 0 THEN 1 ELSE 0 END) AS published'))
                ->groupBy('tree_id')->get();
            foreach ($counts as $row) {
                $totals[$row->tree_id] = (int) $row->total;
                $public[$row->tree_id] = (int) $row->published;
            }

            $ranked = $visible->where('private', false)->select('tree_id', 'slot', 'ornament',
                DB::raw('ROW_NUMBER() OVER (PARTITION BY tree_id ORDER BY slot) AS position_in_tree'));
            foreach (DB::query()->fromSub($ranked, 'ranked')->where('position_in_tree', '<=', 6)
                ->orderBy('slot')->get() as $item) {
                $samples[$item->tree_id][] = ['slot' => (int) $item->slot, 'ornament' => (int) $item->ornament];
            }
        }
        return [$totals, $samples, $public];
    }

    /** Annual views reflect current opt-in permissions, including later withdrawals. */
    public function annual(int $year): array
    {
        $data = $this->snapshot();
        $trees = array_values(array_filter($data['trees'], static fn (array $t) => $t['year'] === $year));
        $count = count($trees);
        $data['trees'] = $trees;
        $data['stats'] = [
            'totalTrees' => $count,
            'participants' => $count,
            'totalPublicWishes' => array_sum(array_column($trees, 'publicWishCount')),
        ];
        $data['stage'] = $this->stageSummary($count, $count ? max(array_column($trees, 'slot')) : -1);
        $data['cursor'] = '';
        return $data;
    }

    /** Lightweight incremental polling response: returns only trees updated since cursor + active slot set. */
    public function incremental(?string $since): array
    {
        $full = $this->snapshot();
        if (!$since) {
            return $full;
        }
        $changed = array_values(array_filter(
            $full['trees'],
            static fn (array $t) => ($t['updatedAt'] ?? '') > $since
        ));
        return [
            'incremental' => true,
            'stats' => $full['stats'],
            'stage' => $full['stage'],
            'cursor' => $full['cursor'],
            'years' => $full['years'],
            'serverTime' => $full['serverTime'],
            'activeSlots' => array_map(static fn (array $t) => $t['slot'], $full['trees']),
            'changed' => $changed,
        ];
    }
}
