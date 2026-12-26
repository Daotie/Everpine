<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

final class VillagePresenceTest extends TestCase
{
    use DatabaseTransactions;

    private function tree(string $name): array
    {
        $id = (string) Str::uuid();
        $token = Str::random(48);
        DB::table('trees')->insert([
            'id'=>$id, 'owner_hash'=>hash('sha256',$token), 'share'=>Str::random(32),
            'public_key'=>Str::random(64), 'style'=>1, 'scene'=>1, 'lights'=>0,
            'created_at'=>now()->utc(), 'nickname'=>$name, 'visibility'=>'public',
        ]);
        return [$id,$token];
    }

    private function village(): array
    {
        [$first,$a] = $this->tree('初雪');
        [$second,$b] = $this->tree('云杉');
        $village = $this->withToken($a)->postJson('/api/villages',[
            'creatorTreeId'=>$first, 'name'=>'雪湾','visibility'=>'unlisted',
        ])->assertOk()->json('village');
        $root = '/api/villages/'.$village['slug'];
        $this->withToken($b)->postJson($root.'/join',[
            'treeId'=>$second,'inviteCode'=>$village['inviteCode'],
        ])->assertOk();
        return [$root,$a,$b,$second,$village['inviteCode']];
    }

    private function beat(int $seq, string $mode='village', float $x=1.27): array
    {
        $data = ['session'=>str_repeat('a',32), 'seq'=>$seq, 'mode'=>$mode];
        if ($mode !== 'hidden') {
            $data['sites'] = ['fire'=>64, 'bakery'=>48, 'music'=>16];
            $data['pose'] = [
                'x'=>$x,'z'=>0,'yaw'=>1,'action'=>'wave',
                'look'=>['hair'=>3,'coat'=>2,'scarf'=>1,'face'=>0],
            ];
        }
        return $data;
    }

    public function test_both_parties_must_be_mutual_favorites_when_either_selects_friends(): void
    {
        [$root,$a,$b,$id] = $this->village();
        $url = $root.'/presence';
        $this->withToken($a)->postJson($url,$this->beat(1,'friends'))->assertOk()->assertJsonCount(0,'peers');
        $this->withToken($b)->putJson($root.'/homes/0/favorite',['favorite'=>true])->assertOk();
        $this->postJson($url,$this->beat(1))->assertOk()->assertJsonCount(0,'peers');
        $this->withToken($a)->postJson($url,$this->beat(2,'friends'))->assertOk()->assertJsonCount(0,'peers');
        $this->putJson($root.'/homes/1/favorite',['favorite'=>true])->assertOk();
        $peer = $this->postJson($url,$this->beat(3,'friends'))->assertOk()->assertJsonCount(1,'peers')
            ->assertJsonPath('peers.0.name','云杉')->assertJsonPath('peers.0.slot',1)
            ->assertJsonPath('peers.0.x',1.3)->assertJsonPath('peers.0.look.hair',3)
            ->assertJsonPath('peers.0.action','wave')->assertDontSee($id)->assertDontSee($b)
            ->assertDontSee(str_repeat('a',32))->json('peers.0');
        $this->assertEqualsCanonicalizing(['id','slot','x','z','yaw','action','name','look'],array_keys($peer));
        DB::table('trees')->where('id',$id)->update(['visibility'=>'private']);
        $this->postJson($url,$this->beat(4,'friends'))->assertOk()->assertJsonPath('peers.0.name','小镇居民');
        $this->putJson($root.'/homes/1/favorite',['favorite'=>false])->assertOk();
        $this->withToken($b)->postJson($url,$this->beat(2))->assertOk()->assertJsonCount(0,'peers');
    }

    public function test_an_invite_is_insufficient_and_current_membership_is_required_on_every_read(): void
    {
        [$root,$a,$b,$id,$invite] = $this->village();
        [$other,$c] = $this->village();
        $url = $root.'/presence';
        $this->withToken($c)->postJson($other.'/presence',$this->beat(1))->assertOk();
        $this->postJson($url,$this->beat(1),['X-Village-Invite'=>$invite])->assertForbidden();
        $this->withToken($a)->postJson($url,$this->beat(1))->assertOk()->assertJsonCount(0,'peers');
        $this->withToken($b)->postJson($url,$this->beat(1))->assertOk()->assertJsonCount(1,'peers');
        DB::table('village_members')->where('tree_id',$id)->update(['status'=>'pending']);
        $this->postJson($url,$this->beat(2))->assertForbidden();
        $this->withToken($a)->postJson($url,$this->beat(2))->assertOk()->assertJsonCount(0,'peers');
    }

    public function test_expiration_range_and_leave_prevent_stale_peers(): void
    {
        [$root,$a,$b] = $this->village();
        $url = $root.'/presence';
        $this->withToken($a)->postJson($url,$this->beat(1))->assertOk();
        $this->withToken($b)->postJson($url,$this->beat(1,'village',200))->assertOk()->assertJsonCount(0,'peers');
        $this->postJson($url,$this->beat(2))->assertOk()->assertJsonCount(1,'peers');
        $this->postJson($url,$this->beat(1))->assertConflict();
        $this->postJson($url,$this->beat(4,'hidden'))->assertOk()->assertJsonCount(0,'peers');
        $this->postJson($url,$this->beat(3))->assertConflict();
        $this->withToken($a)->postJson($url,$this->beat(2))->assertOk()->assertJsonCount(0,'peers');
        $new = array_replace($this->beat(1),['session'=>str_repeat('b',32)]);
        $this->withToken($b)->postJson($url,$new)->assertOk()->assertJsonCount(1,'peers');
        $this->travel(6)->seconds();
        $this->withToken($a)->postJson($url,$this->beat(3))->assertOk()->assertJsonCount(1,'peers');
        $this->travel(5)->seconds();
        $this->postJson($url,$this->beat(4))->assertOk()->assertJsonCount(0,'peers');
    }

    public function test_unchanged_authorized_roster_can_be_acknowledged_by_digest(): void
    {
        [$root,$a,$b] = $this->village();
        $url = $root.'/presence';
        $this->withToken($a)->postJson($url,$this->beat(1))->assertOk();

        $first = $this->withToken($b)->postJson($url,$this->beat(1))->assertOk();
        $digest = $first->json('peersDigest');
        $this->assertIsString($digest);
        $this->assertMatchesRegularExpression('/^[a-f0-9]{64}$/', $digest);
        $first->assertJsonCount(1, 'peers');

        // The server still rebuilds and privacy-filters the roster. The null
        // marker only suppresses an identical authorized array on the wire.
        $this->withToken($b)->postJson($url, $this->beat(2)+['peerDigest'=>$digest])
            ->assertOk()->assertJsonPath('peers', null)->assertJsonPath('peersDigest', $digest);
    }

    private function campBeat(int $seq, ?string $action = null, ?int $id = null, ?string $activity = null): array
    {
        $data = $this->beat($seq);
        [$data['pose']['x'], $data['pose']['z']] = match ($activity) {
            'bakery' => [-10, 0],
            'music' => [10, 0],
            default => [0, 21],
        };
        $data['pose']['look'] = array_fill_keys(['hair', 'coat', 'scarf', 'face'], 19);
        if ($action) $data['camp'] = ['action'=>$action, 'id'=>$id ?? $seq];
        if ($action && $activity) $data['camp']['activity'] = $activity;
        return $data;
    }

    public function test_camp_requires_opt_in_and_releases_seats_on_movement_or_privacy_change(): void
    {
        [$root,$a,$b] = $this->village();
        [$other,$c] = $this->village();
        $url = $root.'/presence';
        $this->withToken($a)->postJson($url,$this->campBeat(1))->assertOk()->assertJsonPath('camp.seat',-1);
        $this->postJson($url,$this->campBeat(2,'feed'))->assertOk()->assertJsonPath('camp.error','seat');
        $this->postJson($url,$this->campBeat(3,'join'))->assertOk()->assertJsonPath('camp.seat',0);
        $this->withToken($c)->postJson($other.'/presence',$this->campBeat(1))->assertOk()->assertJsonPath('camp.players',0);
        $this->withToken($b)->postJson($url,$this->campBeat(1,'join'))->assertOk()->assertJsonPath('camp.seat',1)
            ->assertJsonPath('camp.players',2)->assertJsonPath('peers.0.campSeat',0)->assertJsonPath('peers.0.look.hair',19);
        $this->postJson($url,$this->campBeat(2,'join'))->assertOk()->assertJsonPath('camp.seat',1);
        $this->postJson($url,$this->beat(3,'village',200))->assertOk();
        $this->postJson($url,$this->beat(4,'village',200)+['camp'=>['action'=>'join','id'=>4]])
            ->assertOk()->assertJsonPath('camp.error','distance');
        $this->postJson($url,$this->campBeat(5))->assertOk()->assertJsonPath('camp.seat',-1)->assertJsonPath('camp.players',1);
        $this->postJson($url,array_replace($this->campBeat(6,'join'),['mode'=>'friends']))
            ->assertOk()->assertJsonPath('camp.error','private')->assertJsonPath('camp.players',0)->assertJsonCount(0,'peers');
        $this->withToken($a)->postJson($url,$this->beat(4,'hidden'))->assertOk();
        $this->withToken($b)->postJson($url,$this->campBeat(7))->assertOk()->assertJsonPath('camp.players',0);
    }

    public function test_independent_games_share_no_seats_or_progress_and_a_member_can_switch(): void
    {
        [$root,$a,$b] = $this->village();
        $url = $root.'/presence';
        $this->withToken($a)->postJson($url,$this->campBeat(1,'join',activity:'bakery'))->assertOk()
            ->assertJsonPath('camp.activity','bakery')->assertJsonPath('camp.seat',0);
        $this->postJson($url,$this->campBeat(2,'feed',activity:'bakery'))->assertOk()
            ->assertJsonPath('camp.heat',1)->assertJsonPath('camp.actionSeq',1);
        $this->withToken($b)->postJson($url,$this->campBeat(1,'join',activity:'music'))->assertOk()
            ->assertJsonPath('camp.activity','music')->assertJsonPath('camp.seat',0)
            ->assertJsonPath('camp.players',1)->assertJsonPath('camp.heat',0)
            ->assertJsonPath('peers.0.activity','bakery')->assertJsonPath('peers.0.campSeat',0)
            ->assertJsonPath('peers.0.x',-11.2)->assertJsonPath('peers.0.z',1.6);
        $this->postJson($url,$this->campBeat(2,'feed',activity:'music'))->assertOk()
            ->assertJsonPath('camp.heat',1)->assertJsonPath('camp.bonus',0);
        $this->postJson($url,$this->campBeat(3,'join',activity:'bakery'))->assertOk()
            ->assertJsonPath('camp.seat',1)->assertJsonPath('camp.players',2)->assertJsonPath('camp.heat',1);
        $stale = $this->campBeat(4,'feed',activity:'bakery');
        $stale['camp']['activity'] = 'music';
        $this->postJson($url,$stale)->assertOk()->assertJsonPath('camp.error','distance')
            ->assertJsonPath('camp.activity','bakery')->assertJsonPath('camp.seat',1);
        $this->withToken($a)->postJson($url,$this->campBeat(3,activity:'music'))->assertOk()
            ->assertJsonPath('camp.players',0)->assertJsonPath('camp.heat',1)->assertJsonPath('camp.seat',-1);
        $this->postJson($url,$this->campBeat(4,'join',activity:'fire'))->assertOk()
            ->assertJsonPath('camp.heat',0)->assertJsonPath('camp.players',1);
        $this->withToken($b)->postJson($url,$this->campBeat(5,activity:'bakery'))->assertOk()
            ->assertJsonPath('camp.players',1)->assertJsonPath('peers.0.activity','fire')
            ->assertJsonPath('peers.0.z',22.7);
    }

    public function test_dynamic_site_validation_and_no_handoff_between_clearings(): void
    {
        [$root,$a,$b] = $this->village();
        $url = $root.'/presence';
        $classic = $this->campBeat(1);
        unset($classic['sites']);
        $this->withToken($a)->postJson($url,$classic)->assertOk()->assertJsonPath('camp',null);
        $classic['seq'] = 2;
        $this->postJson($url,$classic+['camp'=>['action'=>'join','id'=>2]])->assertUnprocessable();
        foreach ([-1,576,'64',false,2.4,null] as $id) {
            $payload = $this->campBeat(2,'join');
            $payload['sites']['fire'] = $id;
            $this->postJson($url,$payload)->assertUnprocessable();
        }
        $this->postJson($url,$this->campBeat(2,'join'))->assertOk()->assertJsonPath('camp.seat',0);
        $this->postJson($url,$this->campBeat(3,'feed'))->assertOk()->assertJsonPath('camp.heat',1);
        $other = $this->campBeat(1,'join',activity:'fire');
        $other['sites']['fire'] = 80;
        $this->withToken($b)->postJson($url,$other)->assertOk()->assertJsonPath('camp.error','distance');
        $other['pose']['x'] = 21;
        $other['pose']['z'] = 0;
        $other['camp']['id'] = $other['seq'] = 2;
        $this->postJson($url,$other)->assertOk()->assertJsonPath('camp.error','seat')
            ->assertJsonPath('camp.heat',0)->assertJsonPath('peers.0.z',22.7);
        $this->withToken($a)->postJson($url,$this->campBeat(4,'leave'))->assertOk();
        $other['camp']['id'] = $other['seq'] = 3;
        $this->withToken($b)->postJson($url,$other)->assertOk()->assertJsonPath('camp.seat',0)
            ->assertJsonPath('camp.heat',0);
    }

    public function test_heat_is_shared_rate_limited_deduplicated_and_needs_alternating_members(): void
    {
        [$root,$a,$b] = $this->village();
        $url = $root.'/presence';
        $this->withToken($a)->postJson($url,$this->campBeat(1,'join'))->assertOk();
        $this->withToken($b)->postJson($url,$this->campBeat(1,'join'))->assertOk();
        $this->withToken($a)->postJson($url,$this->campBeat(2,'feed'))->assertOk()->assertJsonPath('camp.heat',1)
            ->assertJsonPath('camp.actionSeq',1)->assertJsonPath('camp.lastSeat',0)->assertJsonPath('camp.bonus',0);
        $this->withToken($b)->postJson($url,$this->campBeat(2,'feed'))->assertOk()->assertJsonPath('camp.heat',1);
        $this->travel(2)->seconds();
        $this->withToken($a)->postJson($url,$this->campBeat(3,'feed'))->assertOk()->assertJsonPath('camp.error','turn');
        $this->withToken($b)->postJson($url,$this->campBeat(3,'feed'))->assertOk()->assertJsonPath('camp.heat',3)
            ->assertJsonPath('camp.actionSeq',2)->assertJsonPath('camp.lastSeat',1)->assertJsonPath('camp.bonus',1);
        $this->travel(2)->seconds();
        $this->withToken($a)->postJson($url,$this->campBeat(4,'feed',3))->assertOk()->assertJsonPath('camp.heat',3)
            ->assertJsonPath('camp.actionSeq',2);
        $this->travel(3)->seconds();
        $this->postJson($url,$this->campBeat(5,'feed'))->assertOk()
            ->assertJsonPath('camp.heat',4)->assertJsonPath('camp.bonus',0);
        $this->travel(2)->seconds();
        $this->withToken($b)->postJson($url,$this->campBeat(6,'feed'))->assertOk()
            ->assertJsonPath('camp.heat',6)->assertJsonPath('camp.celebrating',true);
        $this->travel(5)->seconds();
        $this->withToken($a)->postJson($url,$this->campBeat(10))->assertOk()->assertJsonPath('camp.celebrating',true);
        $this->travel(8)->seconds();
        $this->postJson($url,$this->campBeat(11))->assertOk()->assertJsonPath('camp.players',1)
            ->assertJsonPath('camp.heat',0)->assertJsonPath('camp.celebrating',false)
            ->assertJsonPath('camp.actionSeq',0)->assertJsonPath('camp.lastSeat',-1);
    }

    public function test_camp_capacity_and_reusing_an_explicitly_freed_seat(): void
    {
        [$root,$a,$b,,$invite] = $this->village();
        $tokens = [$a,$b];
        for ($i=2; $i<=6; ++$i) {
            [$tree,$token] = $this->tree('村民'.$i);
            $this->withToken($token)->postJson($root.'/join',['treeId'=>$tree,'inviteCode'=>$invite])->assertOk();
            $tokens[] = $token;
        }
        $url = $root.'/presence';
        foreach (array_slice($tokens,0,6) as $seat=>$token) {
            $this->withToken($token)->postJson($url,$this->campBeat(1,'join'))->assertOk()->assertJsonPath('camp.seat',$seat);
        }
        $this->withToken($tokens[6])->postJson($url,$this->campBeat(1,'join'))->assertOk()
            ->assertJsonPath('camp.error','full')->assertJsonPath('camp.seat',-1)->assertJsonPath('camp.players',6);
        $this->withToken($a)->postJson($url,$this->campBeat(2,'feed'))->assertOk()->assertJsonPath('camp.waitingForPartner',true);
        $this->postJson($url,$this->campBeat(3,'leave'))->assertOk()->assertJsonPath('camp.players',5);
        $this->withToken($tokens[6])->postJson($url,$this->campBeat(2,'join'))->assertOk()
            ->assertJsonPath('camp.seat',0)->assertJsonPath('camp.players',6)->assertJsonPath('camp.waitingForPartner',false);
        $this->travel(2)->seconds();
        $this->postJson($url,$this->campBeat(3,'feed'))->assertOk()->assertJsonPath('camp.heat',2);
        // 6 residents behind the same NAT, 50 pulses per minute each, for 66 seconds.
        $tokens[0] = $tokens[6];
        for ($frame = 0; $frame < 55; ++$frame) {
            $this->travel(1200)->milliseconds();
            foreach (array_slice($tokens,0,6) as $token) {
                $this->withToken($token)->postJson($url,$this->campBeat(4+$frame))->assertOk()->assertJsonPath('camp.players',6);
            }
        }
    }

    public function test_a_solo_player_can_finish_without_an_artificial_handoff_bonus(): void
    {
        [$root,$a] = $this->village();
        $url = $root.'/presence';
        $this->withToken($a)->postJson($url,$this->campBeat(1,'join'))->assertOk();
        for ($i=1; $i<=6; ++$i) {
            $this->travel(2)->seconds();
            $this->postJson($url,$this->campBeat(1+$i,'feed'))->assertOk()
                ->assertJsonPath('camp.heat',$i)->assertJsonPath('camp.bonus',0)
                ->assertJsonPath('camp.waitingForPartner',false)->assertJsonPath('camp.celebrating',$i===6);
        }
    }

    private function crewBeat(int $seq, ?string $op = null, ?int $order = null, ?int $i = null, ?int $id = null): array
    {
        $data = $this->campBeat($seq, activity:'bakery');
        if ($op) {
            $data['crew'] = ['op'=>$op, 'id'=>$id ?? $seq];
            if ($order !== null) $data['crew']['order'] = $order;
            if ($i !== null) $data['crew']['i'] = $i;
        }
        return $data;
    }

    public function test_bakery_requires_valid_station_opt_in_role_and_exclusive_seats(): void
    {
        [$root,$a,$b] = $this->village();
        $url = $root.'/presence';
        $this->withToken($a);
        foreach ([
            ['op'=>'baker','id'=>1,'served'=>3], ['op'=>'serve','id'=>1],
            ['op'=>'bake','id'=>1,'order'=>1], ['op'=>'spread','id'=>1,'order'=>1,'i'=>3],
            ['op'=>'brew','id'=>1,'order'=>'1'], ['op'=>'baker','id'=>'1'],
            ['op'=>'other','id'=>1], ['op'=>null,'id'=>1], ['op'=>['oven'],'id'=>1],
        ] as $invalid) {
            $this->postJson($url,$this->crewBeat(1)+['crew'=>$invalid])->assertUnprocessable();
        }
        $this->postJson($url,$this->crewBeat(1,'server')+['camp'=>['action'=>'join','id'=>1]])->assertUnprocessable();
        $this->postJson($url,array_replace($this->crewBeat(1,'baker'),['mode'=>'friends']))
            ->assertOk()->assertJsonPath('crew',['error'=>'private']);
        $this->postJson($url,$this->beat(2)+['crew'=>['op'=>'baker','id'=>2]])->assertOk()
            ->assertJsonPath('crew',['error'=>'distance']);
        $this->postJson($url,$this->campBeat(3,'join',activity:'bakery'))->assertOk()->assertJsonPath('camp.seat',0);
        $this->postJson($url,$this->crewBeat(4,'baker'))->assertOk()->assertJsonPath('crew',['error'=>'seat']);
        $this->postJson($url,$this->campBeat(5,'leave',activity:'bakery'))->assertOk();
        $n = $this->postJson($url,$this->crewBeat(6,'baker'))->assertOk()->assertJsonPath('crew.role','baker')
            ->assertJsonPath('crew.paired',false)->assertJsonPath('camp.seat',-1)->json('crew.number');
        $this->postJson($url,$this->crewBeat(7,'bake',$n,0))->assertOk()->assertJsonPath('crew.error','waiting');
        $this->withToken($b)->postJson($url,$this->crewBeat(1))->assertOk()->assertJsonPath('crew',null)
            ->assertJsonMissingPath('peers.0.crew')->assertJsonMissingPath('peers.0.campSeat');
        $this->postJson($url,$this->crewBeat(2,'baker'))->assertOk()->assertJsonPath('crew',['error'=>'taken']);
        $this->postJson($url,$this->crewBeat(3,'baker',id:2))->assertOk()->assertJsonPath('crew',['error'=>'taken']);
        $different = $this->crewBeat(4,'server');
        $different['sites']['bakery'] = 112;
        $this->postJson($url,$different)->assertOk()->assertJsonPath('crew',['error'=>'distance']);
        $this->postJson($url,$this->crewBeat(5,'server'))->assertOk()->assertJsonPath('crew.paired',true);
        $this->postJson($url,$this->crewBeat(6,'bake',$n,0))->assertOk()->assertJsonPath('crew.error','role');
        $this->postJson($url,$this->crewBeat(7,'baker'))->assertOk()
            ->assertJsonPath('crew.error','taken')->assertJsonPath('crew.role','server');
        $this->postJson($url,array_replace($this->crewBeat(8),['mode'=>'friends']))->assertOk()->assertJsonPath('crew',null);
        $this->withToken($a)->postJson($url,$this->crewBeat(8))->assertOk()->assertJsonPath('crew.paired',false);
        $this->postJson($url,$this->beat(9))->assertOk()->assertJsonPath('crew',null);
        $this->withToken($b)->postJson($url,$this->crewBeat(9,'baker'))->assertOk()->assertJsonPath('crew.role','baker');
    }

    public function test_two_stations_share_orders_and_finish_once_then_vote_together(): void
    {
        [$root,$a,$b,,$invite] = $this->village();
        [$tree,$c] = $this->tree('落雪');
        $this->withToken($c)->postJson($root.'/join',['treeId'=>$tree,'inviteCode'=>$invite])->assertOk();
        $url = $root.'/presence';
        $this->withToken($a)->postJson($url,$this->crewBeat(1,'baker'))->assertOk();
        $ticket = $this->withToken($b)->postJson($url,$this->crewBeat(1,'server'))->assertOk()
            ->assertJsonPath('crew.paired',true)->assertJsonPath('crew.order.recipe',0)
            ->assertJsonPath('crew.order.topping',0)->assertJsonPath('crew.order.drink',true)->json('crew.order');
        $seq = 1;
        foreach ([42,36,30] as $idx=>$limit) {
            ['id'=>$n, 'recipe'=>$recipe, 'topping'=>$topping, 'drink'=>$drink] = $ticket;
            $this->assertSame($idx !== 1, $drink);
            $this->withToken($a)->postJson($url,$this->crewBeat(++$seq,'bake',$n,($recipe+1)%3))->assertOk()
                ->assertJsonPath('crew.error','recipe')->assertJsonPath('crew.patience',$limit);
            $this->postJson($url,$this->crewBeat(++$seq,'bake',$n,$recipe))->assertOk()->assertJsonPath('crew.error',null);
            $this->withToken($b)->postJson($url,$this->crewBeat(++$seq,'brew',$n))->assertOk()
                ->assertJsonPath('crew.ovens.0.recipe',$recipe)->assertJsonPath('crew.brewing',3);
            $this->postJson($url,$this->crewBeat(++$seq,'pour',$n))->assertOk()->assertJsonPath('crew.error','early');
            $this->withToken($a)->postJson($url,$this->crewBeat(++$seq,'oven',$n))->assertOk()->assertJsonPath('crew.error','early');
            $this->travel(4)->seconds();
            $this->postJson($url,$this->crewBeat(++$seq,'oven',$n))->assertOk()->assertJsonPath('crew.plate',$recipe)
                ->assertJsonPath('crew.cups',1);
            $this->withToken($b)->postJson($url,$this->crewBeat(++$seq,'spread',$n,($topping+1)%3))->assertOk();
            $this->postJson($url,$this->crewBeat(++$seq,'serve',$n))->assertOk()->assertJsonPath('crew.error','flavor');
            $this->postJson($url,$this->crewBeat(++$seq,'spread',$n,$topping))->assertOk();
            $this->postJson($url,$this->crewBeat(++$seq,'pour',$n))->assertOk()->assertJsonPath('crew.drink',true);
            if (!$drink) {
                $this->postJson($url,$this->crewBeat(++$seq,'serve',$n))->assertOk()->assertJsonPath('crew.error','drink');
                $this->postJson($url,$this->crewBeat(++$seq,'undo',$n))->assertOk()->assertJsonPath('crew.cups',1);
            }
            $ticket = $this->postJson($url,$this->crewBeat(++$seq,'serve',$n))->assertOk()
                ->assertJsonPath('crew.served',$idx+1)->assertJsonPath('crew.earned',$idx===2)
                ->assertJsonMissingPath('crew.earnedBy')->assertJsonMissingPath('crew.preparedBy')->json('crew.order');
            $previous = $seq;
            $this->postJson($url,$this->crewBeat(++$seq,'serve',$n,id:$previous))->assertOk()
                ->assertJsonPath('crew.error',null)->assertJsonPath('crew.served',$idx+1);
            $this->postJson($url,$this->crewBeat(++$seq,'serve',$n))->assertOk()->assertJsonPath('crew.error','stale');
            $this->withToken($a)->postJson($url,$this->crewBeat(++$seq))->assertOk()
                ->assertJsonPath('crew.served',$idx+1)->assertJsonPath('crew.earned',$idx===2);
        }
        $this->postJson($url,$this->crewBeat(++$seq,'leave'))->assertOk()->assertJsonPath('crew',null);
        $this->withToken($c)->postJson($url,$this->crewBeat(1,'baker'))->assertOk()
            ->assertJsonPath('crew.served',3)->assertJsonPath('crew.earned',false);
        $this->postJson($url,$this->crewBeat(2,'again',$n))->assertOk()
            ->assertJsonPath('crew.again',true)->assertJsonPath('crew.served',3);
        $this->withToken($b)->postJson($url,$this->crewBeat(++$seq,'again',$n))->assertOk()
            ->assertJsonPath('crew.number',$n+1)->assertJsonPath('crew.served',0)->assertJsonPath('crew.again',false)
            ->assertJsonPath('crew.earned',false)->assertJsonPath('crew.drink',false)->assertJsonPath('crew.plate',-1);
        $this->withToken($c)->postJson($url,$this->crewBeat(3))->assertOk()->assertJsonPath('crew.again',false);
    }

    public function test_counter_pauses_at_expiry_or_hidden_and_resumes_with_a_replacement(): void
    {
        [$root,$a,$b,,$invite] = $this->village();
        [$tree,$c] = $this->tree('替班');
        $this->withToken($c)->postJson($root.'/join',['treeId'=>$tree,'inviteCode'=>$invite])->assertOk();
        $url = $root.'/presence';
        $this->freezeTime();
        $this->withToken($a)->postJson($url,$this->crewBeat(1,'baker'))->assertOk();
        $n = $this->withToken($b)->postJson($url,$this->crewBeat(1,'server'))->assertOk()->json('crew.number');
        $this->withToken($a)->postJson($url,$this->crewBeat(2,'bake',$n,0))->assertOk();
        $this->travel(7)->seconds();
        $this->postJson($url,$this->crewBeat(3))->assertOk()->assertJsonPath('crew.paired',true);
        $this->travel(6)->seconds();
        $this->postJson($url,$this->crewBeat(4))->assertOk()->assertJsonPath('crew.paired',false)
            ->assertJsonPath('crew.ovens.0.elapsed',10)->assertJsonPath('crew.order.left',32);
        $this->travel(5)->seconds();
        $this->withToken($c)->postJson($url,$this->crewBeat(1,'server'))->assertOk()
            ->assertJsonPath('crew.number',$n)->assertJsonPath('crew.paired',true)->assertJsonPath('crew.order.left',32);
        $this->postJson($url,$this->beat(2,'hidden'))->assertOk()->assertJsonPath('crew',null)->assertJsonCount(0,'peers');
        $this->travel(3)->seconds();
        $this->withToken($a)->postJson($url,$this->crewBeat(5))->assertOk()->assertJsonPath('crew.paired',false)
            ->assertJsonPath('crew.ovens.0.elapsed',10)->assertJsonPath('crew.order.left',32);
        $this->withToken($b)->postJson($url,$this->crewBeat(2,'server'))->assertOk()->assertJsonPath('crew.paired',true);
        $this->travel(4)->seconds();
        $this->withToken($a)->postJson($url,$this->crewBeat(6,'oven',$n))->assertOk()
            ->assertJsonPath('crew.ovens.0.recipe',-1)->assertJsonPath('crew.plate',-1);
        $this->withToken($b)->postJson($url,$this->crewBeat(3))->assertOk()->assertJsonPath('crew.paired',true);
        for ($i=0; $i<4; ++$i) {
            $this->travel(7)->seconds();
            foreach ([$a,$b] as $token) $this->withToken($token)->postJson($url,$this->crewBeat(7+$i))->assertOk()
                ->assertJsonPath('crew.paired',true);
        }
        $this->postJson($url,$this->crewBeat(11,'serve',$n))->assertOk()->assertJsonPath('crew.missed',1)
            ->assertJsonPath('crew.number',$n+1)->assertJsonPath('crew.error','stale')->assertJsonPath('crew.served',0);
    }

    public function test_pose_is_strictly_bounded(): void
    {
        [$root,$a] = $this->village();
        foreach (['other', 0, null, ['music']] as $invalid) {
            $payload = $this->campBeat(1,'join');
            $payload['camp']['activity'] = $invalid;
            $this->withToken($a)->postJson($root.'/presence',$payload)->assertUnprocessable();
        }
        foreach (['pose.action'=>'fly','pose.x'=>10001,'pose.look.hair'=>20,'pose.look.face'=>true,'pose.look.extra'=>0,
            'camp'=>['action'=>'feed','id'=>1,'seat'=>0],'camp.action'=>'invalid','camp.id'=>0,
            'pose.name'=>'伪造昵称','mode'=>'public','seq'=>0,'session'=>'invalid'] as $field=>$value) {
            $payload = $this->beat(1);
            data_set($payload,$field,$value);
            $this->withToken($a)->postJson($root.'/presence',$payload)->assertUnprocessable();
        }
    }
}
