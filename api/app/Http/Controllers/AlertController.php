<?php

namespace App\Http\Controllers;

use App\Services\{AlertEngine,AlertWorker,PushPlus,ReminderPush};
use Illuminate\Http\Request;
use Illuminate\Support\Facades\{DB,Crypt,RateLimiter};
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

final class AlertController extends Controller
{
    private const MAIL_TTL=600;
    private const MAIL_COOLDOWN=60;

    private function mailState(?object $s): ?array
    {
        if (!$s || $s->status==='active') return null;
        if ($s->status==='bounced') return ['state'=>'bounced'];
        if ($s->status!=='pending' || $s->expires<=time()) return ['state'=>'expired'];
        $job=DB::table('alert_jobs')->where('subscription_id',$s->id)->where('channel','mail')
            ->latest('id')->first(['status','attempts','due']);
        // Never expose the destination, challenge, provider ID, or raw provider response.
        $state=match ($job?->status) {
            'pending' => $job->due >= $s->expires ? 'failed' : ($job->attempts ? 'retrying' : 'queued'),
            'sending','accepted','delivered' => $job->status,
            default => 'failed',
        };
        return ['state'=>$s->checks>=5?'locked':$state,'expiresAt'=>(int)$s->expires,
            'resendAt'=>$s->expires-self::MAIL_TTL+self::MAIL_COOLDOWN];
    }

    private function authorizeTree(Request $r,string $tree): void
    {
        $hash=DB::table('trees')->where('id',$tree)->value('owner_hash');
        abort_unless($hash && hash_equals($hash,hash('sha256',(string)$r->bearerToken())),403,'树主密钥无效');
    }

    public function show(Request $r,string $tree): array
    {
        $this->authorizeTree($r,$tree);
        $channels=AlertEngine::availability($tree);
        $subs=DB::table('alert_subscriptions')->where('tree_id',$tree)->get();
        $states=array_fill_keys(AlertEngine::CHANNELS,'off');
        foreach ($subs as $s) {
            if ($s->status==='active' || ($s->status==='pending' && (!$s->expires || $s->expires>time()))) $states[$s->channel]=$s->status;
        }
        $step=$states['wechat']==='pending' ? app(PushPlus::class)->bindingStep($tree) : null;
        $preferences=AlertEngine::prefs($tree);
        unset($preferences['resumedAt']);
        return ['wechatStep'=>$step,'channels'=>$channels,'subscriptions'=>$states,'preferences'=>$preferences,
            'mailConfirmation'=>$this->mailState($subs->firstWhere('channel','mail')),
            'vapidKey'=>$channels['push'] ? app(ReminderPush::class)->publicKey() : null];
    }

    public function update(Request $r,string $tree): array
    {
        $this->authorizeTree($r,$tree);
        if ($r->has('enabled') && !$r->has('types')) {
            $enabled=(bool)$r->validate(['enabled'=>'required|boolean'])['enabled'];
            // The one-field switch never overwrites per-topic settings from another device.
            DB::transaction(function () use ($tree,$enabled) {
                DB::table('trees')->where('id',$tree)->lockForUpdate()->firstOrFail(['id']);
                $prefs=AlertEngine::prefs($tree,true);
                if ($prefs['enabled']===$enabled) return;
                $prefs['enabled']=$enabled;
                if ($enabled) $prefs['resumedAt']=time();
                DB::table('alert_preferences')->updateOrInsert(['tree_id'=>$tree],['options'=>json_encode($prefs)]);
                if (!$enabled) {
                    $events=DB::table('alert_events')->where('tree_id',$tree)->whereNotIn('kind',AlertEngine::DIRECT)->select('id');
                    DB::table('alert_jobs')->whereIn('event_id',$events)->whereIn('status',['pending','sending'])
                        ->update(['status'=>'cancelled','payload'=>null,'updated_at'=>now()->utc()]);
                }
            },3);
            return $this->show($r,$tree);
        }
        $p=$r->validate(['frequency'=>'required|in:instant,hourly,daily','opened'=>'required|boolean',
            'quietStart'=>'nullable|date_format:H:i|required_with:quietEnd','quietEnd'=>'nullable|date_format:H:i|required_with:quietStart',
            'types'=>['required','array:'.implode(',',AlertEngine::TYPES)],'types.*'=>'array|max:4',
            'types.*.*'=>['string',Rule::in(['inbox',...AlertEngine::CHANNELS])]]);
        $p['quietStart']=$p['quietStart']??'';
        $p['quietEnd']=$p['quietEnd']??'';
        $p['opened']=(bool)$p['opened'];
        foreach ($p['types'] as $name=>$values) $p['types'][$name]=array_values(array_unique($values));
        DB::transaction(function () use ($tree,$p) {
            DB::table('trees')->where('id',$tree)->lockForUpdate()->firstOrFail(['id']);
            $stored=AlertEngine::prefs($tree,true);
            // Old clients and unsaved drafts cannot implicitly undo a pause.
            $p+=array_intersect_key($stored,['enabled'=>true,'resumedAt'=>true]);
            DB::table('alert_preferences')->updateOrInsert(['tree_id'=>$tree],['options'=>json_encode($p)]);
        },3);
        return $this->show($r,$tree);
    }

    public function subscribe(Request $r,string $tree,string $channel): array
    {
        $this->authorizeTree($r,$tree);
        abort_unless(AlertEngine::availability($tree)[$channel]??false,409,'该提醒方式暂未开放');
        if ($channel==='wechat') {
            try { return app(PushPlus::class)->begin($tree); }
            catch (\Throwable) { abort(503,'暂时无法获取微信二维码，请稍后重试'); }
        }
        $code=null;
        if ($channel==='mail') {
            $address=$r->boolean('resend') ? null : strtolower($r->validate(['email'=>'required|string|email:rfc|max:254'])['email']);
            $code=(string)random_int(100000,999999);
        } else {
            $address=$r->validate(['subscription.endpoint'=>'required|string|max:2048'])['subscription']['endpoint'];
            abort_unless(ReminderPush::allowed($address),422,'浏览器未提供可用的推送地址');
        }
        $subscription=DB::transaction(function () use ($tree,$channel,$address,$code) {
            DB::table('trees')->where('id',$tree)->lockForUpdate()->first(['id']);
            $q=DB::table('alert_subscriptions')->where('tree_id',$tree)->where('channel',$channel);
            $old=$q->lockForUpdate()->first();
            abort_if($old && $old->status==='active',409,'请先取消原订阅');
            $pending=$old && $old->status==='pending' && $old->expires>time();
            if ($address===null) {
                abort_unless($pending && $old->destination,409,'验证码已过期，请重新填写邮箱');
                $address=Crypt::decryptString($old->destination);
            }
            $fingerprint=hash_hmac('sha256',$address,config('app.key'));
            if ($code) {
                abort_if($pending && $old->expires-self::MAIL_TTL+self::MAIL_COOLDOWN>time(),429,'请在上次申请一分钟后再试');
                abort_if(!RateLimiter::attempt('confirm-'.$fingerprint,3,fn()=>true,3600),429,'这个邮箱一小时最多申请三次，请稍后再试');
                // A new code must invalidate the previous one even if the RNG repeats.
                while ($pending && hash_equals($old->challenge,hash_hmac('sha256',$code,config('app.key')))) {
                    $code=(string)random_int(100000,999999);
                }
            }
            // No pending email subscription can reserve an address for other trees.
            if ($old) $q->delete();
            $now=now()->utc();
            $id=DB::table('alert_subscriptions')->insertOrIgnore(['tree_id'=>$tree,'channel'=>$channel,
                'destination'=>Crypt::encryptString($address),'fingerprint'=>$code?null:$fingerprint,
                'status'=>$code?'pending':'active','expires'=>$code?time()+self::MAIL_TTL:null,
                'challenge'=>$code?hash_hmac('sha256',$code,config('app.key')):null,'created_at'=>$now,'updated_at'=>$now]);
            abort_unless($id,409,'请先在原来的树上取消订阅');
            if (!$code) return null;
            $subscription=(int)$q->value('id');
            AlertEngine::record($tree,'confirm',(string)Str::uuid(),$subscription,$code);
            return $subscription;
        });
        if ($subscription && !app()->runningInConsole()) {
            // FPM has flushed the response. The regular worker can still recover any missed attempt.
            app()->terminating(static function () use ($subscription) {
                try { app(AlertWorker::class)->drain($subscription); }
                catch (\Throwable) { logger()->warning('Mail confirmation awaiting scheduled worker'); }
            });
        }
        return $this->show($r,$tree);
    }

    public function wechatConfirm(Request $r,string $tree): array
    {
        $this->authorizeTree($r,$tree);
        $code=(string)$r->validate(['code'=>'required|digits:6'])['code'];
        abort_unless(AlertEngine::availability($tree)['wechat'] && app(PushPlus::class)->confirm($tree,$code),422,'验证码有误或已过期');
        return $this->show($r,$tree);
    }

    public function confirm(Request $r,string $tree): array
    {
        $this->authorizeTree($r,$tree);
        $code=(string)$r->validate(['code'=>'required|digits:6'])['code'];
        $ok=DB::transaction(function () use ($tree,$code) {
            $q=DB::table('alert_subscriptions')->where('tree_id',$tree)->where('channel','mail')->where('status','pending');
            $s=$q->lockForUpdate()->first();
            if (!$s || $s->checks>=5 || $s->expires<=time()) return false;
            if (!hash_equals($s->challenge,hash_hmac('sha256',$code,config('app.key')))) {
                $q->increment('checks');
                return false;
            }
            $q->update(['status'=>'active','challenge'=>null,'expires'=>null,'updated_at'=>now()->utc()]);
            DB::table('alert_jobs')->where('subscription_id',$s->id)->whereIn('event_id',DB::table('alert_events')->select('id')->where('tree_id',$tree)->where('kind','confirm'))->update(['payload'=>null,'status'=>'confirmed','updated_at'=>now()->utc()]);
            return true;
        });
        abort_unless($ok,422,'验证码有误或已过期，请检查后再试');
        return $this->show($r,$tree);
    }

    public function cancel(Request $r,string $tree,string $channel): array
    {
        $this->authorizeTree($r,$tree);
        DB::transaction(function () use ($tree, $channel) {
            DB::table('trees')->where('id',$tree)->lockForUpdate()->first();
            AlertEngine::removeSubscription($tree,$channel);
        }, 3);
        return $this->show($r,$tree);
    }

    public function test(Request $r,string $tree,string $channel): array
    {
        $this->authorizeTree($r,$tree);
        abort_unless(AlertEngine::availability($tree)[$channel]??false,409,'该渠道暂不可用');
        $id=DB::table('alert_subscriptions')->where('tree_id',$tree)->where('channel',$channel)->where('status','active')->value('id');
        abort_unless($id,409,'请先完成订阅');
        AlertEngine::record($tree,'test',(string)Str::uuid(),$id);
        return ['queued'=>true];
    }

    public function link(Request $r,string $tree): array
    {
        $this->authorizeTree($r,$tree);
        $data=$r->validate(['kind'=>'required|in:wish,capsule','id'=>'required|uuid']);
        $wish=$data['kind']==='wish';
        $column=$wish?'wish_id':'capsule_id';
        $hash=DB::table($wish?'wishes':'capsules')->where('id',$data['id'])->value($wish?'sender_token_hash':'owner_hash');
        $proof=(string)$r->header('X-Notification-Proof');
        abort_unless($hash && $proof && hash_equals($hash,hash('sha256',$proof)),403,'无法确认这封信的归属');
        $q=DB::table('alert_links')->where($column,$data['id']);
        if ($r->isMethod('delete')) $q->where('tree_id',$tree)->delete();
        else {
            DB::table('alert_links')->insertOrIgnore(['tree_id'=>$tree,$column=>$data['id']]);
            abort_unless($q->where('tree_id',$tree)->exists(),409,'已在另一棵树上订阅');
        }
        return ['ok'=>true];
    }
}
