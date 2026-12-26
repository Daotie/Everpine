<?php

namespace App\Services;

use Illuminate\Contracts\Cache\LockTimeoutException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/** Simulated outdoor visits only. No NPC ever opens a home or writes a resident visit. */
final class VillageStreet
{
    private const INTERVAL = 120000;
    private const FIRST_IN = 30000;
    private const HOURS = 6;
    private const HISTORY = 12;

    private function key(object $village): string
    {
        return 'village-street:v1:'.$village->id;
    }

    /**
     * Publish at most two previous stops and two ahead. Retain the scheduled
     * events in a single bounded snapshot, including the original addressee.
     * Never fill a gap retrospectively when a quiet town becomes active again.
     */
    public function timetable(object $village): array
    {
        $key = $this->key($village);
        try {
            return Cache::lock($key.':lock', 5)->block(1, function () use ($key, $village) {
                $now = now()->getTimestampMs();
                $cutoff = $now - self::HOURS * 3600000;
                $saved = Cache::get($key, []);
                $events = array_values(array_filter($saved, fn ($v) => $v['at'] > $cutoff));
                $recent = array_slice($events, -4);
                $members = DB::table('village_members')->where('village_id', $village->id)
                    ->where('status', 'approved')->whereNotNull('slot');

                // Verify the four candidate addresses again after a departure.
                $active = (clone $members)->whereIn('slot', array_column($recent, 'slot'))->pluck('id', 'slot');
                $events = array_values(array_filter($events, fn ($v) =>
                    $v['at'] <= $now || $active->get($v['slot']) === $v['member']));
                $future = array_filter($events, fn ($v) => $v['at'] > $now);
                $last = end($events);
                $at = max($now + self::FIRST_IN, ($last['at'] ?? 0) + self::INTERVAL);
                $past = array_filter($recent, fn ($v) =>
                    $v['at'] <= $now && $active->get($v['slot']) === $v['member']);
                $window = array_merge(array_slice($past, -2), $future);

                if (count($future) < 2) {
                    $count = (clone $members)->count();
                    for ($i = count($future); $count && $i < 2; $i++, $at += self::INTERVAL) {
                        // Draw from occupied slots, including remote plots and villages with gaps.
                        $resident = (clone $members)->orderBy('slot')->offset(random_int(0, $count - 1))
                            ->first(['id','slot']);
                        if (!$resident) break;
                        $id = $last ? ($last['id'] + random_int(1, 2)) % 3 : random_int(0, 2);
                        $last = ['id'=>$id, 'slot'=>(int) $resident->slot, 'at'=>$at, 'member'=>$resident->id];
                        $events[] = $window[] = $last;
                    }
                }
                if ($events !== $saved) {
                    abort_unless(Cache::put($key, $events, self::HOURS * 3600 + 300), 503);
                }
                return ['now'=>$now, 'visits'=>array_map(static fn ($v) => [
                    'id'=>$v['id'], 'slot'=>$v['slot'], 'at'=>$v['at'],
                ], $window)];
            });
        } catch (LockTimeoutException) {
            abort(503, '小镇行程正在更新，请稍后再试');
        }
    }

    /** Read only after the current home owner has been authenticated. */
    public function footprints(object $village, string $resident, int $slot): array
    {
        $now = now()->getTimestampMs();
        $cutoff = $now - self::HOURS * 3600000;
        $matches = [];
        foreach (array_reverse(Cache::get($this->key($village), [])) as $v) {
            if ($v['at'] <= $cutoff) break;
            if ($v['at'] > $now || $v['slot'] !== $slot || $v['member'] !== $resident) continue;
            $matches[] = ['id'=>$v['id'], 'at'=>$v['at']];
            if (count($matches) === self::HISTORY) break;
        }
        return $matches;
    }
}
