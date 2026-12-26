<?php

namespace App\Services;

/**
 * Called under the village presence lock. The only persisted state is in the
 * encrypted, expiring presence snapshot. No personal bakery save is involved.
 */
final class BakeryCrew
{
    private const GOAL = 3;
    private const READY = 4000;
    private const BURNT = 14000;
    private const COCOA = 3000;

    private static function ticket(int $served, int $number): array
    {
        $limit = 42000 - 6000 * $served;
        return [
            'number'=>$number, 'served'=>$served, 'limit'=>$limit, 'left'=>$limit,
            'recipe'=>$served === 0 ? 0 : ($number % 2 + 1),
            'flavor'=>$served === 0 ? 0 : ($number % 2 + 1),
            'needsDrink'=>$served !== 1, 'recipeInOven'=>-1, 'elapsed'=>0,
            'plate'=>-1, 'topping'=>-1, 'drink'=>false, 'brew'=>0, 'cups'=>0,
            'preparedBy'=>null, 'earnedBy'=>[],
        ];
    }

    /** The server advances both stations together, stopping where a seat expired. */
    private static function advance(array &$game, int $now): void
    {
        $delta = max(0, min($game['runningUntil'], $now) - $game['at']);
        $game['at'] = $now;
        if (!$delta || $game['served'] === self::GOAL) return;
        $game['left'] -= $delta;
        if ($game['left'] <= 0) {
            $game['missed']++;
            $game = self::ticket($game['served'], $game['number'] + 1) + $game;
            return;
        }
        if ($game['recipeInOven'] !== -1) {
            $game['elapsed'] = min(self::BURNT, $game['elapsed'] + $delta);
        }
        if ($game['brew'] > 0) {
            $game['brew'] = max(0, $game['brew'] - $delta);
            if (!$game['brew']) $game['cups'] = 1;
        }
    }

    private static function action(array &$g, string $actor, string $role, string $op, int $i): ?string
    {
        $hot = in_array($op, ['bake', 'oven'], true);
        if ($hot !== ($role === 'baker')) return 'role';
        switch ($op) {
            case 'bake':
                if ($g['recipeInOven'] !== -1 || $g['plate'] !== -1) return 'occupied';
                if ($i !== $g['recipe']) return 'recipe';
                $g['recipeInOven'] = $i;
                break;
            case 'oven':
                if ($g['recipeInOven'] < 0 || $g['elapsed'] < self::READY) return 'early';
                if ($g['elapsed'] < self::BURNT) {
                    $g['plate'] = $g['recipeInOven'];
                    $g['preparedBy'] = $actor;
                }
                $g['recipeInOven'] = -1;
                $g['elapsed'] = 0;
                break;
            case 'brew':
                if ($g['brew'] || $g['cups'] || $g['drink']) return 'occupied';
                $g['brew'] = self::COCOA;
                break;
            case 'pour':
                if (!$g['cups'] || $g['drink']) return 'early';
                $g['cups'] = 0;
                $g['drink'] = true;
                break;
            case 'undo':
                if (!$g['drink']) return 'stale';
                $g['drink'] = false;
                $g['cups'] = 1;
                break;
            case 'spread':
                if ($g['plate'] < 0 || $i < 0 || $i > 2) return 'plate';
                $g['topping'] = $i;
                break;
            case 'return':
                if ($g['plate'] < 0) return 'plate';
                $g['plate'] = $g['topping'] = -1;
                $g['preparedBy'] = null;
                break;
            case 'serve':
                if ($g['plate'] !== $g['recipe']) return 'plate';
                if ($g['topping'] !== $g['flavor']) return 'flavor';
                if ($g['drink'] !== $g['needsDrink']) return 'drink';
                $g['served']++;
                if ($g['served'] < self::GOAL) {
                    $g = self::ticket($g['served'], $g['number'] + 1) + $g;
                } else {
                    // A replacement may vote to start again but cannot claim the last pair's keepsake.
                    $g['earnedBy'] = [$g['preparedBy'], $actor];
                }
                break;
            default:
                return 'stale';
        }
        return null;
    }

    public static function pulse(array &$roster, array &$games, string $actor, ?array $old, array $data, int $now, bool $atBakery): ?array
    {
        $command = $data['crew'] ?? [];
        $role = $old['crew'] ?? null;
        $last = $old['crewId'] ?? 0;
        $op = null;
        $error = null;
        if (isset($roster[$actor])) {
            $me = &$roster[$actor];
            if ($last || $command) {
                $me['crewId'] = max($last, $command['id'] ?? 0);
                // Retry a lost response using the current board and the original verdict.
                if ($me['crewId'] > $last) $op = $command['op'];
                elseif (isset($old['crewError'])) {
                    $me['crewError'] = $old['crewError'];
                    if (($command['id'] ?? 0) === $last) $error = $old['crewError'];
                }
            }
        }
        // Other residents' heartbeats never advance, revive or expose a shift.
        if (!$role && !$op) return $error ? ['error'=>$error] : null;
        $game = $games['crew'] ?? null;
        if ($game) self::advance($game, $now);
        $site = $data['sites']['bakery'] ?? null;
        $blocked = match (true) {
            $data['mode'] !== 'village' => 'private',
            isset($me['activity']) => 'seat',
            !$atBakery => 'distance',
            default => null,
        };
        $seats = [];
        foreach ($roster as $id=>$row) {
            if ($id !== $actor && isset($row['crew'])) $seats[$row['crew']] = $row['expires'];
        }
        if ($blocked || $op === 'leave' || !$game || $game['site'] !== $site) $role = null;
        if ($blocked && $op && $op !== 'leave') $error = $blocked;
        if (!$blocked && ($op === 'baker' || $op === 'server')) {
            if ($seats && $game && $game['site'] !== $site) $error = 'distance';
            elseif (isset($seats[$op])) $error = 'taken';
            else {
                if (!$game || (!$role && !$seats)) {
                    $game = self::ticket(0, random_int(1000, 9000000)) + [
                        'at'=>$now, 'site'=>$site, 'runningUntil'=>0, 'missed'=>0,
                    ];
                }
                $role = $op;
            }
        } elseif (!$role && $op && $op !== 'leave') {
            $error ??= 'seat';
        }
        if ($error && isset($me)) $me['crewError'] = $error;
        if ($role) {
            $me['crew'] = $role;
            $seats[$role] = $me['expires'];
            if (isset($old['again']) && $old['again'] === $game['number']) $me['again'] = $old['again'];
        }
        if (!$seats || !$game) {
            unset($games['crew']);
            return $error ? ['error'=>$error] : null;
        }
        $together = count($seats) === 2;
        $game['runningUntil'] = $together ? min($seats) : 0;
        $game['until'] = max($seats);
        if ($role && $op && !in_array($op, ['baker','server'], true)) {
            if (($command['order'] ?? null) !== $game['number']) $error = 'stale';
            elseif (!$together) $error = 'waiting';
            elseif ($op === 'again' && $game['served'] === self::GOAL) {
                $me['again'] = $game['number'];
                $votes = array_filter($roster, fn ($row) => isset($row['crew']) && ($row['again'] ?? null) === $game['number']);
                if (count($votes) === 2) {
                    $game = self::ticket(0, $game['number'] + 1) + ['missed'=>0] + $game;
                }
            } elseif ($game['served'] === self::GOAL) $error = 'stale';
            else $error = self::action($game, $actor, $role, $op, $command['i'] ?? -1);
            if ($error) $me['crewError'] = $error;
        }
        $games['crew'] = $game;
        if (!$role) return $error ? ['error'=>$error] : null;
        return [
            'role'=>$role, 'paired'=>$together, 'error'=>$error,
            'earned'=>in_array($actor, $game['earnedBy'], true),
            'again'=>($me['again'] ?? null) === $game['number'],
            'number'=>$game['number'], 'served'=>$game['served'], 'goal'=>self::GOAL,
            'missed'=>$game['missed'], 'patience'=>$game['limit']/1000,
            'order'=>['id'=>$game['number'], 'recipe'=>$game['recipe'], 'topping'=>$game['flavor'],
                'drink'=>$game['needsDrink'], 'left'=>$game['left']/1000, 'seat'=>1],
            'ovens'=>[['recipe'=>$game['recipeInOven'], 'elapsed'=>$game['elapsed']/1000]],
            'readyAt'=>self::READY/1000, 'burnAt'=>self::BURNT/1000,
            'plate'=>$game['plate'], 'topping'=>$game['topping'], 'drink'=>$game['drink'],
            'cups'=>$game['cups'], 'brewing'=>$game['brew']/1000,
        ];
    }
}
