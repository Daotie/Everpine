<?php

namespace App\Services;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class SiteSettingsService
{
    private const CACHE_KEY = 'everpine.site_settings.v1';

    public function defaults(): array
    {
        return [
            'maintenance_mode' => false,
            'announcement' => '',
            'pause_tree_creation' => false,
            'pause_wish_submission' => false,
            'content_filter_enabled' => (bool) config('content_filter.enabled', true),
            'default_wish_quota' => (int) config('everpine.max_wishes_per_tree', 1000),
            'ceremony_at' => null, // null = dynamic upcoming Dec 24 20:00 Beijing Time (UTC+8)
            'peak_protection' => false,
            'feature_flags' => [
                'tree_creation' => true,
                'wish_submission' => true,
                'media_images' => true,
                'media_audio' => true,
                'custom_ornaments' => true,
                'villages' => true,
                'collective' => true,
                'ceremony' => true,
                'capsules' => true,
                // Seasonal activity stays closed unless an operator explicitly enables it.
                'new_year_activity' => false,
                'memory_export' => true,
                'web_push' => true,
                'email_notify' => false,
            ],
            'media_quotas' => config('everpine.media', [
                'max_image_mb' => 10,
                'max_audio_sec' => 180,
                'max_audio_mb' => 12,
                'max_attachments_per_wish' => 10,
                'tree_storage_quota_mb' => 200,
            ]),
            'alert_thresholds' => config('ops.alert_thresholds', []),
        ];
    }

    public function featureEnabled(string $flag): bool
    {
        $flags = $this->get('feature_flags', []);
        if (! is_array($flags)) {
            return false;
        }

        $defaults = $this->defaults()['feature_flags'];
        $default = $defaults[$flag] ?? false;
        if (! array_key_exists($flag, $flags)) {
            return $default;
        }

        $value = $flags[$flag];
        if (is_bool($value)) {
            return $value;
        }
        if (in_array($value, [0, 1, '0', '1'], true)) {
            return (bool) $value;
        }

        // Invalid persisted values must never enable an operational feature.
        return false;
    }

    public function all(): array
    {
        return Cache::remember(self::CACHE_KEY, 15, function () {
            $settings = $this->defaults();
            if (! Schema::hasTable('site_settings')) {
                return $settings;
            }
            $rows = DB::table('site_settings')->pluck('value', 'key')->all();
            foreach ($rows as $key => $raw) {
                if (! array_key_exists($key, $settings)) {
                    continue;
                }
                $decoded = json_decode((string) $raw, true);
                if (json_last_error() === JSON_ERROR_NONE) {
                    $settings[$key] = is_array($settings[$key]) && is_array($decoded)
                        ? array_merge($settings[$key], $decoded)
                        : $decoded;
                }
            }

            return $settings;
        });
    }

    public function get(string $key, mixed $fallback = null): mixed
    {
        $all = $this->all();

        return $all[$key] ?? $fallback;
    }

    public function update(array $pairs): array
    {
        $allowed = array_keys($this->defaults());
        $now = now()->utc();
        foreach ($pairs as $key => $value) {
            if (! in_array($key, $allowed, true)) {
                continue;
            }
            DB::table('site_settings')->updateOrInsert(
                ['key' => $key],
                ['value' => json_encode($value, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR), 'updated_at' => $now]
            );
        }
        Cache::forget(self::CACHE_KEY);

        return $this->all();
    }
}
