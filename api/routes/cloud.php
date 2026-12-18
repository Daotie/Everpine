<?php

use App\Http\Controllers\CloudBackupController;
use Illuminate\Support\Facades\Route;

Route::controller(CloudBackupController::class)->group(function () {
    Route::prefix('mine/{tree}/cloud')->where(['tree' => '[a-f0-9-]{36}'])
        ->middleware('throttle:30,1,cloud-manage')->group(function () {
            Route::get('/', 'index');
            Route::put('/', 'save')->middleware('throttle:6,1,cloud-save');
            Route::delete('/', 'forget');
        });
    // The lookup proof, challenge and code must never appear in a URL or query string.
    Route::post('cloud/recover', 'recover')->middleware('throttle:12,1,cloud-recover');
});
