<?php

use App\Http\Controllers\ContactReleaseController;
use Illuminate\Support\Facades\Route;

Route::prefix('contact-release')->controller(ContactReleaseController::class)->group(function () {
    Route::get('/', 'channels')->middleware('throttle:30,1,release-channels');
    Route::post('mail', 'mail')->middleware('throttle:5,1,release-mail');
    Route::post('wechat', 'wechat')->middleware(['throttle:2,1,release-qr','throttle:10,60,release-qr-hour']);
    Route::post('confirm', 'confirm')->middleware('throttle:10,1,release-confirm');
});
