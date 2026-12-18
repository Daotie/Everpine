<?php

use App\Http\Controllers\VillagePresenceController;
use Illuminate\Support\Facades\Route;

Route::post('villages/{slug}/presence', VillagePresenceController::class)
    ->middleware('throttle:360,1,village-presence');
