<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Artisan::command('everpine:reminders', function (\App\Services\ReminderPush $push) {
    $this->info('Push requests accepted: '.$push->deliver());
})->purpose('Send due calendar reminders without letter content');

\Illuminate\Support\Facades\Schedule::command('everpine:reminders')->everyMinute()->withoutOverlapping(15);

Artisan::command('everpine:alerts', function (\App\Services\AlertWorker $worker) {
    $worker->schedule();
    app(\App\Services\PushPlus::class)->reconcile();
    $this->info('Provider requests accepted: '.$worker->drain());
});
\Illuminate\Support\Facades\Schedule::command('everpine:alerts')->everyMinute()->withoutOverlapping(5);

\Illuminate\Support\Facades\Schedule::call(static function () {
    \Illuminate\Support\Facades\DB::table('tree_devices')->where('expires','<=',time())->delete();
})->hourly();
\Illuminate\Support\Facades\Schedule::call(static function () {
    \Illuminate\Support\Facades\DB::table('device_pairings')->where('expires','<=',time())->delete();
})->everyMinute();

\Illuminate\Support\Facades\Schedule::call(static function () {
    \Illuminate\Support\Facades\DB::table('tree_memories')->where('expires', '<=', time())->delete();
})->hourly();
