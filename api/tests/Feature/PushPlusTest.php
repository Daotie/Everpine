<?php

namespace Tests\Feature;

use App\Services\PushPlus;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Tests\TestCase;

final class PushPlusTest extends TestCase
{
    use DatabaseTransactions;

    private PushPlus $plus;
    private array $nonces = [];
    private array $sent = [];
    private array $friends = [];
    private int $status = 1;

    protected function setUp(): void
    {
        parent::setUp();
        Http::preventStrayRequests();
        if (DB::connection()->getDriverName()==='sqlite' && DB::connection()->getDatabaseName()===':memory:') {
            $this->artisan('migrate')->assertSuccessful();
        }
        config([
            'alerts.external' => true,
            'pushplus.callback' => 'https://everpine.example.org/api/webhooks/pushplus/message',
            'pushplus.enabled' => true, 'pushplus.approved' => true,
            'pushplus.message_token' => 'message-fixture', 'pushplus.user_token' => 'open-fixture',
            'pushplus.secret_key' => 'local-fixture', 'pushplus.app_id' => '',
            'pushplus.minute' => 5, 'pushplus.daily' => 200, 'pushplus.batch' => 10,
            'pushplus.api_minute' => 30, 'cache.default' => 'array',
        ]);
        DB::table('alert_limits')->where('channel', 'wechat')->update(['paused' => false]);
        $this->plus = app(PushPlus::class);
        Http::fake(function (Request $request) {
            $ok = fn ($data) => Http::response(['code' => 200, 'data' => $data]);
            $path = parse_url($request->url(), PHP_URL_PATH);
            if ($path === '/api/common/openApi/getAccessKey' && $request['token'] === 'open-fixture') {
                return $ok(['accessKey' => 'fixture-access', 'expiresIn' => 7200]);
            }
            if ($path === '/cgi-bin/showqrcode') {
                return Http::response("\x89PNG\r\n\x1A\n".'sample');
            }
            if ($path === '/send' && $request['token'] === 'message-fixture') {
                $this->sent[] = $request->data();
                return $ok(str_repeat('b', 32));
            }
            if ($request->hasHeader('access-key', 'fixture-access')) {
                if ($path === '/api/open/friend/getQrCode' && (int) $request['scanCount'] === 1) {
                    $this->nonces[] = $request['content'];
                    return $ok(['qrCodeImgUrl' => 'https://mp.weixin.qq.com/cgi-bin/showqrcode?ticket=fixture']);
                }
                if ($path === '/api/open/friend/list') {
                    return $ok(['pages' => 1, 'list' => array_map(static function ($f) {
                        $f['friendId'] = (string) $f['friendId'];
                        return $f;
                    }, $this->friends)]);
                }
                if ($path === '/api/open/message/sendMessageResult') {
                    return $ok(['status' => $this->status]);
                }
            }
            return Http::response([], 400);
        });
    }

    private function tree(?string $owner = null): string
    {
        $id = (string) Str::uuid();
        DB::table('trees')->insert([
            'id' => $id, 'owner_hash' => hash('sha256', $owner ?? Str::random(32)), 'share' => Str::random(32),
            'public_key' => Str::random(64), 'style' => 1, 'scene' => 1, 'lights' => 0,
        ]);
        return $id;
    }

    private function scan(string $nonce, int $index): void
    {
        $this->postJson('/api/webhooks/pushplus/friend', [
            'event' => 'add_friend', 'qrCode' => $nonce, 'friendInfo' => $this->friends[$index],
        ])->assertOk()->assertExactJson(['code' => 200, 'msg' => 'success']);
    }

    public function test_two_owners_cannot_replay_or_swap_bindings(): void
    {
        $a = $this->tree();
        $b = $this->tree();
        $this->friends = [
            ['friendId' => 10, 'token' => Str::random(32), 'isFollow' => 1, 'nickName' => 'discard-me'],
            ['friendId' => 11, 'token' => Str::random(32), 'isFollow' => 1],
        ];
        $qr = $this->plus->begin($a);
        $this->assertStringStartsWith('data:image/png;base64,', $qr['qrUrl']);
        $this->assertGreaterThan(time(), $qr['expiresAt']);
        $this->plus->begin($b);
        $this->scan($this->nonces[0], 0);
        $this->scan($this->nonces[0], 1);
        $this->scan($this->nonces[1], 1);
        $this->assertCount(0, $this->sent);
        $this->plus->reconcile();
        $this->assertCount(2, $this->sent);
        foreach ([$a, $b] as $i => $tree) {
            $token = $this->friends[$i]['token'];
            $pending = DB::table('pushplus_bindings')->where('tree_id', $tree)->first();
            $this->assertStringNotContainsString('discard-me', Crypt::decryptString($pending->candidate));
            $this->assertStringNotContainsString($token, $pending->candidate);
            $text = array_column($this->sent, 'content', 'to')[$token];
            $this->assertSame(1, preg_match('/\d{6}/', $text, $match));
            $this->assertFalse($this->plus->confirm($tree, '000000'));
            $this->assertTrue($this->plus->confirm($tree, $match[0]));
            $this->assertFalse($this->plus->confirm($tree, $match[0]));
            $row = DB::table('alert_subscriptions')->where('tree_id', $tree)->first();
            $this->assertSame('active', $row->status);
            $this->assertSame($token, Crypt::decryptString($row->destination));
        }
        $this->plus->cancel($a);
        $this->assertDatabaseMissing('alert_subscriptions', ['tree_id' => $a]);
        $this->assertDatabaseHas('alert_subscriptions', ['tree_id' => $b, 'status' => 'active']);
        $this->plus->begin($a);
        $this->scan($this->nonces[0], 0);
        $this->plus->reconcile();
        $this->assertCount(2, $this->sent);
        $this->scan($this->nonces[2], 0);
        $this->plus->reconcile();
        $this->assertCount(3, $this->sent);
        $this->travel(11)->minutes();
        $this->plus->reconcile();
        $this->assertDatabaseMissing('pushplus_bindings', ['tree_id' => $a]);
        $this->assertDatabaseMissing('alert_subscriptions', ['tree_id' => $a]);
    }

    public function test_verified_duplicate_stops_retrying_without_revealing_or_transferring_the_binding(): void
    {
        $a = $this->tree();
        $b = $this->tree($owner = Str::random(32));
        $this->friends = [['friendId' => 42, 'token' => Str::random(32), 'isFollow' => 1]];
        $this->plus->begin($a);
        $this->scan($this->nonces[0], 0);
        $this->plus->reconcile();
        preg_match('/\d{6}/', $this->sent[0]['content'], $match);
        $this->assertTrue($this->plus->confirm($a, $match[0]));

        $url = "/api/mine/$b/alerts";
        $this->plus->begin($b);
        $this->scan($this->nonces[1], 0);
        $this->friends[0]['isFollow'] = 0;
        $this->plus->reconcile();
        $this->withToken($owner)->getJson($url)->assertOk()->assertJsonPath('wechatStep', 'checking');
        $this->friends[0]['isFollow'] = 1;
        $this->travel(61)->seconds();
        $this->plus->reconcile();
        $this->withToken(Str::random(32))->getJson($url)->assertForbidden();
        $this->withToken($owner)->getJson($url)->assertOk()->assertJsonPath('wechatStep', 'duplicate')
            ->assertJsonPath('subscriptions.wechat', 'pending')->assertDontSee($a)
            ->assertDontSee($this->friends[0]['token'])->assertDontSee($this->nonces[1]);
        $this->assertDatabaseHas('alert_subscriptions', ['tree_id' => $a, 'status' => 'active']);
        $this->assertCount(1, $this->sent);
        $count = Http::recorded()->count();
        $this->scan($this->nonces[1], 0);
        $this->travel(61)->seconds();
        $this->plus->reconcile();
        Http::assertSentCount($count);
        $this->assertDatabaseHas('pushplus_bindings', ['tree_id' => $b, 'candidate' => null, 'code_hash' => null]);

        $this->plus->cancel($a);
        $this->plus->begin($b);
        $this->assertSame('scan', $this->plus->bindingStep($b));
        $this->scan($this->nonces[2], 0);
        $this->plus->reconcile();
        $this->assertSame('sent', $this->plus->bindingStep($b));
        preg_match('/\d{6}/', $this->sent[1]['content'], $match);
        $this->assertTrue($this->plus->confirm($b, $match[0]));
    }

    public function test_duplicate_after_code_issue_invalidates_the_second_code(): void
    {
        $a = $this->tree();
        $b = $this->tree();
        $this->friends = [['friendId' => 43, 'token' => Str::random(32), 'isFollow' => 1]];
        foreach ([$a, $b] as $i => $tree) {
            $this->plus->begin($tree);
            $this->scan($this->nonces[$i], 0);
            $this->plus->reconcile();
        }
        preg_match('/\d{6}/', $this->sent[0]['content'], $first);
        preg_match('/\d{6}/', $this->sent[1]['content'], $second);
        $this->assertTrue($this->plus->confirm($a, $first[0]));
        $this->assertFalse($this->plus->confirm($b, $second[0]));
        $this->assertSame('duplicate', $this->plus->bindingStep($b));
        $this->plus->cancel($a);
        $this->assertFalse($this->plus->confirm($b, $second[0]));
    }

    public function test_unverified_friend_and_false_callback_do_not_activate_or_mark_delivered(): void
    {
        $tree = $this->tree();
        $this->plus->begin($tree);
        $this->friends = [['friendId' => 11, 'token' => Str::random(32), 'isFollow' => 0]];
        $this->scan($this->nonces[0], 0);
        $this->plus->reconcile();
        $this->assertCount(0, $this->sent);
        $this->assertFalse($this->plus->confirm($tree, '123456'));
        $id = DB::table('alert_events')->insertGetId([
            'tree_id' => $tree, 'kind' => 'test', 'dedup' => Str::random(64), 'occurred' => time(),
        ]);
        $provider = Str::random(32);
        DB::table('alert_jobs')->insert([
            'event_id' => $id, 'subscription_id' => DB::table('alert_subscriptions')->where('tree_id', $tree)->value('id'),
            'channel' => 'wechat', 'status' => 'accepted', 'due' => time() + 300,
            'provider_id' => $provider, 'updated_at' => now()->utc(),
        ]);
        $hint = fn () => $this->postJson('/api/webhooks/pushplus/message', [
            'event' => 'message_complate', 'messageInfo' => ['shortCode' => $provider, 'sendStatus' => 2],
        ])->assertOk();
        $hint();
        $this->plus->reconcile();
        $this->assertDatabaseHas('alert_jobs', ['event_id' => $id, 'status' => 'accepted']);
        $this->status = 3;
        $hint();
        $this->plus->reconcile();
        $this->assertDatabaseHas('alert_jobs', ['event_id' => $id, 'status' => 'failed']);
    }

    public function test_owner_confirmation_and_unsubscribe_use_existing_tree_authorization(): void
    {
        $owner = Str::random(32);
        $tree = $this->tree($owner);
        $url = '/api/mine/'.$tree.'/alerts/wechat';
        $this->friends = [['friendId' => 25, 'token' => Str::random(32), 'isFollow' => 1]];
        $this->withToken($owner)->postJson($url)->assertOk()->assertJsonStructure(['qrUrl', 'expiresAt']);
        $this->scan($this->nonces[0], 0);
        $this->plus->reconcile();
        $this->assertSame(1, preg_match('/\d{6}/', $this->sent[0]['content'], $match));
        $code = ['code' => $match[0]];
        $this->withToken(Str::random(32))->postJson($url.'/confirm', $code)->assertForbidden();
        $this->withToken($owner)->postJson($url.'/confirm', $code)->assertOk()
            ->assertJsonPath('subscriptions.wechat', 'active')->assertDontSee($this->friends[0]['token']);
        $this->withToken($owner)->deleteJson($url)->assertOk()->assertJsonPath('subscriptions.wechat', 'off');
    }

    public function test_open_trial_is_explicit_and_includes_new_owners_without_marking_verification(): void
    {
        $id=$this->tree();
        $this->app->instance('env','production');
        config(['pushplus.verified'=>false, 'pushplus.approved'=>true,'pushplus.open_trial'=>false,'pushplus.pilot_trees'=>'']);
        $this->assertFalse($this->plus->ready($id));
        config(['pushplus.open_trial'=>true]);
        $this->assertTrue($this->plus->openTrial());
        $this->assertTrue($this->plus->ready($id));
        $this->assertTrue($this->plus->ready($this->tree()));
        $this->assertFalse(config('pushplus.verified'));
        config(['pushplus.approved'=>false]);
        $this->assertFalse($this->plus->ready($id));
        config(['pushplus.approved'=>true,'pushplus.pilot_trees'=>'invalid']);
        $this->assertFalse($this->plus->ready($id));
    }

    public function test_production_pilot_requires_approval_and_never_queues_for_other_owners(): void
    {
        $a = $this->tree($owner = Str::random(32));
        $b = $this->tree();
        $c = $this->tree($outside = Str::random(32));
        $this->app->instance('env', 'production');
        config(['pushplus.verified'=>false, 'pushplus.approved'=>false, 'pushplus.pilot_trees'=>"$a,$b"]);
        $this->assertFalse($this->plus->ready($a));
        config(['pushplus.approved'=>true]);
        $this->assertFalse($this->plus->ready());
        $this->assertTrue($this->plus->ready($a));
        $this->assertTrue($this->plus->ready($b));
        $this->assertFalse($this->plus->ready($c));
        $this->withToken($outside)->getJson("/api/mine/$c/alerts")->assertJsonPath('channels.wechat',false);
        $this->postJson("/api/mine/$c/alerts/wechat")->assertStatus(409);
        $this->postJson("/api/mine/$a/alerts/wechat")->assertForbidden();
        $this->withToken($owner)->getJson("/api/mine/$a/alerts")->assertJsonPath('channels.wechat',true);
        $this->friends = [['friendId'=>42, 'token'=>Str::random(32), 'isFollow'=>1]];
        $this->postJson("/api/mine/$a/alerts/wechat")->assertOk();
        $this->scan($this->nonces[0],0);
        config(['pushplus.pilot_trees'=>$b]);
        $this->plus->reconcile();
        $this->assertCount(0, $this->sent);
        config(['pushplus.pilot_trees'=>"$a,$b"]);
        $this->plus->reconcile();
        $this->assertCount(1, $this->sent);
        preg_match('/\d{6}/',$this->sent[0]['content'],$match);
        $this->assertTrue($this->plus->confirm($a,$match[0]));
        $this->postJson("/api/mine/$a/alerts/wechat/test")->assertOk();
        config(['pushplus.pilot_trees'=>$b]);
        $worker=app(\App\Services\AlertWorker::class);
        $this->assertSame(0,$worker->drain());
        config(['pushplus.pilot_trees'=>"$a,$b"]);
        $this->assertSame(1,$worker->drain());
        $this->assertSame($this->friends[0]['token'],$this->sent[1]['to']);
        $d = $this->tree();
        config(['pushplus.pilot_trees'=>"$a,$b,$d"]);
        $this->assertSame([$a, $b, $d], $this->plus->pilotTrees());
        $this->assertTrue($this->plus->ready($d));
        $this->assertFalse($this->plus->ready($c));
        $this->assertDatabaseMissing('alert_subscriptions',['tree_id'=>$d]);
        foreach (['','*',"$a,$b,$c,$d","$a,$a","$a,$b,$a","$a,all"] as $invalid) {
            config(['pushplus.pilot_trees'=>$invalid]);
            $this->assertFalse($this->plus->canRun());
        }
        config(['pushplus.verified'=>true]);
        $this->assertTrue($this->plus->ready($c));
        config(['pushplus.approved'=>false]);
        $this->assertFalse($this->plus->ready($c));
    }

    public function test_wechat_contact_release_requires_fresh_scan_matched_friend_and_original_channel_code(): void
    {
        $tree=$this->tree();
        $other=$this->tree();
        $token=Str::random(32);
        $this->friends=[['friendId'=>99,'token'=>$token,'isFollow'=>1]];
        $this->plus->begin($tree);
        $this->scan($this->nonces[0],0);
        $this->plus->reconcile();
        preg_match('/\d{6}/',$this->sent[0]['content'],$match);
        $this->assertTrue($this->plus->confirm($tree,$match[0]));
        $challenge=$this->postJson('/api/contact-release/wechat')->assertOk()->assertDontSee($tree)
            ->assertDontSee($token)->assertJsonStructure(['challenge','qrUrl','expiresAt'])->json('challenge');
        $this->scan($this->nonces[1],0);
        $this->scan($this->nonces[1],0);
        $this->plus->reconcile();
        $event=DB::table('contact_challenges')->where('id',hash('sha256',$challenge))->value('event_id');
        $this->assertNotNull($event);
        $this->assertSame(1,app(\App\Services\AlertWorker::class)->drain(contactEvent:(int)$event));
        $this->assertSame($token,$this->sent[1]['to']);
        preg_match('/\d{6}/',$this->sent[1]['content'],$match);
        $code=$match[0];
        $confirm='/api/contact-release/confirm';
        $this->postJson($confirm,['challenge'=>$challenge,'code'=>'000000'])->assertUnprocessable();
        $this->assertDatabaseHas('alert_subscriptions',['tree_id'=>$tree,'status'=>'active']);
        $this->postJson($confirm,compact('challenge','code'))->assertExactJson(['released'=>true]);
        $this->postJson($confirm,compact('challenge','code'))->assertUnprocessable();
        $this->assertDatabaseMissing('alert_subscriptions',['tree_id'=>$tree,'channel'=>'wechat']);
        $this->plus->begin($other);
        $this->scan($this->nonces[2],0);
        $this->plus->reconcile();
        preg_match('/\d{6}/',$this->sent[2]['content'],$match);
        $this->assertTrue($this->plus->confirm($other,$match[0]));
    }

    public function test_unsupported_and_over_limit_requests_are_not_sent(): void
    {
        config(['pushplus.user_token' => '']);
        $this->assertFalse($this->plus->ready());
        Http::assertNothingSent();
        config(['pushplus.user_token' => 'open-fixture', 'pushplus.daily' => 1]);
        $this->assertTrue($this->plus->ready());
        $this->assertSame(str_repeat('b', 32), $this->plus->send([Str::random(32), Str::random(32)], '冬枝', '集体点亮'));
        $this->assertSame(1, substr_count($this->sent[0]['to'], ','));
        $this->expectExceptionMessage('pushplus_rate_limited');
        $this->plus->send([Str::random(32)], '冬枝', '测试');
    }
}
