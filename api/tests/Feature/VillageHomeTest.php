<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

final class VillageHomeTest extends TestCase
{
    use DatabaseTransactions;

    private function tree(string $nickname): array
    {
        $id = (string) Str::uuid();
        $token = Str::random(48);
        DB::table('trees')->insert([
            'id'=>$id, 'owner_hash'=>hash('sha256',$token), 'share'=>Str::random(32),
            'public_key'=>Str::random(64), 'style'=>1, 'scene'=>1, 'lights'=>0,
            'created_at'=>now()->utc(), 'nickname'=>$nickname, 'visibility'=>'public',
        ]);
        return [$id,$token];
    }

    private function village(string $visibility = 'public'): array
    {
        [$tree,$a] = $this->tree('雪松');
        [$id,$b] = $this->tree('白桦');
        $village = $this->withToken($a)->postJson('/api/villages',[
            'creatorTreeId'=>$tree, 'name'=>'雪湾','visibility'=>$visibility,
        ])->assertOk()->assertJsonPath('mySlot',0)->assertJsonPath('village.plotCount',1)->json('village');
        $root = '/api/villages/'.$village['slug'];
        $this->withToken($b)->postJson($root.'/join',[
            'treeId'=>$id,'inviteCode'=>$village['inviteCode'],
        ])->assertOk()->assertJsonPath('slot',1);
        return [$root,$a,$b,$id,$village['inviteCode']];
    }

    public function test_starter_homes_are_valid_for_creation_approval_and_normal_join(): void
    {
        [$owner,$key] = $this->tree('南星');
        $slug = $this->withToken($key)->postJson('/api/villages',[
            'creatorTreeId'=>$owner,'name'=>'迎雪','visibility'=>'approval','homeStyle'=>'mist',
        ])->assertOk()->assertJsonPath('trees.0.houseType','mist')->json('village.slug');
        $url = '/api/villages/'.$slug;
        $this->getJson("$url/homes/0")->assertOk()->assertJsonPath('look.floor',7)->assertJsonPath('privacy','members');
        $this->withoutToken()->getJson("$url/homes/0")->assertForbidden();
        [$id,$b] = $this->tree('北星');
        $this->withToken($b)->postJson("$url/join",['treeId'=>$id,'homeStyle'=>'invalid'])->assertUnprocessable();
        $this->postJson("$url/join",['treeId'=>$id,'homeStyle'=>'harbor'])->assertOk()->assertJsonPath('status','pending');
        $this->getJson("$url/homes/1")->assertNotFound();
        $member = $this->withToken($key)->getJson($url)->assertOk()->assertJsonCount(1,'trees')->json('pendingMembers.0.memberId');
        $this->postJson("$url/members/$member",['action'=>'approve'])->assertOk();
        $this->withToken($b)->getJson("$url/homes/1")->assertOk()->assertJsonPath('look.floor',5)->assertJsonPath('privacy','members');
        $this->getJson("$url/homes/0")->assertOk()->assertJsonPath('mine',false);
        $this->getJson($url)->assertOk()->assertJsonPath('trees.1.houseType','harbor');
        [$public] = $this->village();
        foreach (['hazel'=>'bear','dawn'=>'piano','berry'=>'easel','harbor'=>'telescope','mist'=>'fox'] as $style=>$feature) {
            [$tree,$token] = $this->tree('雪花');
            $slot = $this->withToken($token)->postJson("$public/join",['treeId'=>$tree,'homeStyle'=>$style])->assertOk()->json('slot');
            $home = "$public/homes/$slot";
            $initial = $this->getJson($home)->assertOk()->assertJsonPath('version',0)->assertJsonPath('privacy','members')->json();
            $this->assertContains($feature, array_column($initial['items'],'kind'));
            $data = Arr::only($initial, ['version','items','look','privacy']);
            $data['look']['wall'] = 1;
            $this->putJson($home,$data)->assertOk()->assertJsonPath('version',1);
            $this->postJson("$public/join",['treeId'=>$tree,'homeStyle'=>'dawn'])->assertOk();
            $this->getJson($public.'?mine=1')->assertOk()->assertJsonPath('trees.0.houseType',$style)
                ->assertJsonPath('trees.0.look.wall',1)->assertJsonMissingPath('trees.0.items');
            $this->getJson($home)->assertOk()->assertJsonPath('version',1);
        }
    }

    public function test_versioned_homes_preserve_private_interiors_and_reject_invalid_placements(): void
    {
        [$url,$a,$b] = $this->village();
        $home = "$url/homes/1";
        $this->getJson("$url/homes/catalog")->assertOk()->assertJsonPath('sizes.bed',[2,3]);
        $initial = $this->withToken($b)->getJson($home)->assertOk()->assertJsonPath('mine',true)->json();
        $data = Arr::only($initial, ['version','items','look','privacy']);
        $data['look']['paper'] = 3;
        $data['look']['roof'] = 2;
        $data['privacy'] = 'members';
        $this->withToken($a)->putJson($home,$data)->assertForbidden();
        $this->withToken($b)->putJson($home,$data)->assertOk()->assertJsonPath('version',1);
        $this->putJson($home,$data)->assertConflict();
        $this->withToken('outsider')->getJson($home)->assertForbidden();
        $this->withToken($a)->getJson($home)->assertOk()->assertJsonPath('look.paper',3)->assertJsonPath('mine',false);
        $this->getJson($url.'?start=1&limit=1')->assertOk()->assertJsonPath('trees.0.look.paper',0)
            ->assertJsonPath('trees.0.look.roof',2)->assertJsonMissingPath('trees.0.items');
        $data['version'] = 1;
        $this->withToken($b);
        $bed = ['kind'=>'bed','id'=>'first','x'=>7,'z'=>6,'r'=>1];
        $chair = ['kind'=>'chair','id'=>'two','x'=>9,'z'=>7,'r'=>0];
        foreach ([
            [$bed,$chair], [array_replace($bed,['r'=>0])], [array_replace($bed,['kind'=>'unknown'])],
            [$bed+['url'=>'example']], [$bed,array_replace($bed,['x'=>0])], [array_replace($bed,['x'=>true])],
        ] as $invalid) {
            $this->putJson($home,array_replace($data,['items'=>$invalid]))->assertUnprocessable();
        }
        $data['items'] = [$bed];
        $data['privacy'] = 'private';
        $this->putJson($home,$data)->assertOk()->assertJsonPath('version',2);
        $this->getJson($home)->assertOk()->assertJsonPath('items.0.id','first');
        $this->withToken($a)->getJson($home)->assertForbidden();
        $this->postJson($home.'/visit')->assertForbidden();
        $this->postJson($home.'/notes',['text'=>'hello'])->assertForbidden();
    }

    public function test_new_palette_and_furniture_round_trip_with_strict_boundaries(): void
    {
        [$url,$owner] = $this->village();
        $catalog = $this->getJson("$url/homes/catalog")->assertOk()->json('sizes');
        $this->assertCount(30, $catalog);
        $this->assertSame([2,1], $catalog['piano']);
        $home = "$url/homes/0";
        $data = Arr::only($this->withToken($owner)->getJson($home)->assertOk()->json(),
            ['version','items','look','privacy']);
        $data['look'] = array_fill_keys(array_keys($data['look']), 7);
        $data['items'] = [
            ['id'=>'lens','kind'=>'telescope','x'=>0,'z'=>0,'r'=>0],
            ['id'=>'keys','kind'=>'piano','x'=>9,'z'=>6,'r'=>1],
            ['id'=>'screen','kind'=>'screen','x'=>7,'z'=>7,'r'=>0],
        ];
        $this->putJson($home,$data)->assertOk()->assertJsonPath('version',1);
        $this->getJson($home)->assertOk()->assertJsonPath('items.1.kind','piano')
            ->assertJsonPath('look.floor',7)->assertJsonPath('look.garden',7);
        $data['version'] = 1;
        $data['look']['wall'] = 8;
        $this->putJson($home,$data)->assertUnprocessable();
        $data['look']['wall'] = 7;
        $data['items'][1]['r'] = 4;
        $this->putJson($home,$data)->assertUnprocessable();
        $data['items'][1]['r'] = 0;
        $this->putJson($home,$data)->assertUnprocessable();
    }

    public function test_member_activity_and_plot_addresses_are_scoped_and_survive_neighbour_departure(): void
    {
        [$url,$a,$b,$id] = $this->village();
        $home = "$url/homes/0";
        $this->withToken('guest')->getJson($home)->assertOk();
        $this->postJson($home.'/notes',['text'=>'hello'])->assertForbidden();
        $this->putJson($home.'/favorite',['favorite'=>true])->assertForbidden();
        $this->withToken($b)->putJson($home.'/favorite',['favorite'=>true])->assertOk();
        $this->getJson($url.'?favorites=1')->assertOk()->assertJsonCount(1,'trees')->assertJsonPath('trees.0.favorite',true);
        $this->getJson($url.'?mine=1')->assertOk()->assertJsonCount(1,'trees')->assertJsonPath('trees.0.slot',1);
        $this->getJson($url.'?q=白桦')->assertOk()->assertJsonCount(1,'trees')->assertJsonPath('trees.0.slot',1);
        $this->getJson($url.'?q=%25')->assertOk()->assertJsonCount(0,'trees');
        $this->getJson($url.'?limit=101')->assertUnprocessable();
        $this->postJson($home.'/visit')->assertOk()->assertJsonCount(0,'visits');
        $this->postJson($home.'/visit')->assertOk();
        $this->postJson($home.'/notes',['text'=>'<script>'])->assertUnprocessable();
        $note = $this->postJson($home.'/notes',['text'=>'初雪快乐'])->assertOk()->json('notes.0.id');
        $this->withToken($a)->getJson($home)->assertOk()->assertJsonCount(1,'visits')
            ->assertJsonPath('visits.0.nickname','白桦')->assertJsonPath('notes.0.text','初雪快乐');
        $this->getJson($url.'?favorites=1')->assertOk()->assertJsonCount(0,'trees');
        $this->deleteJson($home.'/notes/'.$note)->assertOk()->assertJsonCount(0,'notes');
        $this->withToken($b)->postJson($url.'/leave',['treeId'=>$id])->assertOk();
        $this->getJson($home)->assertOk()->assertJsonCount(0,'visits');
        $this->getJson("$url/homes/1")->assertNotFound();
        $this->postJson($url.'/join',['treeId'=>$id])->assertOk()->assertJsonPath('slot',2);
        $this->getJson($url.'?start=1&limit=1')->assertOk()->assertJsonCount(0,'trees')
            ->assertJsonPath('village.plotCount',3)->assertJsonPath('mySlot',2);
        $this->getJson($url.'?favorites=1')->assertOk()->assertJsonCount(0,'trees');
    }

    public function test_invites_do_not_bypass_home_privacy_or_grant_resident_privileges(): void
    {
        [$url,$a,$b,$id,$code] = $this->village('unlisted');
        $home = "$url/homes/1";
        $this->withToken('guest')->getJson($home)->assertForbidden();
        $this->getJson($home,['X-Village-Invite'=>$code])->assertOk()->assertJsonPath('mine',false);
        $this->postJson($home.'/notes',['text'=>'雪来了'],['X-Village-Invite'=>$code])->assertForbidden();
        $this->putJson($home.'/favorite',['favorite'=>true],['X-Village-Invite'=>$code])->assertForbidden();
        DB::table('trees')->where('id',$id)->update(['visibility'=>'private']);
        $this->withToken($a)->getJson($url.'?q=白桦')->assertOk()->assertJsonCount(0,'trees');
        $this->getJson($url)->assertOk()->assertJsonPath('trees.1.nickname',null)->assertJsonPath('trees.1.share',null);
    }

    public function test_street_schedule_is_shared_and_only_a_homeowner_sees_due_simulated_visits(): void
    {
        $this->freezeTime();
        [$root,$a,$b,,$invite] = $this->village('unlisted');
        $this->withoutToken()->getJson("$root/street")->assertForbidden();
        $first = $this->getJson("$root/street", ['X-Village-Invite'=>$invite])->assertOk()
            ->assertHeader('Cache-Control', 'no-store, private')->assertJsonCount(2, 'visits')->json();
        $this->assertSame(now()->getTimestampMs(), $first['now']);
        [$next,$later] = $first['visits'];
        $this->assertEqualsCanonicalizing(['id','slot','at'], array_keys($next));
        $this->assertContains($next['id'], [0,1,2]);
        $this->assertNotSame($next['id'], $later['id']);
        $this->assertSame(30000, $next['at'] - $first['now']);
        $this->assertSame(120000, $later['at'] - $next['at']);
        $this->withToken($a)->getJson("$root/street")->assertExactJson($first);
        $this->withToken($b)->getJson("$root/street")->assertExactJson($first);
        [$owner,$guest] = $next['slot'] ? [$b,$a] : [$a,$b];
        $address = "$root/homes/".$next['slot'];
        $this->travel(29999)->milliseconds();
        $this->withToken($owner)->getJson($address)->assertOk()->assertJsonPath('npcVisits', []);
        $this->travel(1)->milliseconds();
        $due = [Arr::only($next, ['id','at'])];
        $this->getJson($address)->assertOk()->assertJsonPath('npcVisits', $due)->assertJsonPath('visits', []);
        $this->getJson($address)->assertOk()->assertJsonPath('npcVisits', $due);
        $this->withToken($guest)->getJson($address)->assertOk()->assertJsonMissingPath('npcVisits');
        $this->postJson($address.'/visit')->assertOk()->assertJsonMissingPath('npcVisits');
        $data = $this->withToken($owner)->getJson($address)->assertOk()
            ->assertJsonPath('npcVisits', $due)->assertJsonCount(1, 'visits')->json();
        $data['privacy'] = 'private';
        $this->putJson($address, Arr::only($data, ['privacy','items','look','version']))->assertOk();
        $this->withToken($guest)->getJson($address)->assertForbidden();
        $this->postJson($address.'/visit')->assertForbidden();
        $this->getJson("$root/street")->assertOk()->assertJsonPath('visits.0', $next)
            ->assertJsonPath('visits.1', $later)->assertJsonCount(3, 'visits');
        $this->travel(120)->seconds();
        $this->getJson("$root/street")->assertOk()->assertJsonCount(4, 'visits');
    }

    public function test_street_schedule_avoids_empty_plots_and_never_transfers_to_the_next_resident(): void
    {
        $this->freezeTime();
        [$root,$a,$b,$tree] = $this->village();
        $village = DB::table('villages')->where('slug',basename($root))->value('id');
        $rows = DB::table('village_members')->where('village_id', $village);
        (clone $rows)->where('slot', 0)->update(['status'=>'pending']);
        (clone $rows)->where('slot', 1)->update(['slot'=>777]);
        DB::table('villages')->where('id', $village)->update(['next_plot'=>778]);
        $this->getJson("$root/street")->assertOk()->assertJsonPath('visits.0.slot', 777)
            ->assertJsonPath('visits.1.slot', 777);
        $this->travel(31)->seconds();
        $this->withToken($b)->getJson("$root/homes/777")->assertOk()->assertJsonCount(1, 'npcVisits');
        $this->postJson($root.'/leave', ['treeId'=>$tree])->assertOk();
        $this->getJson("$root/street")->assertOk()->assertJsonPath('visits', []);
        $this->postJson($root.'/join', ['treeId'=>$tree])->assertOk()->assertJsonPath('slot', 778);
        $this->getJson("$root/homes/778")->assertOk()->assertJsonPath('npcVisits', []);
        $this->getJson("$root/street")->assertOk()->assertJsonPath('visits.0.slot', 778);
    }

    public function test_street_history_is_bounded_expires_and_never_invents_missed_stops(): void
    {
        $this->freezeTime();
        [$root,$a,$b,$tree] = $this->village();
        $this->withToken($b)->postJson($root.'/leave', ['treeId'=>$tree])->assertOk();
        $this->withToken($a)->getJson("$root/street")->assertOk()->assertJsonCount(2, 'visits');
        $this->travel(2)->hours();
        $this->getJson("$root/homes/0")->assertOk()->assertJsonCount(2, 'npcVisits');
        $this->getJson("$root/street")->assertOk()->assertJsonCount(4, 'visits');
        for ($i=0; $i<13; $i++) {
            $this->travel(120)->seconds();
            $this->getJson("$root/street")->assertOk()->assertJsonCount(4, 'visits');
        }
        $log = $this->getJson("$root/homes/0")->assertOk()->assertJsonCount(12, 'npcVisits')
            ->assertJsonPath('visits', [])->json('npcVisits');
        $this->assertGreaterThan($log[1]['at'], $log[0]['at']);
        $this->travel(7)->hours();
        $this->getJson("$root/homes/0")->assertOk()->assertJsonPath('npcVisits', []);
        $this->getJson("$root/street")->assertOk()->assertJsonCount(2, 'visits');
    }

    public function test_large_directory_returns_only_requested_plots_and_finds_distant_residents(): void
    {
        [$url,$a,$b] = $this->village();
        $village = DB::table('villages')->where('slug',basename($url))->value('id');
        $now = now()->utc();
        for ($offset=2; $offset<1000; $offset+=100) {
            $trees = $members = [];
            for ($slot=$offset; $slot<min(1000,$offset+100); $slot++) {
                $id = (string) Str::uuid();
                $trees[] = [
                    'id'=>$id, 'owner_hash'=>hash('sha256', Str::random(48)), 'share'=>Str::random(32),
                    'public_key'=>Str::random(64), 'style'=>1, 'scene'=>1, 'lights'=>0,
                    'created_at'=>$now, 'nickname'=>'白雪'.$slot, 'visibility'=>'public',
                ];
                $members[] = [
                    'id'=>(string) Str::uuid(),'village_id'=>$village,'tree_id'=>$id,'slot'=>$slot,'joined_at'=>$now,
                ];
            }
            DB::table('trees')->insert($trees);
            DB::table('village_members')->insert($members);
        }
        DB::table('villages')->where('id',$village)->update(['next_plot'=>1000]);
        $this->withToken($a)->getJson($url)->assertOk()->assertJsonCount(64,'trees')
            ->assertJsonPath('village.memberCount',1000)->assertJsonPath('village.plotCount',1000);
        $this->withToken($b)->getJson($url.'?start=996&limit=64')->assertOk()->assertJsonCount(4,'trees')
            ->assertJsonPath('mySlot',1)->assertJsonPath('trees.3.slot',999);
        $this->getJson($url.'?q=白雪998')->assertOk()->assertJsonCount(1,'trees')
            ->assertJsonPath('trees.0.slot',998)->assertJsonPath('trees.0.memberId',null);
        $this->getJson($url.'/homes/998')->assertOk()->assertJsonPath('mine',false);
    }
}
