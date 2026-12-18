<?php

namespace App\Services;

use Illuminate\Support\Carbon;

/**
 * Persisted deadlines are UTC, at second precision. The client can choose a
 * deadline at creation, never a clock or a replacement deadline at read time.
 * A null deadline is reserved for trees created with immediate opening.
 */
final class ReleaseClock
{
    public static function now(): int
    {
        return now('UTC')->timestamp;
    }

    public static function deadline(?string $utc): ?int
    {
        if ($utc === null) return null;
        abort_if(trim($utc) === '', 503, '暂时无法确认开启时间');
        return Carbon::parse($utc, 'UTC')->timestamp;
    }

    public static function requireOpen(?string $utc, string $message = '还没到拆信时间'): void
    {
        $at = self::deadline($utc);
        abort_if($at !== null && self::now() < $at, 423, $message);
    }

    public static function requireSealed(?string $utc, string $message): void
    {
        $at = self::deadline($utc);
        abort_if($at === null || self::now() >= $at, 409, $message);
    }
}
