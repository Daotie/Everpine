<?php

use App\Http\Controllers\DevicePairController;
use Illuminate\Support\Facades\Route;

// All pairing data travels in POST bodies. Never put a capability in a URL.
Route::prefix('pair')->controller(DevicePairController::class)->group(function () {
    Route::post('create', 'create')->middleware('throttle:8,1,pair-create');
    Route::post('join', 'join')->middleware('throttle:12,1,pair-join');
    Route::post('check', 'check')->middleware('throttle:180,1,pair-check');
    Route::post('confirm', 'confirm')->middleware('throttle:15,1,pair-confirm');
    Route::post('publish', 'publish')->middleware('throttle:15,1,pair-publish');
    Route::post('cancel', 'cancel')->middleware('throttle:24,1,pair-cancel');
});
