<?php

namespace Tests\Feature;

use App\Services\ReminderPush;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

final class PushReminderTest extends TestCase
{
    use DatabaseTransactions;

    private string $path;
    private array $data;
    private string $verificationKey;

    protected function setUp(): void
    {
        parent::setUp();
        Http::preventStrayRequests();
        $this->path = tempnam(sys_get_temp_dir(), 'ep-push');
        $key = openssl_pkey_new(['private_key_type' => OPENSSL_KEYTYPE_EC, 'curve_name' => 'prime256v1']);
        $this->assertNotFalse($key);
        $this->verificationKey = openssl_pkey_get_details($key)['key'];
        $this->assertTrue(openssl_pkey_export_to_file($key, $this->path));
        config(['alerts.external'=>true, 'reminders.key_path' => $this->path, 'reminders.subject' => 'mailto:local@example.invalid', 'reminders.enabled' => true]);
        $this->data = [
            'time' => time()+600,
            'endpoint' => 'https://fcm.googleapis.com/fcm/send/'.bin2hex(random_bytes(24)),
            'cancel' => bin2hex(random_bytes(32)),
        ];
    }

    protected function tearDown(): void
    {
        if (isset($this->path) && is_file($this->path)) {
            unlink($this->path);
        }
        parent::tearDown();
    }

    public function test_schedule_is_optional_scoped_idempotent_and_cancellable(): void
    {
        config(['reminders.enabled' => false]);
        $this->getJson('/api/reminders')->assertExactJson(['key' => null]);
        $this->postJson('/api/reminders', $this->data)->assertStatus(503);
        config(['reminders.enabled' => true]);
        $this->postJson('/api/reminders', ['endpoint' => 'https://example.invalid/send'] + $this->data)->assertUnprocessable();
        $this->postJson('/api/reminders', ['time' => time()-1] + $this->data)->assertUnprocessable();
        $this->postJson('/api/reminders', $this->data)->assertOk();
        $this->postJson('/api/reminders', $this->data)->assertOk();
        $this->deleteJson('/api/reminders', ['cancel' => bin2hex(random_bytes(32))])->assertOk();
        $this->assertSame(1, $this->record()->count());
        $this->assertStringNotContainsString($this->data['endpoint'], $this->record()->value('destination'));
        $this->deleteJson('/api/reminders', ['cancel' => $this->data['cancel']])->assertOk();
        $this->assertSame(0, $this->record()->count());
    }

    public function test_calendar_uses_the_global_switch_push_pause_and_shared_quota(): void
    {
        Http::fake([$this->data['endpoint'] => Http::response('',201)]);
        $this->postJson('/api/reminders', $this->data)->assertOk();
        $this->record()->update(['due'=>time()-2,'attempt_at'=>time()-2]);
        config(['alerts.external'=>false]);
        $this->getJson('/api/reminders')->assertExactJson(['key'=>null]);
        $this->assertSame(0, app(ReminderPush::class)->deliver());
        config(['alerts.external'=>true]);
        $limit=DB::table('alert_limits')->where('channel','push');
        $limit->update(['paused'=>true,'day_used'=>0,'min_used'=>0]);
        $this->getJson('/api/reminders')->assertExactJson(['key'=>null]);
        $this->postJson('/api/reminders', $this->data)->assertStatus(503);
        $this->assertSame(0, app(ReminderPush::class)->deliver());
        $limit->update(['paused'=>false,'daily'=>0]);
        $this->assertSame(0, app(ReminderPush::class)->deliver());
        $this->assertSame(0,$this->record()->value('attempts'));
        Http::assertNothingSent();
        $limit->update(['daily'=>1]);
        $this->assertSame(1, app(ReminderPush::class)->deliver());
        Http::assertSentCount(1);
        $this->assertSame(1,$limit->value('day_used'));
    }

    private function record()
    {
        return DB::table('push_reminders')->where('cancel_hash', hash('sha256', $this->data['cancel']));
    }

    public function test_empty_delivery_has_a_verifiable_signature_and_retries_only_when_due(): void
    {
        Http::fake([$this->data['endpoint'] => Http::sequence()->push('', 503)->push('', 201)]);
        $public = $this->getJson('/api/reminders')->assertOk()->json('key');
        $this->assertSame(87, strlen($public));
        $this->postJson('/api/reminders', $this->data)->assertOk();
        $sender = app(ReminderPush::class);
        $this->assertSame(0, $sender->deliver());
        Http::assertNothingSent();
        $this->record()->update(['due' => time()-5, 'attempt_at' => time()-5]);
        $this->assertSame(0, $sender->deliver());
        $this->assertSame(1, $this->record()->value('attempts'));
        $this->assertSame(0, $sender->deliver());
        $this->record()->update(['attempt_at' => time()-1]);
        $this->assertSame(1, $sender->deliver());
        $this->assertSame(0, $this->record()->count());
        Http::assertSentCount(2);
        Http::assertSent(function (Request $request) use ($public) {
            $auth = $request->header('Authorization')[0];
            $this->assertStringEndsWith(', k='.$public, $auth);
            [$header,$payload,$raw] = explode('.', substr(explode(',', $auth)[0], 8));
            $decode = fn ($v) => base64_decode(strtr($v, '-_', '+/'));
            $claims = json_decode($decode($payload), true);
            $this->assertSame('https://fcm.googleapis.com', $claims['aud']);
            $this->assertGreaterThan(time(), $claims['exp']);
            $sig = $decode($raw);
            $this->assertSame(64, strlen($sig));
            $der = '';
            foreach (str_split($sig, 32) as $integer) {
                $integer = ltrim($integer, "\0");
                if (ord($integer[0]) >= 128) {
                    $integer = "\0".$integer;
                }
                $der .= "\x02".chr(strlen($integer)).$integer;
            }
            $this->assertSame(1, openssl_verify("$header.$payload", "\x30".chr(strlen($der)).$der, $this->verificationKey, OPENSSL_ALGO_SHA256));
            return $request->body() === '' && $request->method() === 'POST';
        });
    }
}
