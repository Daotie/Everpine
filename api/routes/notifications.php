<?php

use App\Http\Controllers\AlertController;
use App\Http\Controllers\AlertOpsController;
use Illuminate\Support\Facades\Route;

Route::prefix('mine/{tree}/alerts')->controller(AlertController::class)->middleware('throttle:90,1,alert-settings')->group(function () {
    Route::get('/','show');
    Route::put('/','update');
    Route::post('wechat/confirm','wechatConfirm')->middleware('throttle:10,1,wechat-confirm');
    Route::post('mail/confirm','confirm')->middleware('throttle:10,1,mail-confirm');
    Route::match(['post','delete'],'link','link');
    Route::post('{channel}/test','test')->middleware('throttle:4,1,alert-test');
    Route::post('{channel}','subscribe')->middleware('throttle:8,1,subscribe');
    Route::delete('{channel}','cancel')->whereIn('channel',['mail','push','wechat']);
});
Route::post('webhooks/mail/{provider}',[\App\Http\Controllers\MailWebhookController::class,'receive'])
    ->whereIn('provider',['brevo','resend','smtp'])->middleware('throttle:180,1,mailhook');
Route::prefix('ops/notifications')->middleware(['ops.auth:admin','throttle:60,1,alert-ops'])->controller(AlertOpsController::class)->group(function () {
    Route::get('/','index');
    Route::patch('{channel}','update')->middleware('ops.auth:superadmin');
    Route::post('{channel}/test','test')->middleware(['ops.auth:superadmin','throttle:3,1,admin-alert-test']);
});
