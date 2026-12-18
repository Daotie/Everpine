<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

final class PilotCheckTest extends TestCase
{
    use DatabaseTransactions;

    public function test_pilot_is_read_only_and_requires_unique_match_at_local_second(): void
    {
        if (DB::connection()->getDriverName()==='sqlite' && DB::connection()->getDatabaseName()===':memory:') {
            $this->artisan('migrate')->assertSuccessful();
        }
        $id = (string) Str::uuid();
        $row = ['id'=>$id, 'nickname'=>'测试候选', 'created_at'=>'2026-11-15 05:09:10',
            'owner_hash'=>hash('sha256', Str::random(60)), 'share'=>Str::random(32),
            'public_key'=>Str::random(64),'style'=>1,'scene'=>1,'lights'=>0];
        DB::table('trees')->insert($row);
        $item = ['nickname'=>$row['nickname'], 'prefix'=>substr($id,0,8), 'localTime'=>'2026-11-15 13:09:10'];
        $file = tempnam(sys_get_temp_dir(), 'ep-pilot');
        $check = function ($items) use ($file) {
            file_put_contents($file, json_encode($items));
            return $this->artisan('everpine:check-pilot', compact('file'));
        };
        try {
            $check([$item])->expectsOutput('PUSHPLUS_PILOT_TREES='.$id)->assertSuccessful();
            $items = [$item];
            $ids = [$id];
            for ($n = 2; $n <= 3; ++$n) {
                $next = (string) Str::uuid();
                DB::table('trees')->insert([
                    'id'=>$next,'nickname'=>'测试候选'.$n,'share'=>Str::random(32),
                    'owner_hash'=>hash('sha256',Str::random(60)),
                ] + $row);
                $items[] = ['nickname'=>'测试候选'.$n,'prefix'=>substr($next,0,8)] + $item;
                $ids[] = $next;
                $check($items)->expectsOutput('PUSHPLUS_PILOT_TREES='.implode(',', $ids))->assertSuccessful();
            }
            $check([])->assertExitCode(2);
            $check([...$items, $item])->assertExitCode(2);
            $this->assertSame(0, DB::table('alert_subscriptions')->whereIn('tree_id', $ids)->count());
            $check([$item, $item])->assertFailed();
            $check([['nickname'=>'其他人']+$item])->assertFailed();
            $check([['localTime'=>'2026-11-15 05:09:10']+$item])->assertFailed();
            $row['id'] = $item['prefix'].substr((string)Str::uuid(),8);
            $row['share'] = Str::random(32);
            $row['owner_hash'] = hash('sha256',Str::random(60));
            DB::table('trees')->insert($row);
            $check([$item])->assertFailed();
            $this->assertDatabaseMissing('alert_subscriptions',['tree_id'=>$id]);
        } finally {
            unlink($file);
        }
    }
}
