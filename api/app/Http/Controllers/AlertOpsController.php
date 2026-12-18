<?php

namespace App\Http\Controllers;

use App\Services\{AlertEngine,AlertMail};
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

final class AlertOpsController
{
    public function index(): array
    {
        $ready=AlertEngine::availability();
        $rows=DB::table('alert_limits')->get();
        foreach ($rows as $r) {
            $r->enabled=$ready[$r->channel];
            if ($r->day_key!==intdiv(time()+28800,86400)) $r->day_used=$r->spent=0;
            $r->remaining=max(0,$r->daily-$r->day_used);
            $r->subscribers=DB::table('alert_subscriptions')->where('channel',$r->channel)->where('status','active')->count();
            if ($r->channel==='push') {
                $r->calendarPending=DB::table('push_reminders')->count();
                $r->calendarDue=DB::table('push_reminders')->where('attempt_at','<=',time())->count();
            }
            $r->counts=DB::table('alert_jobs')->where('channel',$r->channel)->selectRaw('status,count(*) as n')->groupBy('status')->pluck('n','status');
        }
        return ['channels'=>$rows,'external'=>(bool)config('alerts.external'),'mail'=>AlertMail::provider(),
            'history'=>DB::table('alert_jobs')->latest('updated_at')->limit(40)->get(['channel','status','attempts','error','updated_at'])];
    }

    public function update(Request $r,string $channel): array
    {
        abort_unless(in_array($channel,AlertEngine::CHANNELS,true),404);
        $d=$r->validate(['paused'=>'required|boolean','daily'=>'required|integer|min:0|max:1000000',
            'minute'=>'required|integer|min:0|max:10000','budget'=>'required|integer|min:0|max:100000000',
            'unit_cost'=>'required|integer|min:0|max:1000000']);
        DB::table('alert_limits')->where('channel',$channel)->update($d);
        return $this->index();
    }

    public function test(Request $r,string $channel): array
    {
        abort_unless(AlertEngine::availability()[$channel]??false,409,'该渠道未启用');
        $tree=$r->validate(['tree'=>'required|uuid'])['tree'];
        $s=DB::table('alert_subscriptions')->where(['tree_id'=>$tree,'channel'=>$channel,'status'=>'active'])->first();
        abort_unless($s,409,'这棵测试树没有启用该渠道');
        AlertEngine::record($tree,'test',(string)Str::uuid(),$s->id);
        return ['queued'=>true];
    }
}
