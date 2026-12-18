<?php

use App\Http\Middleware\AdminAuthMiddleware;
use App\Http\Middleware\ApiMetricsMiddleware;
use App\Http\Middleware\SecurityHeaders;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->trimStrings(except: ['content', 'author', 'plaintext', 'password', 'confirmPassword']);
        $middleware->append(SecurityHeaders::class);
        $middleware->append(ApiMetricsMiddleware::class);
        $middleware->alias([
            'ops.auth' => AdminAuthMiddleware::class,
        ]);
        $proxies = env('TRUSTED_PROXIES', '127.0.0.1');
        if (is_string($proxies) && trim($proxies) !== '') {
            $middleware->trustProxies(at: $proxies === '*' ? '*' : array_map('trim', explode(',', $proxies)));
        }
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(fn () => true);
    })->create();
