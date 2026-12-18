<?php

return [
    'external' => env('ALERTS_EXTERNAL', false),
    'mail' => [
        'enabled' => env('ALERT_MAIL_ENABLED', false),
        'brevo' => env('BREVO_API_KEY'),
        'resend' => env('RESEND_API_KEY'),
        'smtp' => env('ALERT_SMTP_ENABLED', false),
        'daily' => (int) env('ALERT_MAIL_DAILY', 100),
        'minute' => (int) env('ALERT_MAIL_MINUTE', 5),
        'webhook' => env('ALERT_MAIL_WEBHOOK_SECRET'),
        'resend_webhook' => env('RESEND_WEBHOOK_SECRET'),
    ],
    'push' => ['daily'=>(int)env('ALERT_PUSH_DAILY',5000),'minute'=>(int)env('ALERT_PUSH_MINUTE',100)],
    'wechat' => ['daily'=>(int)env('ALERT_WECHAT_DAILY',200),'minute'=>(int)env('ALERT_WECHAT_MINUTE',5)],
    'retention' => max(7, min(90, (int) env('ALERT_KEEP_DAYS', 30))),
    'batch' => max(1, min(200, (int) env('ALERT_WORKER_BATCH', 40))),
];
