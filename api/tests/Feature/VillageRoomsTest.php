<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

final class VillageRoomsTest extends TestCase
{
    use DatabaseTransactions;

    public function test_private_rooms_use_independent_grids_and_reject_invalid_groups(): void
    {
        $tree = (string) Str::uuid();
        $token = Str::random(48);
        DB::table('trees')->insert([
            'id'=>$tree, 'owner_hash'=>hash('sha256',$token), 'share'=>Str::random(32),
            'public_key'=>Str::random(64), 'style'=>1, 'scene'=>1, 'lights'=>0,
            'created_at'=>now()->utc(), 'nickname'=>'小雪', 'visibility'=>'public',
        ]);
        $slug = $this->withToken($token)->postJson('/api/villages',[
            'creatorTreeId'=>$tree, 'name'=>'雪湾','visibility'=>'public',
        ])->assertOk()->json('village.slug');
        $url = "/api/villages/$slug/homes/0";
        $data = Arr::only($this->getJson($url)->assertOk()->json(), ['version','look']);
        $chair = ['kind'=>'chair','x'=>2,'z'=>2,'r'=>0];
        $group = ['bundle'=>(string) Str::uuid(),'zone'=>'balcony','finish'=>3,'tint'=>6];
        $data['privacy'] = 'private';
        $data['rooms'] = ['upper'=>['paper'=>1,'floor'=>7,'light'=>3]];
        $data['items'] = [
            ['id'=>'old'] + $chair,
            ['id'=>'b'] + $group + $chair,
            ['id'=>'c','x'=>3] + $group + $chair,
        ];
        $this->putJson($url,$data)->assertOk()->assertJsonPath('version',1);
        $this->getJson($url)->assertOk()->assertJsonPath('items.1.bundle',$group['bundle'])
            ->assertJsonPath('items.1.finish',3)->assertJsonPath('rooms.upper.floor',7);
        $data['version']++;
        $this->putJson($url, Arr::except($data, 'rooms'))->assertConflict();
        foreach ([
            ['x'=>2], ['zone'=>'upper'], ['zone'=>'roof'], ['z'=>6], ['z'=>1],
            ['tint'=>8], ['finish'=>-1], ['finish'=>'1'], ['bundle'=>'invalid'], ['selected'=>true],
        ] as $invalid) {
            $bad = $data;
            $bad['items'][2] = $invalid + $bad['items'][2];
            $this->putJson($url,$bad)->assertUnprocessable();
        }
        $data['rooms']['upper']['light'] = 8;
        $this->putJson($url,$data)->assertUnprocessable();
        $this->withToken('visitor')->getJson($url)->assertForbidden();
    }
}
