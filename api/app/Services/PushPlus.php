<?php

namespace App\Services;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use RuntimeException;
use Throwable;

final class PushPlus
{
    public const MAX_PILOT_TREES = 3;
    private const API = 'https://www.pushplus.plus';
    private const LIFETIME = 600;

    public function openTrial(): bool
    {
        return config('pushplus.open_trial') === true && config('pushplus.verified') !== true
            && trim((string) config('pushplus.pilot_trees')) === '';
    }

    // null permits all trees. During an open trial only individual messages may be sent.
    // An empty or malformed production list denies all pilot access.
    public function pilotTrees(): ?array
    {
        if (app()->environment('testing', 'staging', 'local') || config('pushplus.verified') === true || $this->openTrial()) {
            return null;
        }
        $trees = array_map('trim', explode(',', (string) config('pushplus.pilot_trees')));
        if (count($trees) > self::MAX_PILOT_TREES || count(array_unique($trees)) !== count($trees)) {
            return [];
        }
        foreach ($trees as $id) {
            if (!\Illuminate\Support\Str::isUuid($id)) return [];
        }
        return $trees;
    }

    public function ready(?string $treeId = null): bool
    {
        $pilot = $this->pilotTrees();
        return ($pilot === null || in_array($treeId, $pilot, true)) && $this->canRun();
    }

    public function canRun(): bool
    {
        if (config('alerts.external') !== true || config('pushplus.enabled') !== true
            || config('pushplus.approved') !== true
            || $this->pilotTrees() === []) {
            return false;
        }
        foreach (['user_token', 'message_token', 'secret_key'] as $name) {
            if (trim((string) config("pushplus.$name")) === '') {
                return false;
            }
        }
        return config('pushplus.minute') > 0 && config('pushplus.daily') > 0
            && config('pushplus.batch') > 0 && config('pushplus.api_minute') > 0
            && (bool) preg_match('~\Ahttps://[a-z0-9.-]+/api/webhooks/pushplus/message\z~i', (string) config('pushplus.callback'));
    }

    private function quota(bool $message): void
    {
        if (!$this->canRun()) {
            throw new RuntimeException('pushplus_disabled');
        }
        $time = now('Asia/Shanghai');
        $minute = 'pp:'.($message ? 'send' : 'api').':'.$time->format('YmdHi');
        $day = 'pp:send:'.$time->format('Ymd');
        Cache::lock('pp:quota', 5)->block(2, function () use ($minute, $day, $message) {
            $count = (int) Cache::get($minute, 0);
            $total = (int) Cache::get($day, 0);
            if ($count >= config($message ? 'pushplus.minute' : 'pushplus.api_minute')
                || ($message && $total >= config('pushplus.daily'))) {
                throw new RuntimeException('pushplus_rate_limited', 429);
            }
            if (!Cache::put($minute, $count + 1, 120)
                || ($message && !Cache::put($day, $total + 1, 26 * 3600))) {
                throw new RuntimeException('pushplus_quota_unavailable');
            }
        });
    }

    private function request(string $method, string $path, array $params, ?string $key = null): array
    {
        $this->quota($path === '/send');
        try {
            $client = Http::acceptJson()->withoutRedirecting()->connectTimeout(3)->timeout(7);
            if ($key !== null) {
                $client->withHeaders(['access-key' => $key]);
            }
            $response = $client->{$method}(self::API.$path, $params);
            if ($response->successful() && is_array($response->json())) {
                return $response->json();
            }
        } catch (Throwable) {
            // HTTP exceptions can include a URL, request parameters or upstream response.
        }
        throw new RuntimeException('pushplus_unavailable');
    }

    private function access(?string $stale = null): string
    {
        $name = 'pp:access:'.hash('sha256', config('pushplus.user_token').':'.config('pushplus.secret_key'));
        return Cache::lock($name.':lock', 15)->block(8, function () use ($name, $stale) {
            if ($cached = Cache::get($name)) {
                $key = Crypt::decryptString($cached);
                if ($key !== $stale) {
                    return $key;
                }
            }
            $response = $this->request('post', '/api/common/openApi/getAccessKey', [
                'token' => config('pushplus.user_token'), 'secretKey' => config('pushplus.secret_key'),
            ]);
            $key = $response['data']['accessKey'] ?? null;
            $ttl = (int) ($response['data']['expiresIn'] ?? 0);
            if (($response['code'] ?? null) !== 200 || !is_string($key) || $key === '' || $ttl < 2) {
                throw new RuntimeException('pushplus_access_unavailable');
            }
            Cache::put($name, Crypt::encryptString($key), max(1, $ttl - 180));
            return $key;
        });
    }

    private function open(string $path, array $data, string $method = 'get'): array
    {
        $key = $this->access();
        $response = $this->request($method, '/api/open/'.$path, $data, $key);
        if (($response['code'] ?? null) === 302) {
            $response = $this->request($method, '/api/open/'.$path, $data, $this->access($key));
        }
        if (($response['code'] ?? null) !== 200 || !is_array($response['data'] ?? null)) {
            throw new RuntimeException('pushplus_open_unavailable');
        }
        return $response['data'];
    }

    private function qrImage(string $url): string
    {
        if (strlen($url) > 2048 || !preg_match('~\Ahttps://mp\.weixin\.qq\.com/cgi-bin/showqrcode\?ticket=[a-zA-Z0-9%_+./=-]+\z~', $url)) {
            throw new RuntimeException('pushplus_invalid_qr');
        }
        try {
            $response = Http::withoutRedirecting()->connectTimeout(3)->timeout(6)
                ->withOptions(['stream' => true])->get($url);
            $stream = $response->toPsrResponse()->getBody();
            $bytes = '';
            while (!$stream->eof() && strlen($bytes) <= 524288) {
                $chunk = $stream->read(16384);
                if ($chunk === '') {
                    break;
                }
                $bytes .= $chunk;
            }
            $stream->close();
            $mime = match (true) {
                str_starts_with($bytes, "\xFF\xD8\xFF") => 'image/jpeg',
                str_starts_with($bytes, "\x89PNG\r\n\x1A\n") => 'image/png',
                default => null,
            };
            if ($response->ok() && $mime && strlen($bytes) <= 524288) {
                return 'data:'.$mime.';base64,'.base64_encode($bytes);
            }
        } catch (Throwable) {
        }
        throw new RuntimeException('pushplus_qr_unavailable');
    }

    private function subscription(string $treeId)
    {
        return DB::table('alert_subscriptions')->where('tree_id', $treeId)->where('channel', 'wechat');
    }

    public function temporaryQr(string $nonce): string
    {
        $params = ['content' => $nonce, 'second' => self::LIFETIME, 'scanCount' => 1];
        if ($app = config('pushplus.app_id')) $params['appId'] = $app;
        $qr = $this->open('friend/getQrCode', $params);
        return $this->qrImage($qr['qrCodeImgUrl'] ?? '');
    }

    public function begin(string $treeId): array
    {
        if (!$this->ready($treeId)) {
            throw new RuntimeException('pushplus_disabled');
        }
        if ($this->subscription($treeId)->where('status', 'active')->exists()) {
            throw new RuntimeException('pushplus_already_active');
        }
        $now = now()->utc();
        $nonce = bin2hex(random_bytes(16));
        $image = $this->temporaryQr($nonce);
        $expires = $now->copy()->addSeconds(self::LIFETIME);
        DB::transaction(function () use ($treeId, $nonce, $expires, $now) {
            DB::table('trees')->where('id', $treeId)->lockForUpdate()->firstOrFail();
            if ($this->subscription($treeId)->where('status', 'active')->exists()) {
                throw new RuntimeException('pushplus_already_active');
            }
            DB::table('pushplus_bindings')->updateOrInsert(['tree_id' => $treeId], [
                'nonce_hash' => hash('sha256', $nonce), 'expires_at' => $expires->timestamp,
                'code_hash' => null, 'candidate' => null, 'attempts' => 0, 'retry_at' => 0,
            ]);
            DB::table('alert_subscriptions')->updateOrInsert(['tree_id' => $treeId, 'channel' => 'wechat'], [
                'destination' => null, 'status' => 'pending', 'fingerprint' => null, 'expires' => $expires->timestamp,
                'created_at' => $now, 'updated_at' => $now,
            ]);
        });
        return ['qrUrl' => $image, 'expiresAt' => $expires->timestamp];
    }

    public function cancel(string $treeId): void
    {
        DB::transaction(function () use ($treeId) {
            DB::table('trees')->where('id', $treeId)->lockForUpdate()->first();
            DB::table('pushplus_bindings')->where('tree_id', $treeId)->delete();
            $this->subscription($treeId)->delete();
        });
    }

    private function isToken(mixed $value): bool
    {
        return is_string($value) && (bool) preg_match('/\A[a-zA-Z0-9_-]{16,128}\z/', $value);
    }

    public function send(array $tokens, string $title, string $content, ?string $treeId = null): string
    {
        if (!$this->ready($treeId) || (($this->openTrial() || $this->pilotTrees() !== null) && count($tokens) !== 1)) {
            throw new RuntimeException('pushplus_disabled');
        }
        if (!$tokens || count($tokens) > min(100, config('pushplus.batch'))
            || count(array_filter($tokens, $this->isToken(...))) !== count($tokens)
            || count(array_unique($tokens)) !== count($tokens)) {
            throw new RuntimeException('pushplus_invalid_target');
        }
        $result = $this->request('post', '/send', [
            'token' => config('pushplus.message_token'), 'to' => implode(',', $tokens),
            'channel' => 'wechat', 'template' => 'txt', 'title' => $title, 'content' => $content,
            'callbackUrl' => config('pushplus.callback'), 'timestamp' => now()->addMinutes(3)->getTimestampMs(),
        ]);
        if (($result['code'] ?? null) !== 200 || !$this->isToken($result['data'] ?? null)) {
            throw new RuntimeException('pushplus_not_accepted');
        }
        return $result['data'];
    }

    // The documented callbacks have no signature. Only record a candidate for the
    // current one-use QR. Neither callback values nor a friendship prove ownership.
    private function friendId(mixed $value): ?string
    {
        if (is_int($value)) $value = (string) $value;
        return is_string($value) && preg_match('/\A[1-9][0-9]{0,19}\z/', $value) ? $value : null;
    }

    public function candidate(mixed $nonce, mixed $friend): void
    {
        if (!$this->canRun() || !is_string($nonce) || !preg_match('/\A[a-f0-9]{32}\z/', $nonce)
            || !is_array($friend) || !$this->isToken($friend['token'] ?? null)
            || $this->friendId($friend['friendId'] ?? null) === null) {
            return;
        }
        $candidate = Crypt::encryptString(json_encode([
            'id' => $friend['friendId'], 'token' => $friend['token'],
        ], JSON_THROW_ON_ERROR));
        $updated = DB::table('pushplus_bindings')->where('nonce_hash', hash('sha256', $nonce))
            ->when($this->pilotTrees() !== null, fn ($q) => $q->whereIn('tree_id', $this->pilotTrees()))
            ->where('expires_at', '>', now()->timestamp)->whereNull('candidate')->where('retry_at', 0)
            ->update(['candidate' => $candidate]);
        if (!$updated && $this->pilotTrees() === null) {
            app(RecoveryGate::class)->scanned(hash('sha256',$nonce), $candidate);
        }
    }

    private function matched(array $candidate): bool
    {
        $pages = max(1, (int) config('pushplus.friend_pages'));
        for ($page = 1; $page <= $pages; ++$page) {
            $result = $this->open('friend/list', ['current' => $page, 'pageSize' => 50], 'post');
            foreach ($result['list'] ?? [] as $friend) {
                // PushPlus returns a numeric callback ID and a decimal string in friend/list.
                if (($id = $this->friendId($friend['friendId'] ?? null)) !== null
                    && $id === $this->friendId($candidate['id'])
                    && ($friend['isFollow'] ?? 0) === 1
                    && is_string($friend['token'] ?? null)
                    && hash_equals($candidate['token'], $friend['token'])
                    && (!config('pushplus.app_id') || config('pushplus.app_id') === ($friend['appId'] ?? null))) {
                    return true;
                }
            }
            if ($page >= (int) ($result['pages'] ?? 1)) {
                break;
            }
        }
        return false;
    }

    private function digest(string $nonceHash, string $code): string
    {
        return hash_hmac('sha256', $nonceHash.':'.$code, config('app.key'));
    }

    // For this QR only, discard the verified duplicate and stop retries until expiry.
    // A fresh QR resets retry_at to zero. A late callback cannot reuse this one.
    private function duplicate(object $row): void
    {
        DB::table('pushplus_bindings')->where('nonce_hash', $row->nonce_hash)
            ->where('code_hash', $row->code_hash)->whereNotNull('candidate')
            ->update(['candidate' => null, 'code_hash' => null, 'retry_at' => $row->expires_at]);
    }

    public function bindingStep(string $treeId): ?string
    {
        $row = DB::table('pushplus_bindings')->where('tree_id', $treeId)->where('expires_at', '>', now()->timestamp)
            ->selectRaw('candidate is not null as scanned, code_hash is not null as attempted, attempts, retry_at, expires_at')->first();
        return match (true) {
            !$row => null,
            !$row->scanned && $row->retry_at === $row->expires_at => 'duplicate',
            $row->attempts >= 5 => 'locked',
            (bool) $row->attempted => 'sent',
            (bool) $row->scanned => 'checking',
            default => 'scan',
        };
    }

    private function challenge(object $row): void
    {
        if (!$this->ready($row->tree_id)) return;
        $candidate = json_decode(Crypt::decryptString($row->candidate), true, 3, JSON_THROW_ON_ERROR);
        if (!$this->matched($candidate)) {
            return;
        }
        $fingerprint = hash_hmac('sha256', $candidate['token'], config('app.key'));
        if (DB::table('alert_subscriptions')->where('channel', 'wechat')->where('fingerprint', $fingerprint)->exists()) {
            $this->duplicate($row);
            return;
        }
        $code = (string) random_int(100000, 999999);
        $hash = $this->digest($row->nonce_hash, $code);
        $binding = fn () => DB::table('pushplus_bindings')->where('nonce_hash', $row->nonce_hash);
        if (!$binding()->where('expires_at', '>', now()->timestamp)->whereNotNull('candidate')->whereNull('code_hash')->update(['code_hash' => $hash])) {
            return;
        }
        try {
            if (!app(AlertWorker::class)->reserve('wechat', time())) throw new RuntimeException('pushplus_quota');
            $this->send([$candidate['token']], '冬枝 · 确认微信通知',
                "请在刚才打开的冬枝页面输入 {$code}，二维码过期后失效。如果你没有申请绑定，请忽略这条消息。", $row->tree_id);
        } catch (Throwable) {
            $binding()->where('code_hash', $hash)->update(['code_hash' => null]);
        }
    }

    public function confirm(string $treeId, string $code): bool
    {
        if (!$this->ready($treeId) || !preg_match('/\A\d{6}\z/', $code)) {
            return false;
        }
        return DB::transaction(function () use ($treeId, $code) {
            DB::table('trees')->where('id', $treeId)->lockForUpdate()->first();
            $binding = fn () => DB::table('pushplus_bindings')->where('tree_id', $treeId);
            $row = $binding()->where('expires_at', '>', now()->timestamp)->whereNotNull('code_hash')->lockForUpdate()->first();
            if (!$row || $row->attempts >= 5) {
                return false;
            }
            if (!hash_equals($row->code_hash, $this->digest($row->nonce_hash, $code))) {
                $binding()->increment('attempts');
                return false;
            }
            $token = json_decode(Crypt::decryptString($row->candidate), true, 3, JSON_THROW_ON_ERROR)['token'];
            $fingerprint = hash_hmac('sha256', $token, config('app.key'));
            if (DB::table('alert_subscriptions')->where('channel', 'wechat')->where('fingerprint', $fingerprint)->lockForUpdate()->exists()) {
                $this->duplicate($row);
                return false;
            }
            $updated = $this->subscription($treeId)->where('status', 'pending')->update([
                'status' => 'active', 'destination' => Crypt::encryptString($token),
                'fingerprint' => $fingerprint, 'updated_at' => now()->utc(), 'expires' => null,
            ]);
            $binding()->delete();
            return $updated === 1;
        }, 3);
    }

    public function hint(mixed $shortCode): void
    {
        if (!$this->canRun() || !$this->isToken($shortCode)) {
            return;
        }
        // Only move the next status lookup forward. Never trust a callback status.
        DB::table('alert_jobs')->where('provider_id', $shortCode)->where('channel', 'wechat')
            ->where('status', 'accepted')->where('due', '>', now()->timestamp)
            ->update(['due' => now()->timestamp]);
    }

    public function reconcile(): void
    {
        $now = now()->timestamp;
        foreach (DB::table('pushplus_bindings')->where('expires_at', '<=', $now)->limit(100)->get() as $row) {
            DB::transaction(function () use ($row) {
                if (DB::table('pushplus_bindings')->where('nonce_hash', $row->nonce_hash)->delete()) {
                    $this->subscription($row->tree_id)->where('status', 'pending')->delete();
                }
            });
        }
        if (!$this->canRun() || !config('alerts.external')
            || DB::table('alert_limits')->where('channel', 'wechat')->value('paused')) {
            return;
        }
        $waiting = DB::table('pushplus_bindings')->where('expires_at', '>', $now)
            ->when($this->pilotTrees() !== null, fn ($q) => $q->whereIn('tree_id', $this->pilotTrees()))
            ->where('retry_at', '<=', $now)->whereNotNull('candidate')->whereNull('code_hash')
            ->orderBy('retry_at')->limit(4)->get();
        foreach ($waiting as $row) {
            if (DB::table('pushplus_bindings')->where('nonce_hash', $row->nonce_hash)
                ->where('retry_at', '<=', $now)->update(['retry_at' => $now + 60])) {
                try {
                    $this->challenge($row);
                } catch (Throwable) {
                    // A pending binding is retryable until its one-use QR expires.
                }
            }
        }

        if ($this->pilotTrees() === null) {
            $requests = DB::table('contact_challenges')->where('purpose','release_code')->whereNotNull('candidate')
                ->where('expires','>', $now)->where('retry_at','<=',$now)->orderBy('retry_at')->limit(2)->get();
            foreach ($requests as $row) {
                if (!DB::table('contact_challenges')->where('id',$row->id)->where('retry_at','<=',$now)
                    ->update(['retry_at'=>$now+60])) continue;
                try {
                    $candidate=json_decode(Crypt::decryptString($row->candidate), true, 3, JSON_THROW_ON_ERROR);
                    if ($this->matched($candidate)) {
                        app(RecoveryGate::class)->matched($row->id, hash_hmac('sha256',$candidate['token'],config('app.key')));
                    }
                } catch (Throwable) {
                    // Retry at the next scheduled check, bounded by the lifetime of the QR.
                }
            }
        }
        $accepted = fn () => DB::table('alert_jobs')->where('channel', 'wechat')->where('status', 'accepted');
        $codes = $accepted()->where('due', '<=', $now)->whereNotNull('provider_id')
            ->where('updated_at', '>=', now()->utc()->subDay())
            ->orderBy('due')->limit(10)->pluck('provider_id')->unique();
        foreach ($codes as $code) {
            if (!$this->isToken($code) || !$accepted()->where('provider_id', $code)
                ->where('due', '<=', $now)->update(['due' => $now + 300])) {
                continue;
            }
            try {
                $data = $this->open('message/sendMessageResult', ['shortCode' => $code]);
                if (in_array($data['status'] ?? null, [2, 3], true)) {
                    $accepted()->where('provider_id', $code)->update([
                        'status' => $data['status'] === 2 ? 'delivered' : 'failed',
                        'error' => $data['status'] === 2 ? null : 'pushplus_delivery_failed',
                        'updated_at' => now()->utc(),
                    ]);
                }
            } catch (Throwable) {
                // Inconclusive responses remain accepted, never delivered.
            }
        }
    }
}
