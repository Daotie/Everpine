<?php

namespace App\Http\Middleware;

use App\Services\SystemMetricsService;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

class ApiMetricsMiddleware
{
    public function __construct(private readonly SystemMetricsService $metrics) {}

    public function handle(Request $request, Closure $next): Response
    {
        $start = microtime(true);
        $response = $next($request);
        $durationMs = (microtime(true) - $start) * 1000.0;
        $status = $response->getStatusCode();

        $this->metrics->recordHttpSample($status, $durationMs);

        if ($status === 429) {
            try {
                DB::table('security_events')->insert([
                    'type' => 'rate_limit',
                    'ip' => $request->ip(),
                    'path' => substr($request->route()?->uri() ?? 'unmatched', 0, 128),
                    'detail' => 'HTTP 429 Too Many Requests',
                    'created_at' => now()->utc(),
                ]);
            } catch (\Throwable) {
                // Non-fatal
            }
        }

        return $response;
    }
}
