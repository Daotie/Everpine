<?php

return [
    'visibilities' => ['public', 'unlisted', 'private'],

    'stationery_themes' => [
        'classic-christmas',
        'warm-handwritten',
        'deep-winter-night',
        'vintage-kraft',
        'snowflake-crystal',
        'burgundy-champagne',
        'minimal-white',
        'pine-botanical',
        'starry-moon',
        'warm-fairytale',
        'aurora-fjord',
        'camellia-silk',
        'cocoa-check',
        'cobalt-porcelain',
    ],

    'wrap_presets' => [
        'classic-christmas',
        'winter-fairytale',
        'warm-minimal',
        'burgundy-champagne',
        'deep-starry',
        'pine-natural',
        'vintage-letter',
        'handmade-kraft',
        'ice-snowflake',
        'warm-wood',
        'moonlight-silver',
        'soft-pastel',
        'aurora-parcel',
        'camellia-letter',
        'cocoa-tin',
        'blue-porcelain',
    ],

    'village_themes' => ['alpine', 'harbor', 'aurora', 'forest', 'starlight'],

    'media' => [
        'max_image_mb' => (int) env('EVERPINE_MAX_IMAGE_MB', 10),
        'max_audio_sec' => (int) env('EVERPINE_MAX_AUDIO_SEC', 180),
        'max_audio_mb' => (int) env('EVERPINE_MAX_AUDIO_MB', 12),
        'max_attachments_per_wish' => (int) env('EVERPINE_MAX_ATTACHMENTS_PER_WISH', 10),
        'tree_storage_quota_mb' => (int) env('EVERPINE_TREE_STORAGE_QUOTA_MB', 200),
    ],

    'app_version' => '3.7.0',
    'crypto_protocol_version' => 'EP1/EP2/EP3 (P-256 ECDH + HKDF-SHA-256 + AES-256-KW + AES-256-GCM)',

    'report_categories' => [
        'spam',
        'harassment',
        'abusive',
        'privacy',
        'explicit_porn',
        'gambling',
        'drugs',
        'scam_fraud',
        'external_link',
        'other',
    ],

    // Maximum total wishes stored per tree (anti-abuse storage quota).
    'max_wishes_per_tree' => (int) env('EVERPINE_MAX_WISHES_PER_TREE', 1000),

    // Trusted reverse proxies (e.g. "127.0.0.1" behind Baota Nginx).
    'trusted_proxies' => env('TRUSTED_PROXIES', '127.0.0.1'),
];
