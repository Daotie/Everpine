<?php

namespace App\Http\Controllers;

use App\Services\SiteSettingsService;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;

class CeremonyController extends Controller
{
    public function __construct(private readonly SiteSettingsService $settings) {}

    public function show(): array
    {
        // High-concurrency protection: cache ceremony schedule for 5 seconds with zero DB writes.
        $cfg = Cache::remember('everpine.ceremony.schedule.v1', 5, function () {
            $custom = $this->settings->get('ceremony_at');
            $ceremonyTs = null;
            if (is_numeric($custom) && (int) $custom > 0) {
                $ceremonyTs = (int) $custom;
            } elseif (is_string($custom) && trim($custom) !== '') {
                try {
                    $ceremonyTs = Carbon::parse($custom, 'UTC')->timestamp;
                } catch (\Throwable) {
                    $ceremonyTs = null;
                }
            }
            if ($ceremonyTs === null) {
                // Dynamic default: upcoming Dec 24 20:00 Beijing Time (UTC+8 = 12:00 UTC).
                $bjNow = now()->utc()->addHours(8);
                $year = (int) $bjNow->year;
                $candidate = Carbon::create($year, 12, 24, 12, 0, 0, 'UTC');
                // Stay in active celebration window for 24h after ceremony start before rolling to next year.
                if (now()->utc()->gt($candidate->copy()->addHours(24))) {
                    $candidate = Carbon::create($year + 1, 12, 24, 12, 0, 0, 'UTC');
                }
                $ceremonyTs = $candidate->timestamp;
            }

            $peak = (bool) $this->settings->get('peak_protection', false);
            return [
                'enabled' => $this->settings->featureEnabled('ceremony'),
                'ceremonyAt' => $ceremonyTs,
                'peakProtection' => $peak,
                'recommendedPollSec' => $peak ? 45 : 20,
            ];
        });

        $now = time();
        $active = $cfg['enabled'] && $now >= $cfg['ceremonyAt'] && $now <= ($cfg['ceremonyAt'] + 86400);

        return [
            'enabled' => $cfg['enabled'],
            'serverTime' => $now,
            'ceremonyAt' => $cfg['ceremonyAt'],
            'active' => $active,
            'secondsRemaining' => max(0, $cfg['ceremonyAt'] - $now),
            'peakProtection' => $cfg['peakProtection'],
            'recommendedPollSec' => $cfg['recommendedPollSec'],
        ];
    }
}
