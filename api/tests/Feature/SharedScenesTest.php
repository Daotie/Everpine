<?php

namespace Tests\Feature;

use App\Services\CollectiveService;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class SharedScenesTest extends TestCase
{
    use DatabaseTransactions;

    private function tree(): array
    {
        $pub = hex2bin(
            '04'
            . '6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296'
            . '4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5'
        );
        $token = bin2hex(random_bytes(32));
        $tree = $this->postJson('/api/trees', [
            'style' => 3, 'scene' => 1, 'lights' => 2, 'nickname' => 'EP测试共生',
            'visibility' => 'public', 'collectiveOptIn' => true,
            'publicKey' => base64_encode($pub), 'ownerHash' => hash('sha256', $token),
            'opensAt' => null,
        ])->assertOk()->json();
        return [$tree, $token];
    }

    public function test_only_public_decorations_and_still_opted_in_trees_are_archived(): void
    {
        [$tree, $token] = $this->tree();
        $year = DB::table('trees')->where('id', $tree['id'])->value('year');
        foreach ([true, false, false] as $i => $private) {
            DB::table('wishes')->insert([
                'id' => (string) Str::uuid(), 'tree_id' => $tree['id'],
                'ornament' => 12 + $i, 'slot' => $i === 2 ? null : $i,
                'private' => $private, 'content' => null, 'box' => null,
            ]);
        }
        app(CollectiveService::class)->invalidateCache();
        $url = '/api/collective?year=' . $year;
        $data = $this->getJson($url)->assertOk()->json();
        $member = collect($data['trees'])->firstWhere('share', $tree['share']);
        $this->assertSame([13], $member['ornaments']);
        $this->assertSame([1], $member['ornamentSlots']);
        $this->assertSame(1, $member['publicWishCount']);
        $this->assertSame(2, $member['wishCount']);
        $this->assertNotContains($tree['share'], array_column($this->getJson('/api/collective?year=' . ($year - 1))->json('trees'), 'share'));
        $this->withToken($token)->patchJson('/api/mine/' . $tree['id'], [
            'style' => 3, 'scene' => 1, 'lights' => 2, 'collectiveOptIn' => false,
        ])->assertOk();
        $this->assertNotContains($tree['share'], array_column($this->getJson($url)->json('trees'), 'share'));
    }

    public function test_directory_is_scoped_to_the_active_owner_and_plots_survive_departure(): void
    {
        [$a, $aKey] = $this->tree();
        [$b, $bKey] = $this->tree();
        [$c, $cKey] = $this->tree();
        $response = $this->withToken($aKey)->postJson('/api/villages', [
            'creatorTreeId' => $a['id'], 'name' => 'EP测试街区', 'visibility' => 'unlisted',
        ])->assertOk()->json();
        $code = $response['village']['inviteCode'];
        $slug = $response['village']['slug'];
        $url = '/api/villages/' . $slug;
        $this->assertSame([$slug], array_column($this->withToken($aKey)->getJson('/api/villages?mine=1')->json('villages'), 'slug'));
        $this->withToken($bKey)->getJson('/api/villages?mine=1')->assertOk()->assertJsonCount(0, 'villages');
        $this->withToken($bKey)->getJson($url)->assertForbidden();
        $this->withToken($bKey)->getJson($url, ['X-Village-Invite' => $code])->assertOk();
        $this->withToken($bKey)->postJson($url . '/join', ['treeId' => $b['id'], 'inviteCode' => $code])->assertOk()->assertJsonPath('slot', 1);
        $this->withToken($cKey)->postJson($url . '/join', ['treeId' => $c['id'], 'inviteCode' => $code])->assertOk()->assertJsonPath('slot', 2);
        $this->withToken($bKey)->postJson($url . '/leave', ['treeId' => $b['id']])->assertOk();
        $this->withToken($cKey)->getJson($url)->assertOk()->assertJsonPath('trees.1.mine', true)->assertJsonPath('trees.1.slot', 2);
        $this->withToken($bKey)->getJson('/api/villages?mine=1')->assertOk()->assertJsonCount(0, 'villages');
    }
}
