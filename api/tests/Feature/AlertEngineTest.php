<?php

namespace Tests\Feature;

use App\Services\{AlertEngine,AlertMail,AlertWorker};
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\{DB,Http,Crypt};
use Illuminate\Support\Str;
use Tests\TestCase;

final class AlertEngineTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        config(['mail.from.address'=>'notifications@everpine.example.org', 'app.url'=>'https://everpine.example.org']);
        if (DB::connection()->getDriverName()==='sqlite' && DB::connection()->getDatabaseName()===':memory:') {
            $this->artisan('migrate')->assertSuccessful();
        }
    }

    private function tree(): array
    {
        $id=(string)Str::uuid();
        $token=Str::random(48);
        DB::table('trees')->insert(['id'=>$id,'owner_hash'=>hash('sha256',$token),'share'=>Str::random(32),
            'public_key'=>Str::random(64),'style'=>1,'scene'=>1,'lights'=>0,'created_at'=>now()->utc()]);
        return [$id,$token,"/api/mine/$id"];
    }

    public function test_master_switch_preserves_topics_skips_backlog_and_allows_requested_tests(): void
    {
        [$id,$owner,$mine]=$this->tree();
        [$other,$outsider]=$this->tree();
        $pref=AlertEngine::prefs($id);
        $this->assertTrue($pref['enabled']);
        $pref['types']['wish']=['inbox','mail'];
        $pref['frequency']='daily';
        $url="$mine/alerts";
        $this->withToken($owner)->putJson($url,$pref)->assertOk();
        $sub=DB::table('alert_subscriptions')->insertGetId(['tree_id'=>$id,'channel'=>'mail','status'=>'active',
            'destination'=>Crypt::encryptString('test@example.org')]);
        $jobs=fn()=>DB::table('alert_jobs')->where('subscription_id',$sub);
        AlertEngine::record($id,'new_wish','previous');
        $this->assertSame(1,$jobs()->where('status','pending')->count());
        $this->withToken($outsider)->putJson($url,['enabled'=>false])->assertForbidden();
        $this->withToken($owner)->putJson($url,['enabled'=>false])->assertOk()
            ->assertJsonPath('preferences.enabled',false)->assertJsonPath('subscriptions.mail','active');
        $this->assertSame(1,$jobs()->where('status','cancelled')->count());
        $this->putJson($url,$pref)->assertOk()->assertJsonPath('preferences.enabled',false);
        AlertEngine::record($id,'new_wish','muted');
        AlertEngine::record($other,'new_wish','other');
        $this->assertDatabaseHas('tree_notifications',['tree_id'=>$other]);
        $this->assertSame(1,DB::table('tree_notifications')->where('tree_id',$id)->count());
        $this->assertSame(1,$jobs()->count());
        $this->assertTrue(AlertEngine::record($id,'test','test-now',$sub));
        $this->assertSame(1,$jobs()->where('status','pending')->count());
        $this->putJson($url,['enabled'=>true])->assertOk()->assertJsonPath('preferences.enabled',true)
            ->assertJsonPath('preferences.types.wish',['inbox','mail'])->assertJsonPath('preferences.frequency','daily');
        $this->assertFalse(AlertEngine::record($id,'new_wish','muted'));
        AlertEngine::record($id,'new_wish','recovered',occurred:time()-5);
        AlertEngine::record($id,'new_wish','fresh');
        $this->assertSame(2,$jobs()->where('status','pending')->count());
        $this->assertSame(2,DB::table('tree_notifications')->where('tree_id',$id)->count());
    }

    public function test_private_state_is_scoped_and_events_are_idempotent(): void
    {
        [$a,$token,$mine]=$this->tree();
        [$b,$other,$second]=$this->tree();
        $this->withToken($other)->getJson("$mine/alerts")->assertForbidden();
        $this->getJson("$mine/notifications/pulse")->assertForbidden();
        $this->withToken($token)->getJson("$mine/alerts")->assertOk()->assertJsonPath('subscriptions.mail','off')
            ->assertJsonPath('preferences.types.wish',['inbox']);
        $this->assertTrue(AlertEngine::record($a,'new_wish','one'));
        $this->assertFalse(AlertEngine::record($a,'new_wish','one'));
        AlertEngine::record($a,'new_wish','two');
        $this->getJson("$mine/notifications/pulse")->assertJsonPath('unread',2);
        $id=$this->getJson("$mine/notifications")->assertJsonCount(2,'notifications')->json('notifications.0.id');
        $this->postJson("$mine/notifications/read",['id'=>$id])->assertOk();
        $this->getJson("$mine/notifications")->assertJsonPath('unread',1);
        $this->withToken($other)->getJson("$second/notifications")->assertJsonPath('unread',0);
        $this->withToken($token)->postJson("$mine/notifications/read")->assertOk();
        $this->getJson("$mine/notifications")->assertJsonPath('unread',0);
        $this->getJson('/api/ops/notifications')->assertUnauthorized();
    }

    public function test_inbox_cursor_is_stable_scoped_and_includes_old_unread(): void
    {
        [$tree,$token,$mine]=$this->tree();
        [$other]=$this->tree();
        $rows=[];
        foreach (range(1,57) as $n) $rows[]=['id'=>(string)Str::uuid(),'tree_id'=>$tree,
            'created_at'=>'2026-01-02 10:00:00','read'=>true,'title'=>'fixture','type'=>'system'];
        $rows[56]['read']=false;
        $rows[56]['created_at']='2026-01-01 10:00:00';
        DB::table('tree_notifications')->insert($rows);
        AlertEngine::record($other,'new_wish','other');
        $otherNote=DB::table('tree_notifications')->where('tree_id',$other)->value('id');
        $page=$this->withToken($token)->getJson("$mine/notifications")->assertOk()
            ->assertJsonCount(50,'notifications')->assertJsonPath('unread',1)->json();
        $next=$this->getJson("$mine/notifications?before=".$page['next'])->assertOk()
            ->assertJsonCount(7,'notifications')->assertJsonPath('next',null)->json();
        $this->assertCount(57,array_unique(array_column([...$page['notifications'],...$next['notifications']],'id')));
        $this->getJson("$mine/notifications?unread=1")->assertJsonCount(1,'notifications')
            ->assertJsonPath('notifications.0.id',$rows[56]['id']);
        $this->getJson("$mine/notifications?before=".$otherNote)->assertNotFound();
    }

    public function test_confirmation_fast_path_is_scoped_and_resending_invalidates_old_code(): void
    {
        [$tree,$token,$mine]=$this->tree();
        [$another,$other,$second]=$this->tree();
        Http::preventStrayRequests();
        config(['alerts.external'=>true,'alerts.mail.enabled'=>true,'alerts.mail.brevo'=>null,
            'alerts.mail.resend'=>'local-fixture','pushplus.enabled'=>false]);
        Http::fake(['api.resend.com/*'=>Http::sequence()->push(['message'=>'sensitive response'],503)->push(['id'=>'ref-private'])]);
        $this->withToken($other)->postJson("$second/alerts/mail",['email'=>'elsewhere@example.org'])->assertOk();
        $this->withToken($token)->postJson("$mine/alerts/mail",['email'=>'own@example.org'])->assertOk()
            ->assertJsonPath('mailConfirmation.state','queued')->assertDontSee('own@example.org');
        $subscription=fn()=>DB::table('alert_subscriptions')->where('tree_id',$tree);
        $id=$subscription()->value('id');
        $oldCode=Crypt::decryptString(DB::table('alert_jobs')->where('subscription_id',$id)->value('payload'));
        $worker=app(AlertWorker::class);
        $this->assertSame(0,$worker->drain($id));
        $this->getJson("$mine/alerts")->assertJsonPath('mailConfirmation.state','retrying')->assertDontSee('sensitive response');
        $this->postJson("$mine/alerts/mail",['resend'=>true])->assertTooManyRequests();
        $this->assertSame($id,$subscription()->value('id'));
        $this->withToken($other)->getJson("$mine/alerts")->assertForbidden();
        $this->postJson("$mine/alerts/mail",['resend'=>true])->assertForbidden();
        $this->getJson("$second/alerts")->assertJsonPath('mailConfirmation.state','queued');
        $subscription()->update(['expires'=>time()+530]);
        $this->withToken($token)->postJson("$mine/alerts/mail",['resend'=>true])->assertOk()
            ->assertJsonPath('mailConfirmation.state','queued');
        $new=$subscription()->value('id');
        $this->assertNotSame($id,$new);
        $this->assertDatabaseMissing('alert_jobs',['subscription_id'=>$id]);
        $code=Crypt::decryptString(DB::table('alert_jobs')->where('subscription_id',$new)->value('payload'));
        $this->assertSame(0,$worker->drain($id));
        $this->assertSame(1,$worker->drain($new));
        $this->assertSame(0,$worker->drain($new));
        Http::assertSentCount(2);
        Http::assertNotSent(fn($req)=>$req['to']!==['own@example.org']);
        $this->getJson("$mine/alerts")->assertJsonPath('mailConfirmation.state','accepted')->assertDontSee('ref-private')
            ->assertDontSee('own@example.org');
        $this->postJson("$mine/alerts/mail/confirm",['code'=>$oldCode])->assertUnprocessable();
        $this->postJson("$mine/alerts/mail/confirm",compact('code'))->assertOk()
            ->assertJsonPath('subscriptions.mail','active')->assertJsonPath('mailConfirmation',null);
    }

    public function test_confirmation_does_not_send_after_expiry_or_bypass_limits(): void
    {
        [$tree,$token,$mine]=$this->tree();
        Http::preventStrayRequests();
        config(['alerts.external'=>true,'alerts.mail.enabled'=>true,'alerts.mail.brevo'=>null,
            'alerts.mail.resend'=>'local-fixture','pushplus.enabled'=>false]);
        Http::fake(['api.resend.com/*'=>Http::response([],403)]);
        $this->withToken($token)->postJson("$mine/alerts/mail",['email'=>'unconfirmed@example.org'])->assertOk();
        $subscription=DB::table('alert_subscriptions')->where('tree_id',$tree);
        $id=$subscription->value('id');
        $worker=app(AlertWorker::class);
        DB::table('alert_limits')->where('channel','mail')->update(['minute'=>0]);
        $this->assertSame(0,$worker->drain($id));
        Http::assertNothingSent();
        DB::table('alert_limits')->where('channel','mail')->update(['minute'=>5]);
        DB::table('alert_jobs')->where('subscription_id',$id)->update(['due'=>time()]);
        $this->assertSame(0,$worker->drain($id));
        $this->getJson("$mine/alerts")->assertJsonPath('mailConfirmation.state','failed');
        $subscription->update(['expires'=>time()-1]);
        $this->getJson("$mine/alerts")->assertJsonPath('mailConfirmation.state','expired')->assertJsonPath('subscriptions.mail','off');
        $this->postJson("$mine/alerts/mail",['resend'=>true])->assertConflict();
        $worker->schedule();
        $this->assertDatabaseMissing('alert_subscriptions',['id'=>$id]);
        $this->assertDatabaseMissing('alert_jobs',['subscription_id'=>$id]);
        Http::assertSentCount(1);
    }

    public function test_confirm_retry_combine_and_authenticated_bounce(): void
    {
        [$tree,$token,$mine]=$this->tree();
        Http::preventStrayRequests();
        config(['alerts.external'=>true,'alerts.mail.enabled'=>true,'alerts.mail.brevo'=>null,
            'alerts.mail.resend'=>'local-fixture','alerts.mail.webhook'=>'local-hook','pushplus.enabled'=>false]);
        Http::fake(['api.resend.com/*'=>Http::sequence()->push(['id'=>'verify'])->push([],503)->push(['id'=>'letters'])]);
        $this->withToken($token)->postJson("$mine/alerts/mail",['email'=>'tree@example.org'])->assertOk()
            ->assertJsonPath('subscriptions.mail','pending')->assertDontSee('tree@example.org');
        $sub=DB::table('alert_subscriptions')->where('tree_id',$tree)->first();
        $this->assertNotSame('tree@example.org',$sub->destination);
        $jobs=fn()=>DB::table('alert_jobs')->where('subscription_id',$sub->id);
        $code=Crypt::decryptString($jobs()->value('payload'));
        $worker=app(AlertWorker::class);
        $this->assertSame(1,$worker->drain());
        $this->postJson("$mine/alerts/mail/confirm",['code'=>'000000'])->assertUnprocessable();
        $this->postJson("$mine/alerts/mail/confirm",compact('code'))->assertOk()->assertJsonPath('subscriptions.mail','active');
        $p=AlertEngine::prefs($tree);
        $p['types']['wish'][]='mail';
        $this->putJson("$mine/alerts",$p)->assertOk();
        foreach (['x','y'] as $source) AlertEngine::record($tree,'new_wish',$source);
        $this->assertSame(0,$worker->drain());
        $this->assertSame(2,$jobs()->where('status','pending')->where('attempts',1)->count());
        $jobs()->where('status','pending')->update(['due'=>time()-1]);
        $this->assertSame(1,$worker->drain());
        $this->assertSame(2,$jobs()->where('status','accepted')->count());
        Http::assertSentCount(3);
        $data=['message-id'=>'letters','event'=>'hard_bounce'];
        $this->postJson('/api/webhooks/mail/brevo',$data)->assertForbidden();
        $this->withToken('local-hook')->postJson('/api/webhooks/mail/brevo',$data)->assertOk();
        $this->assertDatabaseHas('alert_subscriptions',['id'=>$sub->id,'status'=>'bounced','destination'=>null]);
        $this->withToken($token)->deleteJson("$mine/alerts/mail")->assertOk();
        $this->assertSame(0,$jobs()->count());
        $this->assertSame(['inbox'],AlertEngine::prefs($tree)['types']['wish']);
    }

    public function test_resend_callbacks_require_the_signed_body_and_isolate_recipients(): void
    {
        $key=random_bytes(32);
        config(['alerts.external'=>true,'alerts.mail.enabled'=>true,'alerts.mail.brevo'=>null,
            'alerts.mail.resend'=>'local-fixture','alerts.mail.resend_webhook'=>'whsec_'.base64_encode($key)]);
        $subs=[];
        foreach (['one','two'] as $label) {
            [$tree,$owner,$mine]=$this->tree();
            $this->withToken($owner)->postJson("$mine/alerts/mail",['email'=>$label.'@example.org'])->assertOk();
            $subs[$label]=DB::table('alert_subscriptions')->where('tree_id',$tree)->value('id');
            DB::table('alert_jobs')->where('subscription_id',$subs[$label])->update(['provider_id'=>$label,'status'=>'accepted']);
        }
        $hook=function ($event,$ref,$offset=0,$tamper=false,$query='',$from='notifications@everpine.example.org') use ($key) {
            $body=json_encode(['type'=>$event,'data'=>['email_id'=>$ref,'from'=>$from]]);
            $id='msg_fixture'; $at=(string)(time()+$offset);
            $sig=base64_encode(hash_hmac('sha256',"$id.$at.$body",$key,true));
            return $this->call('POST','/api/webhooks/mail/resend'.$query,[],[],[],[
                'CONTENT_TYPE'=>'application/json','HTTP_ACCEPT'=>'application/json','HTTP_SVIX_ID'=>$id,
                'HTTP_SVIX_TIMESTAMP'=>$at,'HTTP_SVIX_SIGNATURE'=>'v1,invalid v1,'.$sig,
            ],$tamper?$body.' ':$body);
        };
        $hook('email.bounced','one',-301)->assertForbidden();
        $hook('email.bounced','one',0,true)->assertForbidden();
        foreach ([null,[], 'notifications@email.example.org','notifications@everpine.example.org.example.org',
            'notifications@everpine.example.org <other@example.org>', 'a@example.org, <notifications@everpine.example.org>'] as $other) {
            $hook('email.bounced','one',0,false,'?data[from]=notifications@everpine.example.org',$other)->assertExactJson(['ok'=>true]);
        }
        $this->assertDatabaseHas('alert_jobs',['provider_id'=>'one','status'=>'accepted']);
        $this->assertDatabaseHas('alert_subscriptions',['id'=>$subs['one'],'status'=>'pending']);
        $hook('email.delivered','one',0,false,'','Everpine 冬枝 <notifications@everpine.example.org>')->assertOk();
        $this->assertDatabaseHas('alert_jobs',['provider_id'=>'one','status'=>'delivered']);
        $hook('email.bounced',null,0,false,'?data[email_id]=two')->assertUnprocessable();
        $hook('email.complained','one')->assertOk();
        $hook('email.complained','one')->assertOk();
        $hook('email.delivered','one')->assertOk();
        $this->assertDatabaseHas('alert_subscriptions',['id'=>$subs['one'],'status'=>'bounced','destination'=>null,'challenge'=>null]);
        $this->assertDatabaseHas('alert_jobs',['provider_id'=>'one','status'=>'bounced','payload'=>null]);
        $this->assertDatabaseHas('alert_subscriptions',['id'=>$subs['two'],'status'=>'pending']);
        $hook('email.failed','two')->assertOk();
        $this->assertDatabaseHas('alert_jobs',['provider_id'=>'two','status'=>'failed']);
        $hook('email.suppressed','two')->assertOk();
        $this->assertDatabaseHas('alert_subscriptions',['id'=>$subs['two'],'status'=>'bounced']);
    }

    public function test_quiet_hours_budget_and_scheduled_deduplication(): void
    {
        $time=strtotime('2026-12-24 23:00:00 +0800');
        $this->assertSame($time+9*3600,AlertEngine::afterQuiet(['quietStart'=>'22:00','quietEnd'=>'08:00'],$time));
        $w=app(AlertWorker::class);
        DB::table('alert_limits')->where('channel','mail')->update(['day_used'=>0,'min_used'=>0,'spent'=>0,'budget'=>2,'unit_cost'=>2]);
        $this->assertTrue($w->reserve('mail',time()));
        $this->assertFalse($w->reserve('mail',time()));
        // This fixture represents a tree created three days ago, before the first scheduler tick.
        DB::table('alert_cursors')->where('name','soon')->delete();
        [$id]=$this->tree();
        DB::table('trees')->where('id',$id)->update(['created_at'=>now()->utc()->subDays(3),'opens_at'=>now()->utc()->addMinutes(59)]);
        $w->schedule();
        $w->schedule();
        $this->assertSame(1,DB::table('alert_events')->where('tree_id',$id)->where('kind','soon')->count());
        foreach (['new_wish','reply_received','unlocked','soon','capsule'] as $kind) {
            [, $plain,$html]=AlertMail::render($kind,null,1,time());
            $this->assertStringContainsString('https://everpine.example.org/#notifications',$plain);
            $this->assertStringNotContainsString('<img',$html);
        }
    }
}
