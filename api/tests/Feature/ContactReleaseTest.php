<?php

namespace Tests\Feature;

use App\Services\{AlertEngine, AlertWorker, RecoveryGate};
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\{Crypt, DB, Http};
use Illuminate\Support\Str;
use Tests\TestCase;

final class ContactReleaseTest extends TestCase
{
    use DatabaseTransactions;

    private string $address;
    private RecoveryGate $gate;
    private array $codes=[];

    protected function setUp(): void
    {
        parent::setUp();
        $this->address = Str::lower(Str::random(20)).'@example.org';
        config(['alerts.external'=>true,'alerts.mail.enabled'=>true,'alerts.mail.brevo'=>null,
            'alerts.mail.resend'=>'local-fixture','pushplus.enabled'=>false,'cache.default'=>'array']);
        DB::table('alert_limits')->where('channel','mail')->update(['paused'=>false,'minute'=>5,'min_used'=>0,'day_used'=>0]);
        $this->gate=app(RecoveryGate::class);
        Http::preventStrayRequests();
        Http::fake(function (Request $request) {
            $this->assertSame([$this->address], $request['to']);
            $this->assertSame(1,preg_match('/^([1-9]\d{5})$/m',$request['text'],$matches));
            $this->codes[]=$matches[1];
            return Http::response(['id'=>Str::random(24)]);
        });
    }

    private function fixture(): array
    {
        $tree=(string)Str::uuid();
        DB::table('trees')->insert(['id'=>$tree,'owner_hash'=>hash('sha256',Str::random(32)), 'share'=>Str::random(32),
            'public_key'=>Str::random(64),'style'=>1,'scene'=>1,'lights'=>0]);
        $sub=DB::table('alert_subscriptions')->insertGetId(['tree_id'=>$tree, 'channel'=>'mail',
            'destination'=>Crypt::encryptString($this->address),'status'=>'active']);
        $prefs=AlertEngine::prefs($tree);
        $prefs['enabled']=false;
        $prefs['types']['wish']=['mail','inbox','wechat'];
        DB::table('alert_preferences')->insert(['tree_id'=>$tree,'options'=>json_encode($prefs)]);
        return [$tree, $sub];
    }

    private function drain(int $sub, string $kind): int
    {
        $event=DB::table('contact_challenges')->where('subscription_id',$sub)->where('purpose',$kind)->value('event_id');
        $this->assertNotNull($event);
        return app(AlertWorker::class)->drain(contactEvent:(int)$event);
    }

    public function test_private_unsubscribe_is_single_purpose_scoped_and_never_grants_ownership(): void
    {
        [$tree,$sub]=$this->fixture();
        [$other,$otherSub]=$this->fixture();
        $email=$this->address;
        $send='/api/contact-release/mail';
        $confirm='/api/contact-release/confirm';
        $miss=$this->postJson($send,['tree'=>$tree,'email'=>'unbound@example.org'])->assertOk()
            ->assertJsonStructure(['challenge','expiresAt'])->assertDontSee($tree);
        $this->assertDatabaseMissing('contact_challenges',['subscription_id'=>$sub]);
        $result=$this->postJson($send,compact('tree','email'))->assertOk()->assertDontSee($tree)->assertDontSee($email);
        $this->assertSame(array_keys($miss->json()),array_keys($result->json()));
        $challenge=$result->json('challenge');
        $this->postJson($send,compact('tree','email'))->assertOk();
        $this->assertSame(1,DB::table('contact_challenges')->where('subscription_id',$sub)->count());
        $this->assertSame(1,$this->drain($sub, 'release_code'));
        $code=$this->codes[0];
        $this->assertFalse($this->gate->consume($tree,'mail','revision',$challenge,$code,$sub));
        $this->postJson($confirm,['challenge'=>$miss->json('challenge'),'code'=>$code])->assertUnprocessable();
        $this->withToken($challenge)->getJson('/api/mine/'.$tree)->assertForbidden();
        $this->postJson($confirm,compact('challenge','code'))->assertExactJson(['released'=>true]);
        $this->postJson($confirm,compact('challenge','code'))->assertUnprocessable();
        $this->assertDatabaseMissing('alert_subscriptions',['id'=>$sub]);
        $this->assertDatabaseHas('alert_subscriptions',['id'=>$otherSub,'tree_id'=>$other]);
        $this->assertDatabaseHas('trees',['id'=>$tree]);
        $this->assertSame(['inbox','wechat'],AlertEngine::prefs($tree)['types']['wish']);
        $this->assertFalse(AlertEngine::prefs($tree)['enabled']);
    }

    public function test_backup_code_is_bound_to_registration_version_and_original_destination(): void
    {
        [$tree,$sub]=$this->fixture();
        [$other,$otherSub]=$this->fixture();
        $challenge=$this->gate->begin($tree,'mail','one',$sub);
        $this->assertSame(1,$this->drain($sub,'backup_code'));
        $code=$this->codes[0];
        $this->assertFalse($this->gate->release($challenge,$code));
        $this->assertFalse($this->gate->consume($tree,'mail','two',$challenge,$code,$sub));
        $this->assertFalse($this->gate->consume($other,'mail','one',$challenge,$code,$otherSub));
        $this->assertTrue($this->gate->consume($tree,'mail','one',$challenge,$code,$sub));
        $this->assertFalse($this->gate->consume($tree,'mail','one',$challenge,$code,$sub));
        $this->assertDatabaseHas('alert_subscriptions',['id'=>$sub]);
    }

    public function test_no_delivery_after_expiry_and_no_more_than_five_checks(): void
    {
        [$tree,$sub]=$this->fixture();
        $c=$this->gate->begin($tree,'mail','one',$sub);
        $this->assertSame(1,$this->drain($sub,'backup_code'));
        for($i=0;$i<5;$i++) $this->assertFalse($this->gate->consume($tree,'mail','one',$c,'000000',$sub));
        $this->assertFalse($this->gate->consume($tree,'mail','one',$c,$this->codes[0],$sub));
        $this->gate->mail($tree,$this->address);
        DB::table('contact_challenges')->where('subscription_id',$sub)->update(['expires'=>time()-1]);
        $this->assertSame(0,$this->drain($sub,'release_code'));
        Http::assertSentCount(1);
    }
}
