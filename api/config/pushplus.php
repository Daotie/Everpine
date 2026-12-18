<?php

return [
    'enabled' => env('PUSHPLUS_ENABLED', false),
    'approved' => env('PUSHPLUS_APPROVED', false),
    'verified' => env('PUSHPLUS_VERIFIED', false),
    'open_trial' => env('PUSHPLUS_OPEN_TRIAL', false),
    'pilot_trees' => env('PUSHPLUS_PILOT_TREES', ''),
    'user_token' => env('PUSHPLUS_USER_TOKEN'),
    'secret_key' => env('PUSHPLUS_SECRET_KEY'),
    'message_token' => env('PUSHPLUS_MESSAGE_TOKEN'),
    'app_id' => env('PUSHPLUS_APP_ID', ''),
    'callback' => env('PUSHPLUS_MESSAGE_CALLBACK', ''),
    'minute' => (int) env('PUSHPLUS_PER_MINUTE', 5),
    'daily' => (int) env('PUSHPLUS_PER_DAY', 200),
    'batch' => (int) env('PUSHPLUS_BATCH', 10),
    'api_minute' => (int) env('PUSHPLUS_API_PER_MINUTE', 20),
    'friend_pages' => (int) env('PUSHPLUS_FRIEND_PAGES', 10),
];
