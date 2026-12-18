<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class DevicePairTest extends TestCase
{
    use DatabaseTransactions;

    private function room(): array
    {
        $fresh = static fn () => bin2hex(random_bytes(32));
        $invite = $fresh();
        $room = hash('sha256',$invite);
        $read = ['room'=>$room,'proof'=>$fresh()];
        $write = ['room'=>$room,'proof'=>$fresh()];
        $join = ['invite'=>$invite,'writerHash'=>hash('sha256',$write['proof']),'offer'=>str_repeat('A',87).'.'.$fresh()];
        $this->postJson('/api/pair/create',['room'=>$room,'readerHash'=>hash('sha256',$read['proof'])])
            ->assertOk()->assertExactJson(['seconds'=>180]);
        return [$read,$write,$join];
    }

    public function test_both_confirmations_then_single_use_and_relay_erasure(): void
    {
        [$read,$write,$join]=$this->room();
        $approval=['confirmation'=>bin2hex(random_bytes(32))];
        $packet=['packet'=>str_repeat('a',16).'.'.str_repeat('b',456)];
        $this->postJson('/api/pair/check',$read)->assertExactJson(['offer'=>null]);
        $this->postJson('/api/pair/check',$write)->assertStatus(410);
        $this->postJson('/api/pair/confirm',$read+$approval)->assertConflict();
        $this->postJson('/api/pair/join',$join)->assertOk();
        $this->postJson('/api/pair/join',$join)->assertConflict();
        $this->postJson('/api/pair/check',$read)->assertExactJson(['offer'=>$join['offer']]);
        $this->postJson('/api/pair/publish',$write+$packet)->assertConflict();
        $this->postJson('/api/pair/confirm',$write+$approval)->assertConflict();
        $this->postJson('/api/pair/confirm',$read+$approval)->assertOk();
        $this->postJson('/api/pair/confirm',$read+$approval)->assertConflict();
        $this->postJson('/api/pair/check',$write)->assertExactJson($approval);
        $this->postJson('/api/pair/publish',$read+$packet)->assertConflict();
        $this->postJson('/api/pair/publish',$write+$packet)->assertOk();
        $this->postJson('/api/pair/publish',$write+$packet)->assertConflict();
        $this->postJson('/api/pair/check',$write)->assertExactJson($approval);
        $this->postJson('/api/pair/check',$read)->assertExactJson($packet);
        $this->postJson('/api/pair/check',$read)->assertStatus(410);
        $this->assertDatabaseMissing('device_pairings',['room'=>$read['room']]);
    }

    public function test_different_rooms_isolated_cancel_and_server_expiry(): void
    {
        [$r1,$w1,$j1]=$this->room();
        [$r2,$w2,$j2]=$this->room();
        $this->postJson('/api/pair/join',$j1)->assertOk();
        $this->postJson('/api/pair/join',$j2)->assertOk();
        $this->postJson('/api/pair/check',['room'=>$r1['room'],'proof'=>$r2['proof']])->assertStatus(410);
        $this->postJson('/api/pair/cancel',['room'=>$r1['room'],'proof'=>$w2['proof']])->assertStatus(410);
        $this->postJson('/api/pair/cancel',$w1)->assertOk();
        $this->postJson('/api/pair/check',$r1)->assertStatus(410);
        $this->postJson('/api/pair/check',$r2)->assertOk();
        DB::table('device_pairings')->where('room',$r2['room'])->update(['expires'=>time()-1]);
        $this->postJson('/api/pair/check',$r2)->assertStatus(410);
        $this->postJson('/api/pair/check',$w2)->assertStatus(410);
        $this->postJson('/api/pair/join',$j2)->assertStatus(410);
        $this->room();
        $this->assertDatabaseMissing('device_pairings',['room'=>$r2['room']]);
    }
}
