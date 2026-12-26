<?php

namespace App\Http\Controllers;

use App\Services\BakeryCrew;
use App\Services\VillageAccess;
use Illuminate\Contracts\Cache\LockTimeoutException;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;

final class VillagePresenceController
{
    private const TTL = 10;

    private const MAX_ACTIVE = 128;

    private const MAX_NEARBY = 16;

    private const RADIUS = 65;

    private const COOLDOWN_MS = 1500;

    private const CAMP_RADIUS = 6;

    private const SEATS = 6;

    private const GOAL = 6;

    public function __invoke(Request $request, string $slug, VillageAccess $access): JsonResponse
    {
        [$village, $caller] = $access->resolve($request, $slug, true);
        $actor = $caller['memberId'];
        abort_unless($actor, 403, '加入小镇后才能与其他居民同屏');
        abort_unless($request->isJson() && strlen($request->getContent()) <= 1024, 422);
        $data = Validator::make($request->json()->all(), [
            'session' => 'required|string|regex:/^[0-9a-f]{32}$/D',
            'seq' => 'required|integer:strict|min:1|max:2147483647',
            'mode' => 'required|in:hidden,friends,village',
            'pose' => 'exclude_if:mode,hidden|required|array:x,z,yaw,action,look',
            'pose.x' => 'exclude_if:mode,hidden|required|numeric|between:-10000,10000',
            'pose.z' => 'exclude_if:mode,hidden|required|numeric|between:-10000,10000',
            'pose.yaw' => 'exclude_if:mode,hidden|required|numeric|between:-6.29,6.29',
            'pose.action' => 'exclude_if:mode,hidden|required|in:idle,wave,sit,warm,snow,skate,piano,dance',
            'pose.look' => 'exclude_if:mode,hidden|required|array:hair,coat,scarf,face|size:4',
            'pose.look.*' => 'exclude_if:mode,hidden|required|integer:strict|between:0,19',
            'sites' => 'sometimes|array:fire,bakery,music|required_array_keys:fire,bakery,music',
            'sites.*' => 'required|integer:strict|between:0,575',
            'camp' => 'sometimes|array:action,id,activity|required_array_keys:action,id',
            'camp.activity' => 'sometimes|required|string|in:fire,bakery,music',
            'camp.action' => 'required_with:camp|string|in:join,leave,feed',
            'camp.id' => 'required_with:camp|integer:strict|min:1|max:2147483647',
            'crew' => 'sometimes|prohibits:camp|array:op,id,order,i|required_array_keys:op,id',
            'crew.op' => 'required_with:crew|string|in:baker,server,leave,bake,oven,spread,brew,pour,undo,serve,return,again',
            'crew.id' => 'required_with:crew|integer:strict|min:1|max:2147483647',
            'crew.order' => 'required_if:crew.op,bake,oven,spread,brew,pour,undo,serve,return,again|integer:strict|min:1|max:2147483647',
            'crew.i' => 'required_if:crew.op,bake,spread|integer:strict|between:0,2',
            // A client may acknowledge the last authorized roster to avoid
            // receiving identical peer JSON. It is only a cache hint. The
            // roster is rebuilt and privacy-filtered on every request below.
            'peerDigest' => 'sometimes|string|regex:/^[a-f0-9]{64}$/iD',
        ])->validate();

        // Per-resident guard is independent of the shared network limit.
        abort_if(RateLimiter::hit('town-pulse:'.hash('sha256', $actor), 60) > 100, 429);
        $key = 'village-presence:v4:'.$village->id;
        try {
            [$roster, $camp, $crew] = Cache::lock($key.':lock', 4)->block(1, fn () => $this->publish($key, $actor, $data));
        } catch (LockTimeoutException) {
            abort(503, '小镇同屏繁忙，请稍后再试');
        }
        $peers = $roster ? $this->nearby($village->id, $actor, $roster) : [];
        $peersDigest = hash('sha256', json_encode($peers, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
        // Keep the full array for old clients. New clients receive a null
        // marker only after the server has recomputed the authorized array and
        // proved it is byte-for-byte equal to the requested digest.
        $wirePeers = isset($data['peerDigest']) && hash_equals($data['peerDigest'], $peersDigest) ? null : $peers;

        return response()->json(['peers' => $wirePeers, 'peersDigest' => $peersDigest, 'camp' => $camp, 'crew' => $crew])
            ->header('Cache-Control', 'private, no-store');
    }

    /** One encrypted snapshot per village, never an append-only movement log. */
    private function publish(string $key, string $actor, array $data): array
    {
        $now = now()->getTimestampMs();
        $roster = [];
        $games = [];
        $camp = null;
        $blob = Cache::get($key);
        if (is_string($blob)) {
            try {
                $snapshot = json_decode(Crypt::decryptString($blob), true, flags: JSON_THROW_ON_ERROR);
                $roster = array_filter($snapshot['roster'], fn ($row) => $row['expires'] > $now);
                $games = array_filter($snapshot['games'], fn ($game) => $game['until'] > $now);
            } catch (DecryptException|\JsonException) {
                Cache::forget($key);
            }
        }
        $old = $roster[$actor] ?? null;
        $session = $data['session'];
        // Reuse a bounded key even on file stores where expiry is lazy.
        $closed = $key.':closed:'.hash('sha256', $actor);
        $digest = hash('sha256', $session);
        $retired = Cache::get($closed, []);
        if ($data['mode'] === 'hidden') {
            // A leave can arrive before an already issued heartbeat, even the first one.
            $retired = array_filter($retired, fn ($expiry) => $expiry > $now);
            $retired[$digest] = $now + 60000;
            abort_unless(Cache::put($closed, array_slice($retired, -64, null, true), 60), 503);
            if (! $old || $old['session'] !== $session) {
                return [[], null, null];
            }
            unset($roster[$actor]);
        } else {
            abort_if(($retired[$digest] ?? 0) > $now, 409);
            abort_if($old && ($old['session'] !== $session || $old['seq'] >= $data['seq']), 409);
            abort_if(! $old && count($roster) >= self::MAX_ACTIVE, 429);
            $pose = $data['pose'];
            $roster[$actor] = [
                'id' => $old['id'] ?? Str::random(20),
                'expires' => $now + self::TTL * 1000,
                'session' => $session,
                'seq' => (int) $data['seq'],
                'mode' => $data['mode'],
                'pose' => [
                    'x' => round((float) $pose['x'], 1),
                    'z' => round((float) $pose['z'], 1),
                    'yaw' => round((float) $pose['yaw'], 2),
                    'action' => $pose['action'],
                    'look' => array_map('intval', $pose['look']),
                ],
            ];
            if (isset($data['sites'])) {
                $distances = $this->distances($roster[$actor]['pose'], $data['sites']);
                $camp = $this->camp($roster, $games, $actor, $old, $data['camp'] ?? [], $now, $data['sites'], $distances);
            } elseif (isset($data['camp']) || isset($data['crew'])) {
                // Older clients can still walk and see neighbours but cannot join a stale location.
                abort(422, '小镇活动地点已更新，请刷新页面');
            }
        }
        $atBakery = ($distances['bakery'] ?? INF) <= self::CAMP_RADIUS ** 2;
        $crew = BakeryCrew::pulse($roster, $games, $actor, $old, $data, $now, $atBakery);
        if ($roster) {
            $encrypted = Crypt::encryptString(json_encode(compact('roster', 'games'), JSON_THROW_ON_ERROR));
            abort_unless(Cache::put($key, $encrypted, self::TTL), 503);
        } else {
            Cache::forget($key);
        }

        return [$data['mode'] === 'hidden' ? [] : $roster, $camp, $crew];
    }

    private function center(string $activity, int $site): array
    {
        $angle = ($site % 64) * M_PI / 32;
        $ring = intdiv($site, 64);
        $radius = $activity === 'fire' ? 18 + $ring * 3 : 10 + $ring * 2;

        return [round(sin($angle) * $radius, 3), round(cos($angle) * $radius, 3)];
    }

    private function distances(array $pose, array $sites): array
    {
        $distances = [];
        foreach (['fire', 'bakery', 'music'] as $name) {
            [$x, $z] = $this->center($name, $sites[$name]);
            $distances[$name] = ($pose['x'] - $x) ** 2 + ($pose['z'] - $z) ** 2;
        }

        return $distances;
    }

    /** One lock covers all games, including a move from one game to another. */
    private function camp(array &$roster, array &$games, string $actor, ?array $old, array $command, int $now, array $sites, array $distances): ?array
    {
        $me = &$roster[$actor];
        $lastId = $old['commandId'] ?? 0;
        $me['commandId'] = max($lastId, $command['id'] ?? 0);
        $action = $me['commandId'] > $lastId ? $command['action'] : null;
        $seated = $old['activity'] ?? null;
        if ($seated && ($old['site'] !== $sites[$seated] || $distances[$seated] > self::CAMP_RADIUS ** 2)) {
            $seated = null;
        }
        $activity = ($action ? ($command['activity'] ?? null) : null)
            ?? $seated ?? array_search(min($distances), $distances, true);
        $private = $me['mode'] !== 'village';
        if ($private || $distances[$activity] > self::RADIUS ** 2) {
            if (! $action || $action === 'leave') {
                return null;
            }

            return ['activity' => $activity, 'seat' => -1, 'players' => 0, 'heat' => 0, 'goal' => self::GOAL,
                'cooldown' => 0, 'lastSeat' => -1, 'actionSeq' => 0, 'bonus' => 0,
                'celebrating' => false, 'error' => $private ? 'private' : 'distance'];
        }

        $error = null;
        $occupied = [];
        $conflict = [];
        foreach ($roster as $entry) {
            if (! isset($entry['activity'])) {
                continue;
            }
            $name = $entry['activity'];
            if ($entry['site'] !== $sites[$name]) {
                $conflict[$name] = true;
            } else {
                $occupied[$name][] = $entry['seat'];
            }
        }
        if ($seated && ! ($action === 'leave' && $activity === $seated)) {
            $me['activity'] = $seated;
            $me['seat'] = $old['seat'];
            $me['site'] = $old['site'];
        }
        if ($action && $action !== 'leave' && $distances[$activity] > self::CAMP_RADIUS ** 2) {
            $error = 'distance';
        } elseif (isset($conflict[$activity]) && $action && $action !== 'leave') {
            $error = 'seat';
        } elseif ($action === 'join' && $activity !== $seated) {
            $free = array_diff(range(0, self::SEATS - 1), $occupied[$activity] ?? []);
            if ($free) {
                $me['activity'] = $activity;
                $me['seat'] = reset($free);
                $me['site'] = $sites[$activity];
            } else {
                $error = 'full';
            }
        } elseif ($action === 'feed' && $activity !== $seated) {
            $error = 'seat';
        }

        // Failed switches never evict a valid seat or send a feed to another game.
        $activity = $me['activity'] ?? $activity;
        $players = count($occupied[$activity] ?? []) + (int) isset($me['seat']);
        $site = $sites[$activity];
        $game = ($games[$activity]['site'] ?? null) === $site ? $games[$activity] : [
            'site' => $site,
            'heat' => 0, 'last' => null, 'lastSeat' => -1, 'actionSeq' => 0, 'bonus' => 0, 'at' => 0, 'until' => 0,
        ];
        if ($action === 'feed' && ! $error && $game['heat'] < self::GOAL) {
            $elapsed = $now - $game['at'];
            if ($players > 1 && $game['last'] === $actor) {
                $error = 'turn';
            } elseif ($elapsed >= self::COOLDOWN_MS) {
                $handoff = $game['last'] !== $actor && $elapsed <= 4000 && ($roster[$game['last']]['activity'] ?? null) === $activity;
                $game['bonus'] = (int) ($handoff && $game['heat'] + 1 < self::GOAL);
                $game['heat'] += 1 + $game['bonus'];
                $game['last'] = $actor;
                $game['lastSeat'] = $me['seat'];
                $game['actionSeq']++;
                $game['at'] = $now;
                $game['until'] = $now + ($game['heat'] === self::GOAL ? 12000 : 60000);
                $games[$activity] = $game;
            }
        }
        $celebration = $game['heat'] === self::GOAL;
        $next = $celebration ? $game['until'] : $game['at'] + self::COOLDOWN_MS;
        $result = [
            'activity' => $activity, 'seat' => $me['seat'] ?? -1, 'players' => $players, 'heat' => $game['heat'],
            'goal' => self::GOAL, 'celebrating' => $celebration,
            'waitingForPartner' => $players > 1 && $game['last'] === $actor,
            'lastSeat' => $game['lastSeat'], 'actionSeq' => $game['actionSeq'], 'bonus' => $game['bonus'],
            'cooldown' => max(0, (int) ceil(($next - $now) / 1000)),
        ];
        if ($error) {
            $result['error'] = $error;
        }

        return $result;
    }

    private function seatPose(string $activity, int $seat, int $site): array
    {
        [$cx, $cz] = $this->center($activity, $site);
        if ($activity === 'fire') {
            $angle = $seat * M_PI / 3;
            $x = $cx + sin($angle) * 1.7;
            $z = $cz + cos($angle) * 1.7;
        } else {
            $x = $cx + ($seat % 3 - 1) * 1.2;
            $z = $cz + 1.6 + intdiv($seat, 3) * 1.2;
        }

        return ['x' => $x, 'z' => $z, 'yaw' => atan2($cx - $x, $cz - $z), 'activity' => $activity, 'campSeat' => $seat];
    }

    private function nearby(string $village, string $actor, array $roster): array
    {
        $me = $roster[$actor];
        $distances = [];
        foreach ($roster as $member => $entry) {
            if ($member === $actor) {
                continue;
            }
            $distance = ($entry['pose']['x'] - $me['pose']['x']) ** 2
                + ($entry['pose']['z'] - $me['pose']['z']) ** 2;
            if ($distance <= self::RADIUS ** 2) {
                $together = isset($me['activity']) && $me['activity'] === ($entry['activity'] ?? null);
                $distances[$member] = $together ? -1 : $distance;
            }
        }
        if (! $distances) {
            return [];
        }
        asort($distances);
        // Check membership, both favorites and nickname visibility anew on every read.
        $allowed = DB::table('village_members as m')
            ->join('trees as t', 'm.tree_id', '=', 't.id')
            ->leftJoin('village_favorites as a', fn ($j) => $j
                ->on('a.resident_id', '=', 'm.id')->where('a.actor_id', $actor))
            ->leftJoin('village_favorites as b', fn ($j) => $j
                ->on('b.actor_id', '=', 'm.id')->where('b.resident_id', $actor))
            ->where('m.village_id', $village)->where('m.status', 'approved')
            ->whereIn('m.id', array_keys($distances))
            ->get(['m.id', 'm.slot', 't.nickname', 't.visibility', 'a.actor_id as outgoing', 'b.resident_id as incoming'])
            ->keyBy('id');
        $result = [];
        foreach ($distances as $member => $_) {
            $resident = $allowed->get($member);
            if (! $resident) {
                continue;
            }
            $entry = $roster[$member];
            if (($me['mode'] === 'friends' || $entry['mode'] === 'friends')
                && (! $resident->incoming || ! $resident->outgoing)) {
                continue;
            }
            $visible = in_array($resident->visibility, ['public', 'unlisted'], true);
            $peer = $entry['pose'] + [
                'id' => $entry['id'],
                'slot' => (int) $resident->slot,
                'name' => $visible && $resident->nickname ? $resident->nickname : '小镇居民',
            ];
            if (isset($entry['seat'])) {
                $peer = $this->seatPose($entry['activity'], $entry['seat'], $entry['site']) + $peer;
            }
            $result[] = $peer;
            if (count($result) === self::MAX_NEARBY) {
                break;
            }
        }

        return $result;
    }
}
