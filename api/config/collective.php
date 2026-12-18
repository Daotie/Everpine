<?php

/**
 * Configuration for The Everpine Collective (共生之树).
 *
 * Stages expand dynamically without any hard upper ceiling.
 * Each stage defines a triangular canopy row count and capacity milestone.
 */
return [
    'stages' => [
        ['key' => 'sprout',   'name' => '初生', 'capacity' => 15,   'rows' => 5,  'tagline' => '第一批冬枝点亮寒夜轮廓'],
        ['key' => 'budding',  'name' => '萌芽', 'capacity' => 45,   'rows' => 9,  'tagline' => '点点微光汇成林间初景'],
        ['key' => 'growing',  'name' => '成长', 'capacity' => 120,  'rows' => 15, 'tagline' => '层层常青次第舒展'],
        ['key' => 'lush',     'name' => '繁盛', 'capacity' => 300,  'rows' => 24, 'tagline' => '百树同辉，暖意漫过冬夜'],
        ['key' => 'symbiosis','name' => '共生', 'capacity' => 1000, 'rows' => 44, 'tagline' => '千棵真实冬枝共筑巨木'],
        ['key' => 'starlight','name' => '星海', 'capacity' => null, 'rows' => null,'tagline' => '无尽星海，持续生长'],
    ],

    // Cache TTL in seconds for public collective snapshot (invalidated immediately on tree join/edit/leave).
    'cache_ttl' => 10,
];
