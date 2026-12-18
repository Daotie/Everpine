<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\{DB, Crypt};
use Illuminate\Support\Str;
use Tests\TestCase;

final class CloudBackupTest extends TestCase
{
    use DatabaseTransactions;

    private string $tree;
    private string $mine;
    private string $token;

    protected function setUp(): void
    {
        parent::setUp();
        if (DB::connection()->getDriverName() === 'sqlite' && DB::connection()->getDatabaseName() === ':memory:') {
            $this->artisan('migrate')->assertSuccessful();
        }
        $this->tree = (string)Str::uuid();
        $this->token = bin2hex(random_bytes(32));
        $this->mine = '/api/mine/'.$this->tree.'/cloud';
        DB::table('trees')->insert(['id'=>$this->tree,'owner_hash'=>hash('sha256',$this->token),
            'share'=>Str::random(32),'public_key'=>Str::random(64),'style'=>1,'scene'=>1,'lights'=>0,'created_at'=>now()->utc()]);
    }

    private function slot(?string $gate=null, string $kind='code'): array
    {
        $locator = bin2hex(random_bytes(32));
        $box = ['kind'=>$kind,'locatorHash'=>hash('sha256',$locator),'revision'=>bin2hex(random_bytes(16)),
            'envelope'=>rtrim(strtr(base64_encode(random_bytes(412)),'+/','-_'),'='),'gate'=>$gate,'previous'=>null];
        return [$box,['kind'=>$kind,'locator'=>$locator]];
    }

    public function test_wrong_owner_and_invalid_envelopes_are_rejected(): void
    {
        [$box,$lookup] = $this->slot();
        $this->withToken('other')->putJson($this->mine,$box)->assertForbidden();
        $this->getJson($this->mine)->assertForbidden();
        $this->withToken($this->token)->putJson($this->mine,['secret'=>'not-accepted']+$box)->assertStatus(422);
        $this->putJson($this->mine,['envelope'=>'invalid']+$box)->assertStatus(422);
        $this->assertDatabaseMissing('cloud_backups',['tree_id'=>$this->tree]);
    }

    public function test_private_envelopes_replace_atomically_and_can_be_removed_independently(): void
    {
        [$box,$lookup] = $this->slot();
        [$passkey,$prf] = $this->slot(null,'passkey');
        $this->withToken($this->token);
        $this->putJson($this->mine,$box)->assertOk()->assertJsonCount(1,'backups')
            ->assertDontSee($box['envelope'])->assertDontSee($box['locatorHash']);
        $this->putJson($this->mine,$passkey)->assertOk()->assertJsonCount(2,'backups');
        $this->putJson($this->mine,$box)->assertStatus(409);
        $this->withToken('other')->deleteJson($this->mine,['kind'=>'code','revision'=>$box['revision']])->assertForbidden();
        $this->postJson('/api/cloud/recover',['locator'=>$box['locatorHash']]+$lookup)->assertNotFound();
        $this->postJson('/api/cloud/recover',$lookup)->assertOk()
            ->assertExactJson(['revision'=>$box['revision'],'envelope'=>$box['envelope'],'gate'=>null]);
        [$next,$proof] = $this->slot();
        $this->withToken($this->token)->putJson($this->mine,['previous'=>$box['revision']]+$next)->assertOk();
        $this->postJson('/api/cloud/recover',$lookup)->assertNotFound();
        $this->postJson('/api/cloud/recover',$proof)->assertOk();
        $this->deleteJson($this->mine,['kind'=>'code','revision'=>$box['revision']])->assertStatus(409);
        $this->deleteJson($this->mine,['kind'=>'code','revision'=>$next['revision']])->assertOk()->assertJsonCount(1,'backups');
        $this->postJson('/api/cloud/recover',$proof)->assertNotFound();
        $this->postJson('/api/cloud/recover',$prf)->assertOk();
        DB::table('trees')->where('id',$this->tree)->delete();
        $this->assertDatabaseMissing('cloud_backups',['tree_id'=>$this->tree]);
    }

    public function test_otp_is_bound_to_the_original_subscription_and_cannot_recover_by_itself(): void
    {
        config(['alerts.external'=>true,'alerts.mail.enabled'=>true,'alerts.mail.resend'=>'test']);
        [$box,$lookup] = $this->slot('mail');
        $this->withToken($this->token)->putJson($this->mine,$box)->assertStatus(409);
        $sub = ['channel'=>'mail','tree_id'=>$this->tree,'destination'=>Crypt::encryptString(Str::random(14).'@example.org'),'status'=>'active'];
        $id = DB::table('alert_subscriptions')->insertGetId($sub);
        $this->putJson($this->mine,$box)->assertOk()->assertJsonPath('backups.0.available',true);
        $challenge = $this->postJson('/api/cloud/recover',$lookup)->assertOk()->assertDontSee($box['envelope'])->json('challenge');
        $code = Crypt::decryptString(DB::table('alert_jobs')->where('subscription_id',$id)->whereNotNull('payload')->value('payload'));
        $this->postJson('/api/cloud/recover',compact('challenge','code'))->assertStatus(422);
        $this->postJson('/api/cloud/recover',['challenge'=>$challenge,'code'=>'000000']+$lookup)->assertStatus(422);
        $this->postJson('/api/cloud/recover',compact('challenge','code')+$lookup)->assertOk()->assertJsonPath('envelope',$box['envelope']);
        $this->postJson('/api/cloud/recover',compact('challenge','code')+$lookup)->assertStatus(422);
        DB::table('alert_subscriptions')->where('id',$id)->delete();
        DB::table('alert_subscriptions')->insert($sub);
        $this->getJson($this->mine)->assertOk()->assertJsonPath('backups.0.available',false);
        $this->postJson('/api/cloud/recover',$lookup)->assertStatus(409)->assertDontSee($box['envelope']);
    }
}
