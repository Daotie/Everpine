<?php

namespace App\Http\Controllers;

use App\Services\ReminderPush;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;

class PushReminderController
{
    public function settings(ReminderPush $push): array
    {
        return ['key' => $push->publicKey()];
    }

    public function schedule(Request $request, ReminderPush $push): array
    {
        abort_unless($push->publicKey(), 503);
        abort_unless($request->isJson(), 415);
        $data = $request->validate([
            'time' => ['required','integer','min:'.(time()+1),'max:'.(time()+10*366*86400)],
            'endpoint' => ['required','string','max:2048'],
            'cancel' => ['required','string','regex:/\A[a-f0-9]{64}\z/'],
        ]);
        abort_unless(ReminderPush::allowed($data['endpoint']), 422, '当前浏览器的推送服务暂不支持，请使用日历提醒。');
        $id = hash('sha256', $data['endpoint']);
        $hash = hash('sha256', $data['cancel']);
        $existing = DB::table('push_reminders')->where('subscription', $id);
        abort_if($existing->count() >= 128, 429);
        $created = DB::table('push_reminders')->insertOrIgnore([
            'subscription' => $id,
            'destination' => Crypt::encryptString($data['endpoint']),
            'due' => $data['time'], 'attempt_at' => $data['time'], 'cancel_hash' => $hash,
        ]);
        abort_unless($created || $existing->where('due', $data['time'])->where('cancel_hash', $hash)->exists(), 409);
        return ['scheduled' => true];
    }

    public function cancel(Request $request): array
    {
        abort_unless($request->isJson(), 415);
        $data = $request->validate(['cancel' => ['required','string','regex:/\A[a-f0-9]{64}\z/']]);
        DB::table('push_reminders')->where('cancel_hash', hash('sha256', $data['cancel']))->delete();
        return ['ok' => true];
    }
}
