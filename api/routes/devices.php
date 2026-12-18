<?php

use App\Http\Controllers\DeviceController;
use Illuminate\Support\Facades\Route;

Route::prefix('mine/{tree}/devices')->where(['tree'=>'[a-fA-F0-9-]{36}'])->controller(DeviceController::class)->group(function () {
    Route::get('/', 'index')->middleware('throttle:50,1,devices-read');
    Route::post('/', 'store')->middleware('throttle:10,1,devices-write');
    Route::delete('{device}', 'revoke')->whereUuid('device')->middleware('throttle:20,1,devices-remove');
    Route::post('/transfer', 'transfer')->middleware('throttle:5,1,devices-transfer');
});
