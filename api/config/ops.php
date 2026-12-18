<?php

return [
    // Optional comma-separated IP allowlist for Control Center API (empty = allow any authenticated admin IP).
    'ip_allowlist' => array_values(array_filter(array_map('trim', explode(',', (string) env('OPS_IP_ALLOWLIST', ''))))),

    // Session validity in hours.
    'session_ttl_hours' => (int) env('OPS_SESSION_TTL_HOURS', 12),

    // Brute-force login lockout policy.
    'max_failed_logins' => 5,
    'lockout_minutes' => 15,

    // Backup directory inspected read-only by Control Center.
    'backup_dir' => env('EVERPINE_BACKUP_DIR', '/www/backup/everpine'),
    'backup_retention_days' => (int) env('EVERPINE_BACKUP_RETENTION_DAYS', 14),

    // Optional SSL certificate file path for expiry monitoring.
    'ssl_cert_path' => env('EVERPINE_SSL_CERT_PATH', ''),
    'billing_provider' => env('CLOUD_BILLING_PROVIDER', 'gcp'),
    'billing_json_path' => env('CLOUD_BILLING_JSON_PATH', ''),

    // Default alert thresholds (overridable via site_settings).
    'alert_thresholds' => [
        'cpu_percent' => 85.0,
        'mem_percent' => 85.0,
        'disk_percent' => 80.0,
        'http_5xx_rate' => 5.0,
        'db_connections' => 120,
        'backup_max_age_hours' => 36,
        'ssl_min_days' => 14,
    ],

    // Sustained breaches needed before raising an alert (avoids transient spikes).
    'sustained_breaches' => 2,

    // Metric retention policy (prevents unbounded DB growth).
    'raw_retention_hours' => 24,
    'hourly_retention_days' => 30,
];
