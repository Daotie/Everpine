<?php

namespace Tests\Feature;

use App\Services\SystemMetricsService;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class PrivacyStatusTest extends TestCase
{
    use DatabaseTransactions;

    public function test_history_counts_only_explicit_checks_and_incidents_impact_live_state(): void
    {
        $before = $this->getJson('/api/status')->assertOk()->json('history');
        $this->assertCount(24, $before);
        DB::table('system_metrics')->insert(['recorded_at' => now()->utc(), 'payload' => '{}']);
        $this->assertSame($before, $this->getJson('/api/status')->assertOk()->json('history'));
        $now = now()->utc();
        $id = (string) \Illuminate\Support\Str::uuid();
        DB::table('ops_incidents')->insert([
            'id' => $id, 'status' => 'active', 'severity' => 'outage', 'title' => '本地验收',
            'starts_at' => $now, 'created_at' => $now, 'updated_at' => $now,
        ]);
        app(SystemMetricsService::class)->collectAndStore();
        $after = $this->getJson('/api/status')->assertOk()->assertJsonPath('overall', 'outage')->json('history');
        $this->assertSame(array_sum(array_column($before, 'total')) + 1, array_sum(array_column($after, 'total')));
        $this->assertSame(array_sum(array_column($before, 'healthy')), array_sum(array_column($after, 'healthy')));
    }

    public function test_public_feedback_excludes_credentials_in_any_field(): void
    {
        $fields = ['category' => 'ui', 'title' => '反馈', 'description' => '本地验收'];
        foreach (['title', 'description', 'contact', 'deviceInfo'] as $name) {
            $this->postJson('/api/feedback', [$name => 'EP1.test'] + $fields)->assertUnprocessable();
        }
    }

    public function test_viewer_can_read_overview_but_cannot_manage_telemetry_or_read_user_contacts(): void
    {
        $username = 'review_' . bin2hex(random_bytes(5));
        $password = bin2hex(random_bytes(16));
        Artisan::call('everpine:create-admin', ['username' => $username, '--password' => $password, '--role' => 'viewer']);
        $token = $this->postJson('/api/ops/auth/login', compact('username','password'))->assertOk()->json('token');
        $this->withToken($token)->getJson('/api/ops/overview')->assertOk();
        $this->withToken($token)->postJson('/api/ops/metrics/collect')->assertForbidden();
        $this->withToken($token)->getJson('/api/ops/feedback')->assertForbidden();
        $this->withToken($token)->postJson('/api/ops/backups/drill')->assertForbidden();
    }
}
