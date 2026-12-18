<?php

namespace App\Http\Controllers;

use App\Services\{AlertEngine, PushPlus, RecoveryGate};
use Illuminate\Http\Request;

final class ContactReleaseController extends Controller
{
    public function channels(): array
    {
        return array_intersect_key(AlertEngine::availability(), ['mail'=>true, 'wechat'=>true]);
    }

    public function mail(Request $request, RecoveryGate $gate): array
    {
        abort_unless($this->channels()['mail'], 409, '邮件服务暂不可用。');
        $data = $request->validate(['tree'=>'required|uuid', 'email'=>'required|string|max:254|email:rfc']);
        return $gate->mail(strtolower($data['tree']), strtolower($data['email']));
    }

    public function wechat(PushPlus $client, RecoveryGate $gate): array
    {
        abort_unless($this->channels()['wechat'], 409, '微信服务暂不可用。');
        try { return $gate->wechat($client); }
        catch (\Throwable) { abort(503, '暂时无法生成二维码，请稍后再试。'); }
    }

    public function confirm(Request $request, RecoveryGate $gate): array
    {
        $data = $request->validate(['challenge'=>'required|string|size:64|alpha_num:ascii','code'=>'required|string|digits:6']);
        abort_unless($gate->release($data['challenge'], $data['code']), 422, '验证码有误或已过期，请检查申请信息。');
        return ['released'=>true];
    }
}
