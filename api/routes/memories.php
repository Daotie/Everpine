<?php

use App\Http\Controllers\TreeMemoryController;
use Illuminate\Support\Facades\Route;

Route::prefix('mine/{tree}/memory')->where(['tree' => '[a-f0-9-]{36}'])
    ->controller(TreeMemoryController::class)->group(function () {
        Route::get('/', 'show')->middleware('throttle:30,1,memory-read');
        Route::put('/', 'save')->middleware('throttle:12,1,memory-write');
        Route::delete('/', 'forget')->middleware('throttle:10,1,memory-delete');
    });
