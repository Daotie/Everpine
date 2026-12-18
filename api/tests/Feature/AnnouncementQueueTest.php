<?php

namespace Tests\Feature;

use App\Services\{AlertEngine, AlertWorker};
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\{Crypt, DB, Http};
use Illuminate\Support\Str;
use Tests\TestCase;

final class AnnouncementQueueTest extends TestCase
{
    use DatabaseTransactions;

    public function test_withdrawal_and_replacement_cancel_pending_announcements_including_retries(): void
    {
        if (DB::connection()->getDriverName()==='sqlite' && DB::connection()->getDatabaseName()===':memory:') {
            $this->artisan('migrate')->assertSuccessful();
        }
        Http::preventStrayRequests();
        Http::fake(['api.resend.com/*'=>Http::sequence()->push([],503)->push(['id'=>'current'])]);
        config(['mail.from.address'=>'notifications@everpine.example.org','app.url'=>'https://everpine.example.org',
            'alerts.external'=>true,'alerts.mail.enabled'=>true,'alerts.mail.brevo'=>null,
            'alerts.mail.resend'=>'local-fixture','pushplus.enabled'=>false]);
        $tree=(string)Str::uuid();
        DB::table('trees')->insert(['id'=>$tree,'owner_hash'=>hash('sha256',Str::random(48)),'share'=>Str::random(32),
            'public_key'=>Str::random(64),'style'=>1,'scene'=>1,'lights'=>0,'created_at'=>now()->utc()]);
        $prefs=AlertEngine::prefs($tree);
        $prefs['types']['system']=['mail'];
        DB::table('alert_preferences')->insert(['tree_id'=>$tree,'options'=>json_encode($prefs)]);
        $sub=DB::table('alert_subscriptions')->insertGetId(['tree_id'=>$tree,'channel'=>'mail','status'=>'active',
            'destination'=>Crypt::encryptString('test@example.org')]);
        $jobs=fn()=>DB::table('alert_jobs')->where('subscription_id',$sub);
        $worker=app(AlertWorker::class);
        $publish=function (string $body) use ($worker) {
            DB::table('site_settings')->updateOrInsert(['key'=>'announcement'],[
                'value'=>json_encode($body),'updated_at'=>now()->utc(),
            ]);
            $worker->schedule();
        };
        $publish('first');
        $this->assertSame(0,$worker->drain());
        $this->assertSame(1,$jobs()->where('status','pending')->where('attempts',1)->count());
        $publish('');
        $jobs()->update(['due'=>time()-1]);
        $this->assertSame(0,$worker->drain());
        $this->assertSame(1,$jobs()->where('status','cancelled')->count());
        Http::assertSentCount(1);

        $publish('second');
        $publish('third');
        $publish('third');
        $this->assertSame(1,$worker->drain());
        $this->assertSame(2,$jobs()->where('status','cancelled')->count());
        $this->assertSame(1,$jobs()->where('status','accepted')->count());
        Http::assertSentCount(2);
    }
}
