<?php

namespace App\Services;

use Illuminate\Support\Facades\{Crypt, DB, RateLimiter};

// Contact proof can remove a notification destination or guard an independently
// authenticated encrypted backup. It never authenticates a tree owner.
final class RecoveryGate
{
    private const TABLE = 'contact_challenges';
    public const TTL = 600;
    private const REJECT = '验证方式已失效，请改用恢复卡或已授权的原设备。';

    private function active(string $tree, string $channel, ?int $subscription)
    {
        return DB::table('alert_subscriptions')->where('tree_id', $tree)->where('channel', $channel)
            ->whereIn('channel', ['wechat','mail'])->where('status','active')->whereNotNull('destination')
            ->when($subscription !== null, fn ($q) => $q->where('id', $subscription));
    }

    public function begin(string $tree, string $channel, string $context, ?int $subscription = null): string
    {
        $challenge = bin2hex(random_bytes(32));
        DB::transaction(function () use ($tree, $channel, $context, $challenge, $subscription) {
            DB::table('trees')->where('id', $tree)->lockForUpdate()->first(['id']);
            $sub = $this->active($tree, $channel, $subscription)->lockForUpdate()->first();
            abort_unless($sub && AlertEngine::availability($tree)[$channel], 422, self::REJECT);
            abort_unless($this->issue(hash('sha256', $challenge), $sub, 'backup_code', time()+self::TTL, $context),
                429, '请间隔一分钟再申请，每小时最多三次。');
        });
        return $challenge;
    }

    public function consume(string $tree, string $channel, string $context, string $challengeId, string $code,
        ?int $subscription = null): bool
    {
        return DB::transaction(function () use ($tree, $channel, $context, $challengeId, $code, $subscription) {
            $sub = $this->active($tree, $channel, $subscription)->lockForUpdate()->first();
            return $sub && $this->verify($sub, 'backup_code', $context, $challengeId, $code);
        });
    }

    // One email may receive notifications for several unrelated trees. Look up only
    // the requested tree and compare in memory, without a shared email index.
    public function mail(string $tree, string $email): array
    {
        $challenge = bin2hex(random_bytes(32));
        $expiresAt = time()+self::TTL;
        DB::transaction(function () use ($tree, $email, $challenge, $expiresAt) {
            $sub = $this->active($tree, 'mail', null)->lockForUpdate()->first();
            if ($sub && hash_equals(Crypt::decryptString($sub->destination), $email)) {
                $this->issue(hash('sha256', $challenge), $sub, 'release_code', $expiresAt);
            }
        });
        // Do not distinguish mismatched, absent or rate-limited destinations.
        return compact('challenge','expiresAt');
    }

    public function wechat(PushPlus $client): array
    {
        $challenge = bin2hex(random_bytes(32));
        $nonce = bin2hex(random_bytes(16));
        $expiresAt = time()+self::TTL;
        $qrUrl = $client->temporaryQr($nonce);
        DB::table(self::TABLE)->insert([
            'id'=>hash('sha256', $challenge), 'purpose'=>'release_code',
            'nonce_hash'=>hash('sha256', $nonce), 'expires'=>$expiresAt,
        ]);
        return compact('challenge','expiresAt','qrUrl');
    }

    public function scanned(string $nonceHash, string $candidate): void
    {
        DB::table(self::TABLE)->where('nonce_hash', $nonceHash)->where('purpose','release_code')
            ->whereNull('candidate')->whereNull('subscription_id')->where('expires','>', time())
            ->update(['candidate'=>$candidate]);
    }

    // Invoked only after PushPlus has independently verified the scanned friend.
    public function matched(string $id, string $fingerprint): void
    {
        DB::transaction(function () use ($id, $fingerprint) {
            $sub = DB::table('alert_subscriptions')->where('channel','wechat')->where('status','active')
                ->whereNotNull('destination')->where('fingerprint',$fingerprint)->lockForUpdate()->first();
            $pending = DB::table(self::TABLE)->where('id',$id)->where('purpose','release_code')
                ->whereNotNull('candidate')->whereNull('subscription_id')->lockForUpdate()->first();
            if (!$pending) return;
            if (!$sub || $pending->expires <= time() || !AlertEngine::availability($sub->tree_id)['wechat']
                || !$this->issue($id, $sub, 'release_code', $pending->expires, null, true)) {
                DB::table(self::TABLE)->where('id',$id)->delete();
            }
        });
    }

    private function issue(string $id, object $sub, string $purpose, int $expires,
        ?string $context = null, bool $scanned = false): bool
    {
        $key = 'contact-proof:'.$purpose.':'.hash_hmac('sha256', Crypt::decryptString($sub->destination), config('app.key'));
        if (!RateLimiter::attempt($key.':minute', 1, fn()=>true, 60)
            || !RateLimiter::attempt($key.':hour', 3, fn()=>true, 3600)) return false;
        $code = (string)random_int(100000,999999);
        $tree = $sub->tree_id;
        $source = bin2hex(random_bytes(32));
        abort_unless(AlertEngine::record($tree, $purpose, $source, (int)$sub->id, $code), 503);
        $event = DB::table('alert_events')->where('dedup', hash('sha256', "$tree|$purpose|$source"))->value('id');
        abort_unless($event,503);
        $values = [
            'purpose'=>$purpose, 'subscription_id'=>$sub->id, 'event_id'=>$event,
            'digest'=>hash_hmac('sha256', "$id|$purpose|$code", config('app.key')),
            'expires'=>$expires, 'context'=>$context===null ? null : hash('sha256',$context),
            'nonce_hash'=>null, 'candidate'=>null,
        ];
        if ($scanned) DB::table(self::TABLE)->where('id',$id)->update($values);
        else DB::table(self::TABLE)->insert(['id'=>$id]+$values);
        if (!app()->runningInConsole()) {
            app()->terminating(static function () use ($event) {
                try { app(AlertWorker::class)->drain(contactEvent:(int)$event); }
                catch (\Throwable) { logger()->warning('Contact verification awaiting scheduled delivery'); }
            });
        }
        return true;
    }

    private function verify(object $sub, string $purpose, ?string $context, string $challenge, string $code): bool
    {
        $id = hash('sha256', $challenge);
        $query = DB::table(self::TABLE)->where('id',$id)->where('subscription_id',$sub->id)
            ->where('purpose',$purpose)->where('context',$context === null ? null : hash('sha256',$context))
            ->where('expires','>',time())->where('checks','<',5)->whereNotNull('digest');
        $record = $query->lockForUpdate()->first();
        if (!$record || !RateLimiter::attempt('contact-check:'.$id, 5, fn()=>true, self::TTL)) return false;
        if (!hash_equals($record->digest, hash_hmac('sha256', "$id|$purpose|$code", config('app.key')))) {
            $query->increment('checks');
            return false;
        }
        DB::table('alert_jobs')->where('event_id',$record->event_id)
            ->update(['status'=>'confirmed','payload'=>null,'updated_at'=>now()->utc()]);
        return $query->delete() === 1;
    }

    public function release(string $challenge, string $code): bool
    {
        $sub = DB::table(self::TABLE.' as c')->join('alert_subscriptions as s','s.id','=','c.subscription_id')
            ->where('c.id',hash('sha256',$challenge))->where('c.purpose','release_code')
            ->first(['s.tree_id','s.id','s.channel']);
        if (!$sub) return false;
        return DB::transaction(function () use ($sub, $challenge, $code) {
            $tree = $sub->tree_id;
            DB::table('trees')->where('id',$tree)->lockForUpdate()->first(['id']);
            $current = $this->active($tree,$sub->channel,$sub->id)->lockForUpdate()->first();
            if (!$current || !$this->verify($current,'release_code',null,$challenge,$code)) return false;
            AlertEngine::removeSubscription($tree,$sub->channel);
            return true;
        },3);
    }
}
