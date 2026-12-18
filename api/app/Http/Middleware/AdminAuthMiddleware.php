<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

class AdminAuthMiddleware
{
    public function handle(Request $request, Closure $next, ?string $requiredRole = null): Response
    {
        // Optional IP allowlist enforcement for Control Center.
        $allowlist = config('ops.ip_allowlist', []);
        if (!empty($allowlist) && !in_array($request->ip(), $allowlist, true)) {
            DB::table('security_events')->insert([
                'type' => 'ip_blocked',
                'ip' => $request->ip(),
                'path' => substr($request->route()?->uri() ?? 'unmatched', 0, 128),
                'detail' => 'Control Center access denied by IP allowlist',
                'created_at' => now()->utc(),
            ]);
            return response()->json(['message' => '禁止访问'], 403);
        }

        $token = (string) $request->bearerToken();
        if (strlen($token) < 32) {
            return response()->json(['message' => '需要管理员身份认证'], 401);
        }

        $hash = hash('sha256', $token);
        $session = DB::table('admin_sessions')
            ->where('token_hash', $hash)
            ->whereNull('revoked_at')
            ->first();

        if (!$session || Carbon::parse($session->expires_at, 'UTC')->isPast()) {
            return response()->json(['message' => '管理会话已失效，请重新登录'], 401);
        }

        $admin = DB::table('admins')->where('id', $session->admin_id)->where('active', true)->first();
        if (!$admin) {
            return response()->json(['message' => '管理员账号已停用'], 403);
        }

        if ($requiredRole && $admin->role !== 'superadmin' && $admin->role !== $requiredRole) {
            return response()->json(['message' => '当前管理员角色无权执行此操作'], 403);
        }

        // Update session activity timestamp cleanly.
        DB::table('admin_sessions')->where('id', $session->id)->update(['last_used_at' => now()->utc()]);

        $request->attributes->set('ops_admin', $admin);
        $request->attributes->set('ops_session', $session);

        return $next($request);
    }
}
