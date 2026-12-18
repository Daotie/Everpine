<?php

namespace App\Services;

use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

final class AlertEngine
{
    // Only fixed, reviewed text can leave this service. No letter or identity fields.
    public const MESSAGES = [
        'owner_transfer'=>['security','已批准迁移树主身份','原设备刚刚批准复制树主密钥。请核对两台设备。完整密钥副本无法通过撤销阅读授权收回。'],
        'device_added'=>['security','已授权一台新设备','如非本人操作，请打开「我的树」中的设备管理，撤销陌生设备。'],
        'device_removed'=>['security','已撤销设备授权','该设备无法再通过这次授权访问你的树。'],
        'new_wish'=>['wish','收到一封新祝福','一枚新挂件落在你的树上，去看看它的样子吧。'],
        'reply_received'=>['reply','收到一封感谢回信','树主回信了。请在寄出祝福的设备上查看。'],
        'modified'=>['change','一封祝福有了改动','寄信人修改了给你的祝福。'],
        'withdrawn'=>['change','一封祝福已撤回','寄信人取回了挂在树上的祝福。'],
        'opened'=>['opened','你的祝福已拆封','树主打开了你寄出的祝福。'],
        'tomorrow'=>['reminder','拆信前一天提醒','这是提前一天安排的提醒。请在树上查看具体拆信时间。'],
        'soon'=>['reminder','拆信前一小时提醒','这是提前一小时安排的提醒。请在树上查看具体拆信时间。'],
        'unlocked'=>['reminder','可以拆信了','现在可以打开树上的祝福了。'],
        'capsule'=>['capsule','时间胶囊到期了','你约定的日子到了，去打开时间胶囊吧。'],
        'village'=>['village','冬日小镇有新动态','小镇的入驻申请有了新进展。'],
        'collective'=>['collective','共生之树亮起了','冬枝点灯的时刻到了，来看看大家的树吧。'],
        'system'=>['system','冬枝有新公告','打开冬枝，查看最新公告。'],
        'security'=>['security','分享链接已更新','旧链接已失效。如果这次更改与你无关，请及时检查树主密钥的保管情况。'],
        'backup_changed'=>['security','云备份设置有变动','请在「我的树」检查备份设置。如果这次变动与你无关，请及时检查设备授权。'],
        'backup_opened'=>['security','已取回加密备份','有设备取回了加密备份。如果你没有操作，请及时检查备份和设备授权。'],
        'release_code'=>['verification','确认解除冬枝通知','此验证码仅用于解除原树的通知绑定。10 分钟内有效，请勿转发。若非本人操作，请忽略。'],
        'backup_code'=>['verification','确认取回冬枝加密备份','此验证码仅用于核验取回加密备份的请求。10 分钟内有效，请勿转发。若非本人操作，请忽略。'],
        'test'=>['test','这是一条测试提醒','你已收到来自冬枝的测试提醒。'],
        'confirm'=>['confirm','确认订阅冬枝邮件','请在冬枝输入下方验证码。验证码十分钟内有效。'],
    ];
    public const TYPES = ['wish','reply','change','opened','reminder','capsule','village','collective','system','security'];
    public const CHANNELS = ['mail','push','wechat'];
    public const DIRECT = ['test','confirm','release_code','backup_code'];

    // Both authenticated settings and contact-only unsubscribe hold the tree row lock.
    public static function removeSubscription(string $tree, string $channel): void
    {
        if ($channel==='wechat') app(PushPlus::class)->cancel($tree);
        else DB::table('alert_subscriptions')->where('tree_id',$tree)->where('channel',$channel)->delete();
        $row = DB::table('alert_preferences')->where('tree_id',$tree)->lockForUpdate()->first();
        if ($row) {
            $p = self::prefs($tree,true);
            foreach ($p['types'] as $type=>$channels) {
                $p['types'][$type] = array_values(array_diff($channels, [$channel]));
            }
            DB::table('alert_preferences')->where('tree_id',$tree)->update(['options'=>json_encode($p)]);
        }
    }

    public static function prefs(string $tree, bool $current=false): array
    {
        $raw = DB::table('alert_preferences')->where('tree_id',$tree)
            ->when($current,fn($q)=>$q->sharedLock())->value('options');
        $p = json_decode($raw ?? '[]', true) ?: [];
        $p['types'] = ($p['types'] ?? []) + array_fill_keys(self::TYPES, ['inbox']);
        return $p + ['enabled'=>true,'quietStart'=>'','quietEnd'=>'','frequency'=>'instant','opened'=>false];
    }

    public static function availability(?string $tree = null): array
    {
        $enabled = config('alerts.external');
        $paused = DB::table('alert_limits')->where('paused',true)->pluck('channel')->all();
        return [
            'mail'=>$enabled && !in_array('mail',$paused,true) && AlertMail::provider() !== null,
            'push'=>$enabled && !in_array('push',$paused,true) && app(ReminderPush::class)->publicKey() !== null,
            'wechat'=>$enabled && !in_array('wechat',$paused,true) && app(PushPlus::class)->ready($tree),
        ];
    }

    public static function due(array $p, int $at): int
    {
        $period = ['hourly'=>3600,'daily'=>86400][$p['frequency']] ?? 0;
        if ($period) $at = (intdiv($at+28800,$period)+1)*$period-28800;
        return self::afterQuiet($p, $at);
    }

    public static function afterQuiet(array $p, int $at): int
    {
        $a=$p['quietStart']; $b=$p['quietEnd'];
        if (!$a || !$b || $a===$b) return $at;
        $hm=gmdate('H:i',$at+28800);
        if ($a<$b ? $hm>=$a && $hm<$b : $hm>=$a || $hm<$b) {
            $end = strtotime(gmdate('Y-m-d',$at+28800)." $b +0800");
            return $end>$at ? $end : $end+86400;
        }
        return $at;
    }

    public static function record(string $tree, string $kind, string $source, ?int $target=null, ?string $code=null, ?int $occurred=null): bool
    {
        return DB::transaction(function () use ($tree,$kind,$source,$target,$code,$occurred) {
            $now=now()->utc();
            $dedup=hash('sha256',"$tree|$kind|$source");
            if (!DB::table('alert_events')->insertOrIgnore(['tree_id'=>$tree,'dedup'=>$dedup,'kind'=>$kind,'occurred'=>$now->timestamp,'opening'=>in_array($kind,['tomorrow','soon','unlocked'],true)?strtotime($source.' UTC'):null])) return false;
            $event=DB::table('alert_events')->where('dedup',$dedup)->value('id');
            [$type,$title,$summary]=self::MESSAGES[$kind];
            // Keep the dedup row even when muted. A later scheduler pass must not replay it.
            $p=self::prefs($tree,true);
            if (!in_array($kind,self::DIRECT,true) && (!$p['enabled']
                || ($occurred!==null && $occurred<=($p['resumedAt']??0)))) return true;
            $channels=$p['types'][$type] ?? [];
            if (!$target && in_array('inbox',$channels,true)) {
                DB::table('tree_notifications')->insert(['id'=>(string)Str::uuid(),'tree_id'=>$tree,'type'=>$kind,
                    'title'=>$title,'summary'=>$summary,'read'=>false,'created_at'=>$now]);
            }
            if (!$target && !array_intersect(self::CHANNELS,$channels)) return true;
            $subs=DB::table('alert_subscriptions')->where('tree_id',$tree)
                ->where('status',$kind==='confirm'?'pending':'active')
                ->when($target,fn($q)=>$q->where('id',$target),fn($q)=>$q->whereIn('channel',$channels))->get();
            foreach ($subs as $s) {
                if ($s->channel === 'wechat' && !app(PushPlus::class)->ready($tree)) continue;
                DB::table('alert_jobs')->insert(['event_id'=>$event,'subscription_id'=>$s->id,'channel'=>$s->channel,
                    'due'=>$target ? $now->timestamp : self::due($p,$now->timestamp),
                    'priority'=>$target ? 1 : (in_array($kind,['security','unlocked','capsule']) ? 2 : 5),
                    'payload'=>$code ? Crypt::encryptString($code) : null,'created_at'=>$now,'updated_at'=>$now]);
            }
            return true;
        });
    }

    public static function emit(string $tree, string $kind, string $source, ?int $occurred=null): void
    {
        try {
            self::record($tree,$kind,$source,occurred:$occurred);
        } catch (\Throwable) {
            // Notification outages cannot turn a successfully saved letter into an apparent failure.
            self::recover($tree,null,$kind,$source,$occurred);
        }
    }

    private static function recover(?string $tree,?string $wish,string $kind,string $source,?int $occurred=null): void
    {
        try {
            DB::table('alert_recovery')->insert(['tree_id'=>$tree,'wish_id'=>$wish,'kind'=>$kind,'source'=>$source,'created'=>$occurred??time()]);
        } catch (\Throwable) { logger()->error('Notification could not be queued',['type'=>$kind]); }
    }

    public static function sender(string $wish, string $kind, string $source): void
    {
        try {
            $tree = DB::table('alert_links')->where('wish_id',$wish)->value('tree_id');
            if ($tree) self::record($tree,$kind,$source);
        } catch (\Throwable) {
            self::recover(null,$wish,$kind,$source);
        }
    }
}
