<?php

namespace Tests\Feature;

use App\Services\AlertEngine;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

final class OwnerTransferTest extends TestCase
{
    use DatabaseTransactions;

    public function test_transfer_notice_requires_original_owner_and_does_not_change_permissions_or_release_time(): void
    {
        if (DB::connection()->getDriverName() === 'sqlite' && DB::connection()->getDatabaseName() === ':memory:') {
            $this->artisan('migrate')->assertSuccessful();
        }
        $tree = (string) Str::uuid();
        $owner = bin2hex(random_bytes(32));
        $reader = bin2hex(random_bytes(32));
        $other = bin2hex(random_bytes(32));
        $root = "/api/mine/{$tree}";
        $transfer = "{$root}/devices/transfer";
        DB::table('trees')->insert([
            'id' => $tree, 'owner_hash' => hash('sha256', $owner), 'share' => Str::random(32),
            'public_key' => Str::random(64), 'style' => 1, 'scene' => 1, 'lights' => 0,
            'created_at' => now()->utc(), 'opens_at' => now()->utc()->addDay(),
        ]);
        $before = DB::table('trees')->where('id', $tree)->first(['owner_hash', 'public_key', 'opens_at']);
        $notice = DB::table('tree_notifications')->where('tree_id', $tree)->where('type', 'owner_transfer');
        $this->postJson($transfer)->assertForbidden();
        $this->withToken($other)->postJson($transfer)->assertForbidden();
        $id = $this->withToken($owner)->postJson($root.'/devices', [
            'name' => '阅读设备', 'hash' => hash('sha256', $reader),
        ])->assertOk()->json('id');
        $this->withToken($reader)->postJson($transfer)->assertForbidden();
        $this->assertSame(0, $notice->count());

        $this->withToken($owner)->postJson($transfer)->assertOk()->assertExactJson(['ok' => true]);
        $this->assertSame(1, $notice->count());
        $row = $notice->first();
        [$topic, $title, $summary] = AlertEngine::MESSAGES['owner_transfer'];
        $this->assertSame('security', $topic);
        $this->assertSame($title, $row->title);
        $this->assertSame($summary, $row->summary);
        $this->assertFalse((bool) $row->read);
        $this->assertEquals($before, DB::table('trees')->where('id', $tree)->first(['owner_hash', 'public_key', 'opens_at']));
        $this->getJson($root.'/devices')->assertOk()->assertJsonCount(1, 'devices')->assertJsonPath('devices.0.id', $id);
        $this->withToken($reader)->getJson($root)->assertOk()->assertJsonPath('deviceAccess.id', $id);
        $this->getJson($root.'/cloud')->assertForbidden();
        $this->getJson($root.'/alerts')->assertForbidden();
    }
}
