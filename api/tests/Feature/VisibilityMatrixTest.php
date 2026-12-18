<?php

namespace Tests\Feature;

use App\Services\CollectiveService;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Carbon;
use Tests\TestCase;

final class VisibilityMatrixTest extends TestCase
{
    use DatabaseTransactions;

    private const LOOK = ['style' => 1, 'scene' => 0, 'lights' => 0];

    private function tree(string $visibility, ?int $opensAt = null): array
    {
        config(['alerts.external' => false]);
        $token = bin2hex(random_bytes(32));
        $point = hex2bin(
            '046b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296'
            .'4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5'
        );
        $tree = $this->postJson('/api/trees', self::LOOK + [
            'visibility' => $visibility, 'nickname' => 'EP测试松林', 'opensAt' => $opensAt,
            'publicKey' => base64_encode($point), 'ownerHash' => hash('sha256', $token),
            'collectiveOptIn' => true,
        ])->assertOk()->json();

        return [$tree, $token];
    }

    public function test_village_members_have_a_discovery_path_separate_from_share_links(): void
    {
        [$host, $hostKey] = $this->tree('public');
        [$tree, $key] = $this->tree('unlisted');
        $this->assertFalse($tree['collectiveOptIn']);
        $slug = $this->withToken($hostKey)->postJson('/api/villages', [
            'creatorTreeId' => $host['id'], 'name' => 'EP测试松林', 'visibility' => 'public',
        ])->assertOk()->json('village.slug');
        $url = '/api/villages/'.$slug;
        $mine = '/api/mine/'.$tree['id'];
        $this->withToken($key)->postJson($url.'/join', ['treeId' => $tree['id']])->assertOk();
        $this->flushHeaders()->getJson($url)->assertOk()
            ->assertJsonPath('trees.1.canVisit', false)->assertJsonPath('trees.1.nickname', null)
            ->assertJsonPath('trees.1.share', null);
        $this->getJson('/api/t/'.$tree['share'])->assertOk();
        $this->withToken($hostKey)->getJson($url)->assertOk()
            ->assertJsonPath('trees.1.share', $tree['share'])->assertJsonPath('trees.1.nickname', $tree['nickname']);

        $this->withToken($key)->patchJson($mine, self::LOOK + ['visibility' => 'private'])->assertOk();
        $this->withToken($hostKey)->getJson($url)->assertOk()
            ->assertJsonPath('trees.1.share', null)->assertJsonPath('trees.1.canVisit', false);
        $this->flushHeaders()->getJson('/api/t/'.$tree['share'])->assertForbidden();
        $this->withToken($key)->getJson($mine)->assertOk()->assertJsonPath('share', $tree['share']);
        $this->patchJson($mine, self::LOOK + ['visibility' => 'public'])->assertOk()
            ->assertJsonPath('collectiveOptIn', false);
        $this->flushHeaders()->getJson($url)->assertOk()->assertJsonPath('trees.1.share', $tree['share']);
    }

    public function test_hiding_and_restoring_refreshes_public_decoration_and_incremental_counts(): void
    {
        [$tree, $key] = $this->tree('public');
        $share = '/api/t/'.$tree['share'];
        $mine = '/api/mine/'.$tree['id'];
        $id = $this->postJson("$share/wishes", [
            'ornament' => 21, 'private' => false, 'content' => '松林见',
        ])->assertOk()->json('id');
        $collective = app(CollectiveService::class);
        $member = fn ($data) => collect($data['changed'] ?? $data['trees'])->firstWhere('share', $tree['share']);
        $initial = $member($collective->snapshot());
        $this->assertSame([21], $initial['ornaments']);
        $this->withToken($key)->patchJson("$mine/wishes/$id", ['hidden' => true])->assertOk();
        $this->flushHeaders()->getJson($share)->assertOk()->assertJsonCount(0, 'wishes');
        $this->getJson("$share/wishes/$id")->assertNotFound();
        $this->assertSame([], $member($collective->snapshot())['ornaments']);
        $this->assertSame(0, $member($collective->incremental($initial['updatedAt']))['wishCount']);
        $this->withToken($key)->getJson("$mine/wishes/$id")->assertOk()->assertJsonPath('content', '松林见');
        $this->patchJson("$mine/wishes/$id", ['hidden' => false])->assertOk();
        $this->flushHeaders()->getJson("$share/wishes/$id")->assertOk()->assertJsonPath('content', '松林见');
        $this->assertSame([21], $member($collective->snapshot())['ornaments']);
    }

    public function test_signature_has_its_own_deadline_and_does_not_open_the_letter(): void
    {
        $now = Carbon::parse('2030-12-24 00:00:00', 'UTC');
        $this->travelTo($now);
        [$tree] = $this->tree('unlisted', $now->timestamp + 3600);
        $share = '/api/t/'.$tree['share'];
        $wish = [
            'ornament' => 8, 'private' => false, 'content' => '冬日来信',
            'author' => '松树', 'revealMode' => 'scheduled',
        ];
        foreach ([null, $now->timestamp - 1, $now->timestamp] as $at) {
            $this->postJson("$share/wishes", $wish + ['revealAt' => $at])->assertUnprocessable();
        }
        $id = $this->postJson("$share/wishes", $wish + ['revealAt' => $now->timestamp + 60])->assertOk()->json('id');
        $this->getJson($share)->assertOk()->assertJsonPath('wishes.0.author', null);
        $this->travelTo($now->copy()->addMinute());
        $this->getJson($share)->assertOk()->assertJsonPath('wishes.0.author', '松树');
        $this->getJson("$share/wishes/$id")->assertStatus(423);
    }
}
