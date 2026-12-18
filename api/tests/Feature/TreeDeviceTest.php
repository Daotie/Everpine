<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

final class TreeDeviceTest extends TestCase
{
    use DatabaseTransactions;

    public function test_delegation_is_tree_scoped_read_only_time_gated_and_revocable(): void
    {
        if (DB::connection()->getDriverName()==='sqlite' && DB::connection()->getDatabaseName()===':memory:') {
            $this->artisan('migrate')->assertSuccessful();
        }
        $tree=(string)Str::uuid();
        $other=(string)Str::uuid();
        $owner=bin2hex(random_bytes(32));
        $device=bin2hex(random_bytes(32));
        $root="/api/mine/$tree";
        foreach ([$tree,$other] as $id) {
            DB::table('trees')->insert(['id'=>$id,'owner_hash'=>hash('sha256',$owner),'share'=>Str::random(32),
                'public_key'=>Str::random(64),'style'=>1,'scene'=>1,'lights'=>0,'created_at'=>now()->utc(),
                'opens_at'=>now()->utc()->addDay()]);
        }
        $issue=['name'=>'阅读设备','hash'=>hash('sha256',$device)];
        $id=$this->withToken($owner)->postJson("$root/devices",$issue)->assertOk()->json('id');
        $this->getJson("$root/devices")->assertJsonCount(1,'devices')->assertDontSee($issue['hash']);
        $this->withToken($device)->getJson($root)->assertOk()->assertJsonPath('deviceAccess.id',$id)
            ->assertJsonMissingPath('share')->assertJsonMissingPath('villageMemories')->assertJsonMissingPath('inheritedFrom');
        $this->getJson("/api/mine/$other")->assertForbidden();
        $this->getJson("$root/cloud")->assertForbidden();
        $this->getJson("$root/alerts")->assertForbidden();
        $this->postJson("$root/devices",$issue)->assertForbidden();
        $this->deleteJson("$root/devices/$id")->assertForbidden();
        $this->deleteJson($root)->assertForbidden();
        $this->getJson("$root/notifications/pulse")->assertOk();
        $this->getJson("$root/notifications")->assertOk()->assertJsonPath('notifications.0.type','device_added');
        $this->postJson("$root/notifications/read",[])->assertOk();
        $this->withToken($owner)->deleteJson("/api/mine/$other/devices/$id")->assertNotFound();
        $this->withToken($owner)->deleteJson("$root/devices/$id")->assertOk();
        $this->withToken($device)->getJson($root)->assertForbidden();
        $this->getJson("$root/notifications")->assertForbidden();
        $this->withToken($owner)->postJson("$root/devices",$issue)->assertOk();
        DB::table('tree_devices')->where('tree_id',$tree)->update(['expires'=>time()-1]);
        $this->withToken($device)->getJson($root)->assertForbidden();
        $this->withToken($owner)->getJson($root)->assertOk()->assertJsonMissingPath('deviceAccess');
    }
}
