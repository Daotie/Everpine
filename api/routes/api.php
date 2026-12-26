<?php

use App\Http\Controllers\CapsuleController;
use App\Http\Controllers\CeremonyController;
use App\Http\Controllers\CollectiveController;
use App\Http\Controllers\MediaController;
use App\Http\Controllers\NewYearFireworkController;
use App\Http\Controllers\OpsAuthController;
use App\Http\Controllers\OpsController;
use App\Http\Controllers\PushPlusWebhookController;
use App\Http\Controllers\PushReminderController;
use App\Http\Controllers\StatusFeedbackController;
use App\Http\Controllers\VillageController;
use App\Http\Controllers\VillageHomeController;
use App\Http\Controllers\WinterController;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;

Route::match(['get', 'post'], 'webhooks/pushplus/{event}', PushPlusWebhookController::class)
    ->whereIn('event', ['message', 'group', 'friend'])
    ->middleware('throttle:120,1,pushplus-callback');

require __DIR__.'/notifications.php';
require __DIR__.'/devices.php';
require __DIR__.'/cloud.php';
require __DIR__.'/memories.php';
require __DIR__.'/contact.php';
require __DIR__.'/presence.php';
require __DIR__.'/pair.php';

Route::get('health', fn () => ['service' => 'Everpine', 'ready' => DB::selectOne('select 1 as ready')->ready === 1]);
Route::get('site-status', [WinterController::class, 'siteStatus'])->middleware('throttle:120,1');
Route::get('ceremony', [CeremonyController::class, 'show'])->middleware('throttle:120,1');

Route::get('reminders', [PushReminderController::class, 'settings'])->middleware('throttle:60,1,push-config');
Route::post('reminders', [PushReminderController::class, 'schedule'])->middleware('throttle:12,1,push');
Route::delete('reminders', [PushReminderController::class, 'cancel'])->middleware('throttle:60,1,push-cancel');

// Public Service Status, Changelog & Voluntary Feedback
Route::get('status', [StatusFeedbackController::class, 'status'])->middleware('throttle:60,1');
Route::get('changelog', [StatusFeedbackController::class, 'changelog'])->middleware('throttle:60,1');
Route::post('feedback', [StatusFeedbackController::class, 'submitFeedback'])->middleware('throttle:10,1,feedback');

// The Everpine Collective (共生之树)
Route::get('collective', [CollectiveController::class, 'index'])->middleware('throttle:120,1');

// Multimedia Attachments (public validated binaries + opaque E2EE ciphertext blobs)
Route::post('media/upload', [MediaController::class, 'upload'])->middleware('throttle:30,1,media');
Route::get('media/{id}', [MediaController::class, 'download'])->middleware('throttle:180,1');

// 2027 New Year Activity
Route::prefix('new-year/2027')->middleware('throttle:120,1')->group(function () {
    Route::get('space/{share}', [NewYearFireworkController::class, 'index'])->where('share', '[a-f0-9]{32}')
        ->middleware('throttle:90,1,new-year-read');
    Route::post('space/{share}/fireworks', [NewYearFireworkController::class, 'create'])->where('share', '[a-f0-9]{32}')
        ->middleware('throttle:30,1,new-year-firework');
    Route::post('space/{share}/fireworks/{id}/report', [NewYearFireworkController::class, 'report'])
        ->where('share', '[a-f0-9]{32}')->whereUuid('id')->middleware('throttle:8,1,new-year-report');
    Route::get('mine/{tree}/fireworks', [NewYearFireworkController::class, 'mine'])->whereUuid('tree')
        ->middleware('throttle:60,1,new-year-owner');
    Route::get('mine/{tree}/fireworks/{id}/report', [NewYearFireworkController::class, 'reportStatus'])
        ->whereUuid('tree')->whereUuid('id')->middleware('throttle:60,1,new-year-report-status');
    Route::delete('mine/{tree}/fireworks/{id}', [NewYearFireworkController::class, 'withdraw'])
        ->whereUuid('tree')->whereUuid('id')->middleware('throttle:30,1,new-year-delete');
});

// New Year Wishes & Time Capsules
Route::prefix('capsules')->middleware('throttle:90,1')->group(function () {
    Route::post('/', [CapsuleController::class, 'create'])->middleware('throttle:20,1,capsule');
    Route::get('mine/{id}', [CapsuleController::class, 'mine']);
    Route::get('mine/{id}/open', [CapsuleController::class, 'openOwner']);
    Route::patch('mine/{id}', [CapsuleController::class, 'update']);
    Route::delete('mine/{id}', [CapsuleController::class, 'withdraw']);
    Route::get('{share}', [CapsuleController::class, 'show']);
    Route::get('{share}/open', [CapsuleController::class, 'openPublic']);
});

// Everpine Village (冬日小镇)
Route::prefix('villages')->middleware('throttle:120,1')->group(function () {
    Route::get('/', [VillageController::class, 'index']);
    Route::post('/', [VillageController::class, 'create'])->middleware('throttle:10,1,village');
    Route::get('{slug}', [VillageController::class, 'showVillage']);
    Route::get('{slug}/street', [VillageController::class, 'street']);
    Route::post('{slug}/join', [VillageController::class, 'join']);
    Route::post('{slug}/leave', [VillageController::class, 'leave']);
    Route::post('{slug}/members/{memberId}', [VillageController::class, 'moderateMember']);
    Route::prefix('{slug}/homes')->controller(VillageHomeController::class)
        ->where(['slot' => '[0-9]{1,10}'])->group(function () {
            Route::get('catalog', 'catalog');
            Route::get('{slot}', 'show');
            Route::put('{slot}', 'save')->middleware('throttle:60,1,home-save');
            Route::put('{slot}/favorite', 'favorite');
            Route::post('{slot}/visit', 'visit');
            Route::post('{slot}/notes', 'note')->middleware('throttle:8,1,home-note');
            Route::delete('{slot}/notes/{id}', 'removeNote')->whereUuid('id');
        });
});

// Core Everpine Trees, Wishes, Sender Management & Thank-You Replies
Route::controller(WinterController::class)->middleware('throttle:180,1')->group(function () {
    Route::post('trees', 'create')->middleware('throttle:15,1,create');
    Route::get('t/{share}', 'show');
    Route::post('t/{share}/wishes', 'hang')->middleware('throttle:36,1,hang');
    Route::get('t/{share}/wishes/{id}', 'read');

    // Guest sender management (authenticated via X-Sender-Token) & replies
    Route::put('wishes/{id}/sender', 'senderUpdateWish')->middleware('throttle:20,1,sender');
    Route::delete('wishes/{id}/sender', 'senderWithdrawWish')->middleware('throttle:20,1,sender');
    Route::get('wishes/{id}/replies', 'listReplies');

    Route::prefix('mine/{tree}')->group(function () {
        Route::get('/', 'mine');
        Route::patch('/', 'edit');
        Route::delete('/', 'destroyTree');
        Route::patch('receiving', 'receiving');
        Route::patch('layout', 'layout');
        Route::post('renew', 'renew');
        Route::post('wishes', 'hangAsOwner')->middleware('throttle:36,1,hang');
        Route::patch('wishes/{id}', 'moderate');
        Route::delete('wishes/{id}', 'destroyWish');
        Route::get('wishes/{id}/report', 'reportStatus')->middleware('throttle:60,1,report-status');
        Route::post('wishes/{id}/report', 'reportWish')->middleware('throttle:12,1,report');
        Route::post('wishes/{id}/reply', 'replyWish')->middleware('throttle:24,1,reply');
        Route::get('wishes/{id}', 'open');
        Route::post('wishes/{id}/seen', 'seenWish')->middleware('throttle:120,1,seen-wish');
        Route::get('notifications/pulse', 'pulse');
        Route::get('notifications', 'notifications');
        Route::post('notifications/read', 'markNotificationsRead');
    });
});

// Everpine Control Center (独立站主管理中心) — strict server-side auth & isolation
Route::prefix('ops')->group(function () {
    Route::post('auth/login', [OpsAuthController::class, 'login'])->middleware('throttle:10,1,ops-login');

    Route::middleware(['ops.auth', 'throttle:120,1'])->group(function () {
        Route::get('auth/me', [OpsAuthController::class, 'me']);
        Route::post('auth/logout', [OpsAuthController::class, 'logout']);
        Route::post('auth/revoke-all', [OpsAuthController::class, 'revokeAll']);
        Route::post('auth/totp/setup', [OpsAuthController::class, 'totpSetup']);
        Route::post('auth/totp/enable', [OpsAuthController::class, 'totpEnable']);
        Route::post('auth/totp/disable', [OpsAuthController::class, 'totpDisable']);

        Route::controller(OpsController::class)->group(function () {
            Route::get('overview', 'overview');
            Route::get('metrics/history', 'metricsHistory');
            Route::post('metrics/collect', 'collectNow')->middleware('ops.auth:admin');
            Route::get('trees', 'trees');
            Route::patch('trees/{id}', 'updateTree')->middleware('ops.auth:admin');
            Route::post('trees/{id}/renew-share', 'renewTreeShare')->middleware('ops.auth:admin');
            Route::delete('trees/{id}', 'deleteTree')->middleware('ops.auth:superadmin');
            Route::get('wishes', 'wishes');
            Route::delete('wishes/{id}', 'deleteWish')->middleware('ops.auth:admin');
            Route::get('reports', 'reports')->middleware('ops.auth:admin');
            Route::patch('reports/{id}', 'updateReport')->middleware('ops.auth:admin');
            Route::delete('reports/{id}', 'deleteReport')->middleware('ops.auth:admin');
            Route::get('collective', 'collectiveOverview');
            Route::post('collective/{id}/remove', 'removeFromCollective')->middleware('ops.auth:admin');
            Route::get('security', 'security');
            Route::get('backups', 'backups');
            Route::post('backups/drill', 'backupDrill')->middleware('ops.auth:admin');
            Route::get('alerts', 'alerts');
            Route::post('alerts/{id}/resolve', 'resolveAlert')->middleware('ops.auth:admin');
            Route::get('settings', 'getSettings');
            Route::patch('settings', 'updateSettings')->middleware('ops.auth:superadmin');
            Route::get('cost', 'cloudCost');
            Route::get('capacity', 'capacityForecast');
            Route::get('version', 'versionInfo');
            Route::get('migration-readiness', 'migrationReadiness');
            Route::patch('feedback/{id}', 'updateFeedback')->middleware('ops.auth:admin');
            Route::get('feedback/{id}/image', 'feedbackImage')->middleware('ops.auth:admin');
            Route::get('feedback', 'feedbackList')->middleware('ops.auth:admin');
            Route::post('incidents', 'createIncident')->middleware('ops.auth:admin');
            Route::post('incidents/{id}/resolve', 'resolveIncident')->middleware('ops.auth:admin');
        });
    });
});
