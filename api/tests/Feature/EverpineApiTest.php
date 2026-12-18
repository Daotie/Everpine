<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class EverpineApiTest extends TestCase
{
    private array $createdTreeIds = [];

    protected function tearDown(): void
    {
        if ($this->createdTreeIds) {
            DB::table('trees')->whereIn('id', $this->createdTreeIds)->delete();
            $this->createdTreeIds = [];
        }
        parent::tearDown();
    }

    private function generateTreeCredentials(): array
    {
        // Standard NIST P-256 (prime256v1) generator point G (uncompressed SEC1, 65 bytes).
        $rawPoint = hex2bin(
            '04'
            . '6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296'
            . '4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5'
        );
        $publicKey = base64_encode($rawPoint);
        $token = bin2hex(random_bytes(32));
        $ownerHash = hash('sha256', $token);
        return [$publicKey, $token, $ownerHash];
    }

    private function createTree(array $overrides = []): array
    {
        [$publicKey, $token, $ownerHash] = $this->generateTreeCredentials();
        $payload = array_merge([
            'style' => 0,
            'scene' => 0,
            'lights' => 0,
            'snow' => true,
            'sway' => true,
            'growth' => 'off',
            'nickname' => 'EP测试树',
            'greeting' => '欢迎挂上祝福',
            'opensAt' => null,
            'publicKey' => $publicKey,
            'ownerHash' => $ownerHash,
        ], $overrides);

        $res = $this->postJson('/api/trees', $payload)->assertOk();
        $tree = $res->json();
        $this->createdTreeIds[] = $tree['id'];
        return [$tree, $token];
    }

    public function test_tree_visibility_defaults_to_unlisted_and_preserves_explicit_choices(): void
    {
        [$tree, $token] = $this->createTree();
        $this->assertSame('unlisted', $tree['visibility']);
        $this->getJson('/api/t/' . $tree['share'])->assertOk()->assertJsonPath('visibility', 'unlisted');
        $this->withToken($token)->patchJson('/api/mine/' . $tree['id'], [
            'style' => 0, 'scene' => 0, 'lights' => 0, 'visibility' => 'public',
        ])->assertOk()->assertJsonPath('visibility', 'public');
        $this->patchJson('/api/mine/' . $tree['id'], [
            'style' => 1, 'scene' => 0, 'lights' => 0,
        ])->assertOk()->assertJsonPath('visibility', 'public');

        // Public tree is accessible via share link and includes noindex header.
        $this->getJson('/api/t/' . $tree['share'])
            ->assertOk()
            ->assertHeader('X-Robots-Tag', 'noindex, nofollow, noarchive')
            ->assertJsonPath('visibility', 'public');

        // Switch to unlisted: still accessible via share link.
        $this->withToken($token)->patchJson('/api/mine/' . $tree['id'], [
            'style' => 0, 'scene' => 0, 'lights' => 0, 'visibility' => 'unlisted',
        ])->assertOk()->assertJsonPath('visibility', 'unlisted');
        $this->getJson('/api/t/' . $tree['share'])->assertOk()->assertJsonPath('visibility', 'unlisted');

        // Switch to private: public share endpoints MUST return 403.
        $this->withToken($token)->patchJson('/api/mine/' . $tree['id'], [
            'style' => 0, 'scene' => 0, 'lights' => 0, 'visibility' => 'private',
        ])->assertOk()->assertJsonPath('visibility', 'private');

        $this->getJson('/api/t/' . $tree['share'])->assertForbidden();
        $this->postJson('/api/t/' . $tree['share'] . '/wishes', [
            'ornament' => 1, 'private' => false, 'content' => '试图绕过私密设置',
        ])->assertForbidden();

        // Owner can still access and hang wishes via authenticated mine endpoint.
        $this->withToken($token)->getJson('/api/mine/' . $tree['id'])
            ->assertOk()
            ->assertJsonPath('visibility', 'private');

        $wish = $this->withToken($token)->postJson('/api/mine/' . $tree['id'] . '/wishes', [
            'ornament' => 2,
            'paper' => 'starry-moon',
            'private' => false,
            'content' => '树主自己的私密树祝福',
        ])->assertOk()->json();

        $this->assertSame('starry-moon', $wish['paper']);
        $this->getJson('/api/t/' . $tree['share'] . '/wishes/' . $wish['id'])->assertForbidden();
        $this->withToken($token)->getJson('/api/mine/' . $tree['id'] . '/wishes/' . $wish['id'])
            ->assertOk()
            ->assertJsonPath('content', '树主自己的私密树祝福')
            ->assertJsonPath('paper', 'starry-moon');
    }

    public function test_stationery_persistence_and_public_content_filter(): void
    {
        [$tree] = $this->createTree();

        // Invalid stationery theme rejected.
        $this->postJson('/api/t/' . $tree['share'] . '/wishes', [
            'ornament' => 0, 'paper' => 'non-existent', 'private' => false, 'content' => '你好冬天',
        ])->assertUnprocessable();

        // External URL rejected with structured CONTENT_FILTERED error.
        $this->postJson('/api/t/' . $tree['share'] . '/wishes', [
            'ornament' => 0,
            'paper' => 'classic-christmas',
            'private' => false,
            'content' => '快点开 https://example.com 领取大礼！',
        ])->assertUnprocessable()
            ->assertJsonPath('code', 'CONTENT_FILTERED')
            ->assertJsonPath('category', 'external_link')
            ->assertJsonPath('appealable', true);

        // Normal text with email & version number succeeds and persists stationery theme.
        $res = $this->postJson('/api/t/' . $tree['share'] . '/wishes', [
            'ornament' => 5,
            'paper' => 'pine-botanical',
            'author' => '小雪',
            'private' => false,
            'content' => '今年升级到 PHP 8.3.37，记得发邮件到 winter@example.com 哦！',
        ])->assertOk()->json();

        $this->assertSame('pine-botanical', $res['paper']);
        $this->getJson('/api/t/' . $tree['share'] . '/wishes/' . $res['id'])
            ->assertOk()
            ->assertJsonPath('paper', 'pine-botanical');
    }

    public function test_e2ee_v2_envelope_and_owner_report_and_delete(): void
    {
        [$tree, $token] = $this->createTree();
        [$epk] = $this->generateTreeCredentials();

        // v2 envelope: 4-byte stationery header + 2 codepoints (8 bytes) + 16-byte GCM tag = 28 bytes
        $boxV2 = [
            'v' => 2,
            'epk' => $epk,
            'salt' => base64_encode(random_bytes(16)),
            'wrapped' => base64_encode(random_bytes(40)),
            'iv' => base64_encode(random_bytes(12)),
            'cipher' => base64_encode(random_bytes(28)),
        ];

        $wish = $this->postJson('/api/t/' . $tree['share'] . '/wishes', [
            'ornament' => 12,
            'paper' => null, // Encrypted inside box v2 for privacy
            'private' => true,
            'box' => $boxV2,
        ])->assertOk()->json();

        // Verify database stores no plaintext content.
        $dbWish = DB::table('wishes')->find($wish['id']);
        $this->assertNull($dbWish->content);
        $this->assertNull($dbWish->paper);

        // Owner reports wish WITHOUT plaintext opt-in -> reported_content must remain null.
        $report1 = $this->withToken($token)->postJson('/api/mine/' . $tree['id'] . '/wishes/' . $wish['id'] . '/report', [
            'category' => 'spam',
            'note' => '骚扰消息',
            'includePlaintext' => false,
            'plaintext' => 'should-not-be-stored',
        ])->assertOk()->json();
        $this->assertNull(DB::table('wish_reports')->find($report1['id'])->reported_content);

        // Owner reports wish WITH explicit plaintext opt-in.
        $report2 = $this->withToken($token)->postJson('/api/mine/' . $tree['id'] . '/wishes/' . $wish['id'] . '/report', [
            'category' => 'harassment',
            'note' => '主动附带明文证据',
            'includePlaintext' => true,
            'plaintext' => 'owner-opted-in-plaintext',
        ])->assertOk()->json();
        $this->assertSame('owner-opted-in-plaintext', DB::table('wish_reports')->find($report2['id'])->reported_content);

        // Owner permanently deletes the wish.
        $this->withToken($token)->deleteJson('/api/mine/' . $tree['id'] . '/wishes/' . $wish['id'])
            ->assertOk()
            ->assertJsonCount(0, 'wishes');
        $this->assertNull(DB::table('wishes')->find($wish['id']));
    }
}
