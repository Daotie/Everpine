<?php

namespace App\Http\Controllers;

use App\Services\PushPlus;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class PushPlusWebhookController
{
    public function __invoke(Request $request, string $event): JsonResponse
    {
        if (strlen($request->getContent()) > 65536) {
            return response()->json(['code' => 413, 'msg' => 'payload too large'], 413);
        }

        // Address validation, including the unused group callback, is public.
        // Process only typed hints. The provider has no documented signature.
        if ($request->isMethod('POST') && $request->isJson() && config('alerts.external')) {
            $data = $request->json()->all();
            $client = app(PushPlus::class);
            if ($event === 'friend' && ($data['event'] ?? null) === 'add_friend') {
                $client->candidate($data['qrCode'] ?? null, $data['friendInfo'] ?? null);
            } elseif ($event === 'message' && ($data['event'] ?? null) === 'message_complate') {
                $client->hint($data['messageInfo']['shortCode'] ?? null);
            }
        }
        return response()->json(['code' => 200, 'msg' => 'success'])
            ->header('Cache-Control', 'no-store');
    }
}
