<?php

namespace Tests\Feature;

use App\Services\TotpService;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class CollectiveAndOpsTest extends TestCase
{
    private array $treeIds = [];
    private array $adminUsernames = [];

    protected function tearDown(): void
    {
        if ($this->treeIds) {
            DB::table('trees')->whereIn('id', $this->treeIds)->delete();
            $this->treeIds = [];
        }
        if ($this->adminUsernames) {
            DB::table('admins')->whereIn('username', $this->adminUsernames)->delete();
            $this->adminUsernames = [];
        }
        DB::table('site_settings')->whereIn('key', ['maintenance_mode', 'pause_tree_creation', 'pause_wish_submission', 'announcement'])->delete();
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
            'style' => 2,
            'scene' => 1,
            'lights' => 0,
            'nickname' => 'EP测试共生树',
            'visibility' => 'public',
            'collectiveOptIn' => true,
            'publicKey' => $pub,
            'ownerHash' => $hash,
            'opensAt' => null,
        ], $overrides))->assertOk()->json();
        $this->treeIds[] = $res['id'];
        return [$res, $token];
    }

    public function test_collective_join_update_opt_out_and_privacy_isolation(): void
    {
        [$t1, $tok1] = $this->makeTree(['nickname' => 'EP测试共生一', 'style' => 3]);
        [$t2, $tok2] = $this->makeTree(['nickname' => 'EP测试共生二', 'style' => 7]);
        // Private tree attempting collectiveOptIn=true MUST be rejected/excluded from Collective
        [$priv] = $this->makeTree(['nickname' => 'EP测试私密不入', 'visibility' => 'private', 'collectiveOptIn' => true]);
        [$unlisted] = $this->makeTree(['nickname' => 'EP测试仅链不入', 'visibility' => 'unlisted', 'collectiveOptIn' => true]);

        $this->assertTrue($t1['collectiveOptIn']);
        $this->assertNotNull($t1['collectiveSlot']);
        $this->assertNotNull($t2['collectiveSlot']);
        $this->assertFalse($priv['collectiveOptIn']);
        $this->assertNull($priv['collectiveSlot']);
        $this->assertFalse($unlisted['collectiveOptIn']);
        $this->assertNull($unlisted['collectiveSlot']);

        $snap = $this->getJson('/api/collective')->assertOk()->json();
        $shares = array_column($snap['trees'], 'share');
        $this->assertContains($t1['share'], $shares);
        $this->assertContains($t2['share'], $shares);
        $this->assertNotContains($priv['share'], $shares);
        $this->assertNotContains($unlisted['share'], $shares);

        // Privacy invariant: internal tree UUID must NEVER appear in public collective response
        $this->assertStringNotContainsString($t1['id'], json_encode($snap));

        // Edit style on t1 -> keeps exact same stable slot and reflects new style immediately
        $origSlot1 = $t1['collectiveSlot'];
        $this->withToken($tok1)->patchJson('/api/mine/' . $t1['id'], [
            'style' => 11, 'scene' => 2, 'lights' => 1, 'visibility' => 'public', 'collectiveOptIn' => true,
        ])->assertOk()->assertJsonPath('collectiveSlot', $origSlot1);

        $snap2 = $this->getJson('/api/collective')->assertOk()->json();
        $found1 = collect($snap2['trees'])->firstWhere('share', $t1['share']);
        $this->assertSame(11, $found1['style']);
        $this->assertSame($origSlot1, $found1['slot']);

        // Opt-out t1 -> synchronously removed from Collective and slot freed for next tree!
        $this->withToken($tok1)->patchJson('/api/mine/' . $t1['id'], [
            'style' => 11, 'scene' => 2, 'lights' => 1, 'visibility' => 'public', 'collectiveOptIn' => false,
        ])->assertOk()->assertJsonPath('collectiveSlot', null);

        $snap3 = $this->getJson('/api/collective')->assertOk()->json();
        $this->assertNotContains($t1['share'], array_column($snap3['trees'], 'share'));
        // t2 keeps its original slot without reshuffling
        $found2 = collect($snap3['trees'])->firstWhere('share', $t2['share']);
        $this->assertSame($t2['collectiveSlot'], $found2['slot']);

        // New tree t3 cleanly backfills freed slot origSlot1
        [$t3] = $this->makeTree(['nickname' => 'EP测试补位树', 'style' => 5]);
        $this->assertSame($origSlot1, $t3['collectiveSlot']);
    }

    public function test_ops_control_center_isolation_totp_2fa_metrics_and_e2ee_privacy(): void
    {
        // Unauthenticated users MUST be blocked from every ops endpoint
        $this->getJson('/api/ops/overview')->assertUnauthorized();
        $this->getJson('/api/ops/trees')->assertUnauthorized();
        $this->getJson('/api/ops/wishes')->assertUnauthorized();
        $this->getJson('/api/ops/security')->assertUnauthorized();
        $this->getJson('/api/ops/backups')->assertUnauthorized();

        // Create admin via CLI (no public registration)
        $username = 'ep_test_ops_' . substr(bin2hex(random_bytes(4)), 0, 8);
        $password = 'VeryStrong#OpsPass2026!';
        $this->adminUsernames[] = $username;

        $exit = Artisan::call('everpine:create-admin', [
            'username' => $username,
            '--role' => 'superadmin',
            '--password' => $password,
        ]);
        $this->assertSame(0, $exit);

        // Wrong password fails cleanly
        $this->postJson('/api/ops/auth/login', [
            'username' => $username,
            'password' => 'WrongPassword123!',
        ])->assertUnauthorized();

        // Correct password succeeds and returns bearer session token
        $login = $this->postJson('/api/ops/auth/login', [
            'username' => $username,
            'password' => $password,
        ])->assertOk()->json();
        $opsToken = $login['token'];

        $news = trim(file_get_contents(base_path('../web/src/ops/december.txt')));
        $this->assertGreaterThan(240, mb_strlen($news));
        $this->withToken($opsToken)->patchJson('/api/ops/settings', ['announcement' => $news])->assertOk();
        $this->getJson('/api/site-status')->assertJsonPath('announcement', $news);
        $this->withToken($opsToken)->patchJson('/api/ops/settings', ['announcement' => str_repeat('长', 4001)])->assertUnprocessable();
        $this->getJson('/api/site-status')->assertJsonPath('announcement', $news);
        $this->withToken($opsToken)->patchJson('/api/ops/settings', ['announcement' => ''])->assertOk();
        $this->getJson('/api/site-status')->assertJsonPath('announcement', '');

        // Enable TOTP 2FA and verify login enforces valid 6-digit TOTP
        $setup = $this->withToken($opsToken)->postJson('/api/ops/auth/totp/setup')->assertOk()->json();
        $totp = new TotpService();
        $validCode = $totp->codeAt($setup['secret'], time());
        $this->withToken($opsToken)->postJson('/api/ops/auth/totp/enable', ['code' => '000000'])->assertUnprocessable();
        $this->withToken($opsToken)->postJson('/api/ops/auth/totp/enable', ['code' => $validCode])->assertOk()->assertJsonPath('totpEnabled', true);

        // Login without TOTP code MUST fail with totpRequired: true
        $this->postJson('/api/ops/auth/login', ['username' => $username, 'password' => $password])
            ->assertUnauthorized()
            ->assertJsonPath('totpRequired', true);

        // Login with valid TOTP code succeeds
        $login2 = $this->postJson('/api/ops/auth/login', [
            'username' => $username,
            'password' => $password,
            'totp' => $totp->codeAt($setup['secret'], time()),
        ])->assertOk()->json();
        $opsToken = $login2['token'];

        // Create a tree with 1 public wish and 1 E2EE private wish
        [$tree] = $this->makeTree(['nickname' => 'EP测试运维核验']);
        $this->postJson('/api/t/' . $tree['share'] . '/wishes', [
            'ornament' => 1, 'paper' => 'classic-christmas', 'private' => false, 'content' => '公开测试祝福',
        ])->assertOk();
        [$epk] = $this->creds();
        $this->postJson('/api/t/' . $tree['share'] . '/wishes', [
            'ornament' => 2,
            'paper' => null,
            'private' => true,
            'box' => [
                'v' => 2,
                'epk' => $epk,
                'salt' => base64_encode(random_bytes(16)),
                'wrapped' => base64_encode(random_bytes(40)),
                'iv' => base64_encode(random_bytes(12)),
                'cipher' => base64_encode(random_bytes(28)),
            ],
        ])->assertOk();

        // Admin overview & metrics collection
        $this->withToken($opsToken)->postJson('/api/ops/metrics/collect')->assertOk();
        $overview = $this->withToken($opsToken)->getJson('/api/ops/overview')->assertOk()->json();
        $this->assertTrue($overview['live']['application']['mysql']['ready']);
        $this->assertGreaterThanOrEqual(1, $overview['business']['totalTrees']);
        $this->assertGreaterThanOrEqual(1, $overview['business']['encryptedWishes']);

        // E2EE INVARIANT: Admin wishes list MUST NOT return private plaintext or ciphertext box
        $privList = $this->withToken($opsToken)->getJson('/api/ops/wishes?scope=private')->assertOk()->json();
        $privWish = collect($privList['wishes'])->firstWhere('treeId', $tree['id']);
        $this->assertNotNull($privWish);
        $this->assertTrue($privWish['private']);
        $this->assertNull($privWish['contentPreview']);
        $this->assertArrayNotHasKey('box', $privWish);
        $this->assertArrayNotHasKey('attachmentKinds', $privWish);

        // Dangerous operation (delete tree) requires confirmPassword!
        $this->withToken($opsToken)->deleteJson('/api/ops/trees/' . $tree['id'], ['confirmPassword' => 'wrong'])->assertForbidden();
        $this->withToken($opsToken)->deleteJson('/api/ops/trees/' . $tree['id'], ['confirmPassword' => $password])->assertOk();

        // Logout revokes token immediately
        $this->withToken($opsToken)->postJson('/api/ops/auth/logout')->assertOk();
        $this->withToken($opsToken)->getJson('/api/ops/overview')->assertUnauthorized();
    }
}
