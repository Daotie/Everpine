<?php

namespace App\Services;

use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;

/**
 * RFC 8030 zero-length message. The worker supplies the same fixed text
 * for every event. No user payload or browser encryption keys are needed.
 */
final class ReminderPush
{
    private ?\OpenSSLAsymmetricKey $key = null;
    private ?string $public = null;

    public function __construct()
    {
        $path = config('reminders.key_path');
        $subject = config('reminders.subject');
        if (!config('alerts.external') || !config('reminders.enabled') || !is_string($path) || !is_file($path) || !is_readable($path)
            || !is_string($subject) || !str_starts_with($subject, 'mailto:')
            || !filter_var(substr($subject, 7), FILTER_VALIDATE_EMAIL)) {
            return;
        }
        try {
            $key = openssl_pkey_get_private(file_get_contents($path));
            $ec = $key ? (openssl_pkey_get_details($key)['ec'] ?? []) : [];
            if (($ec['curve_name'] ?? '') !== 'prime256v1') {
                return;
            }
            $this->key = $key;
            $this->public = self::encode("\x04".self::pad($ec['x']).self::pad($ec['y']));
        } catch (\Throwable) {
            // A configuration error cannot block calendar export or letter access.
        }
    }

    public function publicKey(): ?string
    {
        if (!$this->public || !DB::table('alert_limits')->where('channel', 'push')->where('paused', false)->exists()) {
            return null;
        }
        return $this->public;
    }

    private static function pad(string $bytes): string
    {
        return str_pad($bytes, 32, "\0", STR_PAD_LEFT);
    }

    private static function encode(string $bytes): string
    {
        return rtrim(strtr(base64_encode($bytes), '+/', '-_'), '=');
    }

    public static function allowed(string $url): bool
    {
        // Match the raw authority and service-specific path before any URL parsing.
        return strlen($url) <= 2048 && (bool) preg_match(
            '~\Ahttps://(?:fcm\.googleapis\.com/(?:fcm|wp)/send/|updates\.push\.services\.mozilla\.com/wpush/v[12]/|web\.push\.apple\.com/|[a-z0-9-]+\.notify\.windows\.com/w/)[A-Za-z0-9_:=-]+(?:\?[A-Za-z0-9_%&=.+/-]+)?\z~D',
            $url
        );
    }

    private function authorization(string $endpoint): string
    {
        $header = self::encode('{"typ":"JWT","alg":"ES256"}');
        $claims = self::encode(json_encode([
            'aud' => 'https://'.parse_url($endpoint, PHP_URL_HOST),
            'exp' => time() + 1800, 'sub' => config('reminders.subject'),
        ], JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES));
        $unsigned = "$header.$claims";
        if (!openssl_sign($unsigned, $der, $this->key, OPENSSL_ALGO_SHA256)) {
            throw new \RuntimeException('Signing failed');
        }
        // OpenSSL produces DER INTEGERs. JOSE uses two fixed-width P-256 scalars.
        $offset = 2;
        $signature = '';
        for ($i = 0; $i < 2; $i++) {
            if (ord($der[$offset++]) !== 2) {
                throw new \RuntimeException('Unexpected signature');
            }
            $length = ord($der[$offset++]);
            $signature .= self::pad(ltrim(substr($der, $offset, $length), "\0"));
            $offset += $length;
        }
        return 'vapid t='.$unsigned.'.'.self::encode($signature).', k='.$this->public;
    }

    public function sendTo(string $endpoint): int
    {
        if (!$this->public || !self::allowed($endpoint)) return 410;
        return Http::withoutRedirecting()->connectTimeout(3)->timeout(5)
            ->withHeaders(['Authorization'=>$this->authorization($endpoint),'TTL'=>'900','Content-Length'=>'0'])
            ->withBody('', 'application/octet-stream')->post($endpoint)->status();
    }

    public function deliver(): int
    {
        $now = time();
        $queue = fn () => DB::table('push_reminders');
        $queue()->where('due', '<', $now - 3600)->delete();
        if (!$this->publicKey()) {
            return 0;
        }
        $sent = 0;
        $batch = $queue()->where('attempt_at', '<=', $now)->orderBy('attempt_at')->limit(100)->get();
        foreach ($batch as $row) {
            $entry = fn () => $queue()->where('id', $row->id);
            $claim = DB::transaction(function () use ($row, $entry) {
                $due = $entry()->where('attempt_at', $row->attempt_at);
                if (!$due->lockForUpdate()->first(['id'])) return 0;
                if (!app(AlertWorker::class)->reserve('push', time())) return -1;
                return $due->update([
                    'attempt_at' => time() + 60 * (1 << min(4, $row->attempts)), 'attempts' => $row->attempts + 1,
                ]);
            });
            if ($claim < 0) break;
            if (!$claim) continue;
            try {
                $url = Crypt::decryptString($row->destination);
                if (!self::allowed($url)) {
                    $entry()->delete();
                    continue;
                }
                $response = Http::withoutRedirecting()->connectTimeout(3)->timeout(5)
                    ->withHeaders(['Authorization' => $this->authorization($url), 'TTL' => '900', 'Content-Length' => '0'])
                    ->withBody('', 'application/octet-stream')->post($url);
                if ($response->successful()) {
                    $sent++;
                    $entry()->delete();
                    continue;
                }
                if (in_array($response->status(), [404, 410], true)) {
                    $queue()->where('subscription', $row->subscription)->delete();
                    continue;
                }
            } catch (\Throwable) {
                // Transport exceptions can contain the endpoint. Do not log them.
            }
            if ($row->attempts >= 3) {
                $entry()->delete();
            }
        }
        return $sent;
    }
}
