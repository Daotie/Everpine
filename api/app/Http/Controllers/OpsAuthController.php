<?php

namespace App\Http\Controllers;

use App\Services\TotpService;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class OpsAuthController extends Controller
{
    public function __construct(private readonly TotpService $totp) {}

    private function audit(?object $admin, string $action, Request $r, array $meta = []): void
    {
        DB::table('admin_audit_logs')->insert([
            'admin_id' => $admin?->id,
            'admin_username' => $admin?->username,
            'action' => $action,
            'target_type' => 'admin_auth',
            'target_id' => $admin?->id,
            'meta' => json_encode($meta, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR),
            'ip' => $r->ip(),
            'created_at' => now()->utc(),
        ]);
    }

    public function login(Request $r)
    {
        $allowlist = config('ops.ip_allowlist', []);
        if (!empty($allowlist) && !in_array($r->ip(), $allowlist, true)) {
            return response()->json(['message' => '禁止访问'], 403);
        }

        $data = $r->validate([
            'username' => 'required|string|max:64',
            'password' => 'required|string|max:128',
            'totp' => 'nullable|string|max:16',
        ]);

        $admin = DB::table('admins')->where('username', $data['username'])->first();
        if (!$admin || !$admin->active) {
            DB::table('security_events')->insert([
                'type' => 'admin_login_fail',
                'ip' => $r->ip(),
                'path' => 'api/ops/auth/login',
                'detail' => 'Unknown or inactive admin username',
                'created_at' => now()->utc(),
            ]);
            return response()->json(['message' => '用户名或密码错误'], 401);
        }

        if ($admin->locked_until && Carbon::parse($admin->locked_until, 'UTC')->isFuture()) {
            $minutes = max(1, (int) ceil(now()->utc()->diffInSeconds(Carbon::parse($admin->locked_until, 'UTC')) / 60));
            return response()->json(['message' => "连续登录失败次数过多，账号已临时锁定，请约 {$minutes} 分钟后再试"], 429);
        }

        if (!Hash::check($data['password'], $admin->password_hash)) {
            $attempts = (int) $admin->failed_attempts + 1;
            $max = (int) config('ops.max_failed_logins', 5);
            $lockedUntil = $attempts >= $max ? now()->utc()->addMinutes((int) config('ops.lockout_minutes', 15)) : null;
            DB::table('admins')->where('id', $admin->id)->update([
                'failed_attempts' => $attempts,
                'locked_until' => $lockedUntil,
                'updated_at' => now()->utc(),
            ]);
            DB::table('security_events')->insert([
                'type' => 'admin_login_fail',
                'ip' => $r->ip(),
                'path' => 'api/ops/auth/login',
                'detail' => "Password mismatch for {$admin->username} (attempt {$attempts})",
                'created_at' => now()->utc(),
            ]);
            return response()->json(['message' => '用户名或密码错误'], 401);
        }

        if ($admin->totp_enabled) {
            $code = (string) ($data['totp'] ?? '');
            if ($code === '') {
                return response()->json([
                    'message' => '请输入 6 位动态双因素验证码（TOTP）',
                    'totpRequired' => true,
                ], 401);
            }
            $secret = Crypt::decryptString($admin->totp_secret);
            if (!$this->totp->verify($secret, $code)) {
                DB::table('security_events')->insert([
                    'type' => 'admin_totp_fail',
                    'ip' => $r->ip(),
                    'path' => 'api/ops/auth/login',
                    'detail' => "Invalid TOTP for {$admin->username}",
                    'created_at' => now()->utc(),
                ]);
                return response()->json([
                    'message' => '双因素验证码无效或已过期',
                    'totpRequired' => true,
                ], 401);
            }
        }

        $plainToken = bin2hex(random_bytes(32));
        $sessionId = (string) Str::uuid();
        $ttl = (int) config('ops.session_ttl_hours', 12);
        $now = now()->utc();

        DB::table('admin_sessions')->insert([
            'id' => $sessionId,
            'admin_id' => $admin->id,
            'token_hash' => hash('sha256', $plainToken),
            'ip' => $r->ip(),
            'user_agent' => substr((string) $r->userAgent(), 0, 255),
            'last_used_at' => $now,
            'expires_at' => $now->copy()->addHours($ttl),
            'created_at' => $now,
        ]);

        DB::table('admins')->where('id', $admin->id)->update([
            'failed_attempts' => 0,
            'locked_until' => null,
            'last_login_at' => $now,
            'last_login_ip' => $r->ip(),
            'updated_at' => $now,
        ]);

        $this->audit($admin, 'admin.login', $r, ['totp' => (bool) $admin->totp_enabled]);

        return [
            'token' => $plainToken,
            'expiresAt' => $now->copy()->addHours($ttl)->timestamp,
            'admin' => [
                'id' => $admin->id,
                'username' => $admin->username,
                'role' => $admin->role,
                'totpEnabled' => (bool) $admin->totp_enabled,
            ],
        ];
    }

    public function me(Request $r): array
    {
        $admin = $r->attributes->get('ops_admin');
        $session = $r->attributes->get('ops_session');
        $sessions = DB::table('admin_sessions')
            ->where('admin_id', $admin->id)
            ->whereNull('revoked_at')
            ->where('expires_at', '>', now()->utc())
            ->orderByDesc('created_at')
            ->get(['id', 'ip', 'user_agent', 'last_used_at', 'expires_at', 'created_at']);

        return [
            'admin' => [
                'id' => $admin->id,
                'username' => $admin->username,
                'role' => $admin->role,
                'totpEnabled' => (bool) $admin->totp_enabled,
                'lastLoginAt' => $admin->last_login_at ? Carbon::parse($admin->last_login_at, 'UTC')->timestamp : null,
                'lastLoginIp' => $admin->last_login_ip,
            ],
            'currentSessionId' => $session->id,
            'activeSessions' => $sessions->map(static fn (object $s) => [
                'id' => $s->id,
                'ip' => $s->ip,
                'userAgent' => $s->user_agent,
                'current' => $s->id === $session->id,
                'lastUsedAt' => $s->last_used_at ? Carbon::parse($s->last_used_at, 'UTC')->timestamp : null,
                'expiresAt' => Carbon::parse($s->expires_at, 'UTC')->timestamp,
            ])->all(),
        ];
    }

    public function logout(Request $r): array
    {
        $admin = $r->attributes->get('ops_admin');
        $session = $r->attributes->get('ops_session');
        DB::table('admin_sessions')->where('id', $session->id)->update(['revoked_at' => now()->utc()]);
        $this->audit($admin, 'admin.logout', $r);
        return ['ok' => true];
    }

    public function revokeAll(Request $r): array
    {
        $admin = $r->attributes->get('ops_admin');
        $data = $r->validate(['confirmPassword' => 'required|string']);
        abort_unless(Hash::check($data['confirmPassword'], $admin->password_hash), 403, '二次密码验证失败');
        DB::table('admin_sessions')
            ->where('admin_id', $admin->id)
            ->whereNull('revoked_at')
            ->update(['revoked_at' => now()->utc()]);
        $this->audit($admin, 'admin.sessions_revoked_all', $r);
        return ['ok' => true];
    }

    public function totpSetup(Request $r): array
    {
        $admin = $r->attributes->get('ops_admin');
        $secret = $this->totp->generateSecret();
        // A setup request must never replace a verified factor.
        $updated = DB::table('admins')->where('id', $admin->id)->where('totp_enabled', false)->update([
            'totp_secret' => Crypt::encryptString($secret),
            'updated_at' => now()->utc(),
        ]);
        abort_unless($updated, 409, '已启用双因素认证，请先验证并关闭原配置');
        $this->audit($admin, 'admin.totp_setup_initiated', $r);
        return [
            'secret' => $secret,
            'uri' => $this->totp->provisioningUri($secret, $admin->username),
        ];
    }

    public function totpEnable(Request $r): array
    {
        $admin = $r->attributes->get('ops_admin');
        $data = $r->validate(['code' => 'required|string|max:16']);
        abort_unless($admin->totp_secret, 422, '请先初始化 TOTP 密钥');
        $secret = Crypt::decryptString($admin->totp_secret);
        abort_unless($this->totp->verify($secret, $data['code']), 422, '动态验证码不正确，请确认手机时钟并重试');
        $updated = DB::table('admins')->where('id', $admin->id)
            ->where('totp_enabled', false)->where('totp_secret', $admin->totp_secret)->update([
                'totp_enabled' => true,
                'updated_at' => now()->utc(),
            ]);
        abort_unless($updated, 409, '认证配置已更改，请刷新后再试');
        DB::table('admin_sessions')->where('admin_id', $admin->id)
            ->where('id', '!=', $r->attributes->get('ops_session')->id)
            ->whereNull('revoked_at')->update(['revoked_at' => now()->utc()]);
        $this->audit($admin, 'admin.totp_enabled', $r);
        return ['totpEnabled' => true];
    }

    public function totpDisable(Request $r): array
    {
        $admin = $r->attributes->get('ops_admin');
        $data = $r->validate(['confirmPassword' => 'required|string']);
        abort_unless(Hash::check($data['confirmPassword'], $admin->password_hash), 403, '二次密码验证失败');
        DB::table('admins')->where('id', $admin->id)->update([
            'totp_enabled' => false,
            'totp_secret' => null,
            'updated_at' => now()->utc(),
        ]);
        $this->audit($admin, 'admin.totp_disabled', $r);
        return ['totpEnabled' => false];
    }
}
