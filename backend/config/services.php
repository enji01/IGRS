<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Resend, Postmark, AWS, and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

    'ai' => [
        'base_url' => rtrim((string) env('AI_SERVICE_URL', 'http://127.0.0.1:8001'), '/'),
        'token' => (string) env('AI_INTERNAL_SERVICE_TOKEN', ''),
        'timeout' => max(1, (int) env('AI_REQUEST_TIMEOUT_SECONDS', 30)),
        'max_screenshots' => max(1, (int) env('AI_MAX_SCREENSHOTS', 6)),
        'max_image_bytes' => max(1024, (int) env('AI_MAX_IMAGE_BYTES', 2621440)),
        'max_total_image_bytes' => max(1024, (int) env('AI_MAX_TOTAL_IMAGE_BYTES', 10485760)),
        'max_attempts' => max(1, (int) env('AI_MAX_ATTEMPTS', 3)),
        'backoff_seconds' => [10, 30, 60],
        'retry_cooldown_seconds' => max(5, (int) env('AI_RETRY_COOLDOWN_SECONDS', 60)),
        'max_manual_retries' => max(1, (int) env('AI_MAX_MANUAL_RETRIES', 3)),
    ],

];
