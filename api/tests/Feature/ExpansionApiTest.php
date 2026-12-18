<?php

namespace Tests\Feature;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class ExpansionApiTest extends TestCase
{
    private array $treeIds = [];
    private array $capsuleIds = [];
    private array $villageIds = [];
    private array $adminUsers = [];

    protected function tearDown(): void
    {
        if ($this->villageIds) {
            DB::table('villages')->whereIn('id', $this->villageIds)->delete();
            $this->villageIds = [];
        }
        if ($this->treeIds) {
            DB::table('trees')->whereIn('id', $this->treeIds)->delete();
            $this->treeIds = [];
        }
        if ($this->capsuleIds) {
            DB::table('capsules')->whereIn('id', $this->capsuleIds)->delete();
            $this->capsuleIds = [];
        }
        if ($this->adminUsers) {
            DB::table('admins')->whereIn('username', $this->adminUsers)->delete();
            $this->adminUsers = [];
        }
        DB::table('feedback_reports')->where('title', 'like', 'EP测试%')->delete();
        parent::tearDown();
    }

    private function creds(): array
    {
        $rawPoint = hex2bin(
            '04'
            . '6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296'
            . '4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5'
        );
        $token = bin2hex(random_bytes(32));
        return [base64_encode($rawPoint), $token, hash('sha256', $token)];
    }

    private function makeTree(array $overrides = []): array
    {
        [$pub, $token, $hash] = $this->creds();
        $res = $this->postJson('/api/trees', array_merge([
            'style' => 0, 'scene' => 0, 'lights' => 0,
            'nickname' => 'EP测试扩展树', 'visibility' => 'public',
            'publicKey' => $pub, 'ownerHash' => $hash, 'opensAt' => null,
        ], $overrides))->assertOk()->json();
        $this->treeIds[] = $res['id'];
        return [$res, $token];
    }

    public function test_ceremony_status_changelog_and_feedback(): void
    {
        $cer = $this->getJson('/api/ceremony')->assertOk()->json();
        $this->assertTrue($cer['enabled']);
        $this->assertIsInt($cer['ceremonyAt']);
        $this->assertGreaterThan(1700000000, $cer['serverTime']);

        $status = $this->getJson('/api/status')->assertOk()->json();
        $this->assertSame('operational', $status['overall']);
        // Security invariant: public /status MUST NOT expose internal IPs or PHP/MySQL versions
        $raw = json_encode($status);
        $this->assertStringNotContainsString('192.0.2.42', $raw);
        $this->assertStringNotContainsString('8.4.11', $raw);

        $this->getJson('/api/changelog')->assertOk()
            ->assertJsonPath('releases.0.version', config('everpine.app_version'))
            ->assertJsonPath('releases.1.version', '3.6.0')
            ->assertJsonPath('releases.2.version', '3.5.0')
            ->assertJsonPath('releases.3.version', '3.4.0');
        $this->postJson('/api/feedback', [
            'category' => 'suggestion',
            'title' => 'EP测试建议',
            'description' => '希望增加更多冬日小镇主题。',
        ])->assertOk()->assertJsonPath('recorded', true);
    }

    public function test_gift_wrap_sender_edit_withdraw_delayed_reveal_and_thank_you_reply(): void
    {
        // Locked tree (opens in 1 hour) -> supports sender edit/withdraw and delayed reveal
        [$lockedTree, $ownerTok] = $this->makeTree(['opensAt' => time() + 3600]);
        $senderToken = bin2hex(random_bytes(32));

        $w = $this->postJson('/api/t/' . $lockedTree['share'] . '/wishes', [
            'ornament' => 5,
            'paper' => 'classic-christmas',
            'wrap' => 'burgundy-champagne',
            'wrapCustom' => ['ribbon' => 'gold', 'seal' => 'wax'],
            'format' => 'rich',
            'author' => '神秘好友',
            'revealMode' => 'on_open',
            'senderTokenHash' => hash('sha256', $senderToken),
            'private' => false,
            'content' => '修改前的定时祝福',
        ])->assertOk()->json();

        // Delayed identity reveal MUST NOT leak author before opensAt
        $treeView = $this->getJson('/api/t/' . $lockedTree['share'])->assertOk()->json();
        $this->assertNull($treeView['wishes'][0]['author']);
        $this->assertSame('burgundy-champagne', $treeView['wishes'][0]['wrap']);

        // Wrong sender token cannot edit (prevents IDOR)
        $this->withHeaders(['X-Sender-Token' => bin2hex(random_bytes(32))])
            ->putJson('/api/wishes/' . $w['id'] . '/sender', ['content' => '非法篡改'])
            ->assertForbidden();

        // Valid sender token edits and then withdraws before opening
        $this->withHeaders(['X-Sender-Token' => $senderToken])
            ->putJson('/api/wishes/' . $w['id'] . '/sender', ['content' => '修改后的定时祝福'])
            ->assertOk();
        $this->withHeaders(['X-Sender-Token' => $senderToken])
            ->deleteJson('/api/wishes/' . $w['id'] . '/sender')
            ->assertOk()->assertJsonPath('withdrawn', true);

        // Unlocked tree -> owner can send thank-you reply and anonymous sender can read it via X-Sender-Token
        [$openTree, $openTok] = $this->makeTree(['opensAt' => null]);
        $senderToken2 = bin2hex(random_bytes(32));
        $w2 = $this->postJson('/api/t/' . $openTree['share'] . '/wishes', [
            'ornament' => 2, 'private' => false, 'content' => '祝你冬天快乐',
            'senderTokenHash' => hash('sha256', $senderToken2),
        ])->assertOk()->json();

        $this->withToken($openTok)->postJson('/api/mine/' . $openTree['id'] . '/wishes/' . $w2['id'] . '/reply', [
            'paper' => 'warm-handwritten', 'private' => false, 'content' => '收到啦，非常感动！',
        ])->assertOk();

        // Unauthorized visitor cannot view replies
        $this->flushHeaders()->getJson('/api/wishes/' . $w2['id'] . '/replies')->assertForbidden();
        // Sender with X-Sender-Token CAN view thank-you reply without revealing identity
        $this->withHeaders(['X-Sender-Token' => $senderToken2])
            ->getJson('/api/wishes/' . $w2['id'] . '/replies')
            ->assertOk()
            ->assertJsonPath('replies.0.content', '收到啦，非常感动！');
    }

    public function test_media_upload_security_rejects_svg_and_stores_png_and_e2ee_blobs(): void
    {
        [$tree, $tok] = $this->makeTree(['opensAt' => null]);

        // Malicious SVG pretending to be PNG MUST be rejected
        $svg = UploadedFile::fake()->createWithContent('evil.png', '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
        $this->post('/api/media/upload', [
            'treeShare' => $tree['share'],
            'kind' => 'image',
            'encrypted' => '0',
            'file' => $svg,
        ], ['Accept' => 'application/json'])->assertUnprocessable();

        // Valid 1x1 PNG succeeds
        $pngBytes = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==');
        $png = UploadedFile::fake()->createWithContent('photo.png', $pngBytes);
        $uploaded = $this->post('/api/media/upload', [
            'treeShare' => $tree['share'],
            'kind' => 'image',
            'encrypted' => '0',
            'file' => $png,
        ], ['Accept' => 'application/json'])->assertOk()->json();
        $this->assertSame('image/png', $uploaded['mime']);

        // E2EE encrypted attachment stores opaque binary and requires owner auth to download
        $enc = UploadedFile::fake()->createWithContent('secret.bin', random_bytes(256));
        $encRes = $this->post('/api/media/upload', [
            'treeShare' => $tree['share'],
            'kind' => 'audio',
            'encrypted' => '1',
            'durationSec' => 12,
            'file' => $enc,
        ], ['Accept' => 'application/json'])->assertOk()->json();

        $this->get('/api/media/' . $encRes['id'])->assertForbidden();
        $this->withToken($tok)->get('/api/media/' . $encRes['id'])->assertOk();
    }

    public function test_time_capsules_and_everpine_village_workflow(): void
    {
        // Time Capsule
        [$pub, $capTok, $capHash] = $this->creds();
        $cap = $this->postJson('/api/capsules', [
            'kind' => 'future_self',
            'author' => '2026的我',
            'paper' => 'starry-moon',
            'wrap' => 'deep-starry',
            'private' => false,
            'content' => '给 2027 年自己的时间胶囊',
            'opensAt' => time() + 7200,
            'publicKey' => $pub,
            'ownerHash' => $capHash,
        ])->assertOk()->json();
        $this->capsuleIds[] = $cap['id'];

        $this->getJson('/api/capsules/' . $cap['share'] . '/open')->assertStatus(423);
        $this->withToken($capTok)->patchJson('/api/capsules/mine/' . $cap['id'], [
            'content' => '更新后的 2027 胶囊',
        ])->assertOk();
        $this->withToken($capTok)->deleteJson('/api/capsules/mine/' . $cap['id'])->assertOk();
        $this->getJson('/api/capsules/' . $cap['share'])->assertNotFound();

        // Everpine Village
        [$creatorTree, $creatorTok] = $this->makeTree(['nickname' => 'EP测试村长']);
        [$memberTree, $memberTok] = $this->makeTree(['nickname' => 'EP测试村民']);

        $v = $this->withToken($creatorTok)->postJson('/api/villages', [
            'name' => 'EP测试冬日小镇',
            'description' => '高三二班专属冬日小镇',
            'theme' => 'alpine',
            'visibility' => 'approval',
            'creatorTreeId' => $creatorTree['id'],
        ])->assertOk()->json();
        $slug = $v['village']['slug'];
        $this->villageIds[] = DB::table('villages')->where('slug', $slug)->value('id');

        // Member joins -> pending approval
        $join = $this->withToken($memberTok)->postJson('/api/villages/' . $slug . '/join', [
            'treeId' => $memberTree['id'],
        ])->assertOk()->json();
        $this->assertSame('pending', $join['status']);

        // Creator approves pending member
        $vAdmin = $this->withToken($creatorTok)->getJson('/api/villages/' . $slug)->assertOk()->json();
        $pendingId = $vAdmin['pendingMembers'][0]['memberId'];
        $this->withToken($creatorTok)->postJson('/api/villages/' . $slug . '/members/' . $pendingId, [
            'action' => 'approve',
        ])->assertOk();

        $vAfter = $this->getJson('/api/villages/' . $slug)->assertOk()->json();
        $this->assertSame(2, $vAfter['village']['memberCount']);

        // Member leaves synchronously
        $this->withToken($memberTok)->postJson('/api/villages/' . $slug . '/leave', [
            'treeId' => $memberTree['id'],
        ])->assertOk();
        $this->assertSame(1, $this->getJson('/api/villages/' . $slug)->assertOk()->json('village.memberCount'));
    }

    public function test_ops_v2_cost_capacity_version_and_migration_endpoints(): void
    {
        $u = 'ep_ops_v2_' . substr(bin2hex(random_bytes(4)), 0, 8);
        $p = 'Strong#OpsV2Pass2026!';
        $this->adminUsers[] = $u;
        Artisan::call('everpine:create-admin', ['username' => $u, '--role' => 'superadmin', '--password' => $p]);

        $tok = $this->postJson('/api/ops/auth/login', ['username' => $u, 'password' => $p])->assertOk()->json('token');

        $this->withToken($tok)->getJson('/api/ops/cost')->assertOk()->assertJsonPath('configured', false);
        $this->withToken($tok)->getJson('/api/ops/capacity')->assertOk()->assertJsonStructure(['disk', 'databaseSizeMb', 'forecast']);
        $this->withToken($tok)->getJson('/api/ops/version')->assertOk()->assertJsonPath('appVersion', '3.7.0');
        $this->withToken($tok)->getJson('/api/ops/migration-readiness')->assertOk()->assertJsonPath('cloudLockIn', 'none');
    }
}
