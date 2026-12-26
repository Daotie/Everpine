<?php

namespace Tests\Feature;

use App\Services\SiteSettingsService;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

final class NewYearFireworkTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        app(SiteSettingsService::class)->update(['feature_flags' => ['new_year_activity' => true]]);
    }

    private function point(): string
    {
        return base64_encode(hex2bin(
            '04'
            .'6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296'
            .'4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5'
        ));
    }

    private function tree(int $year = 2027): array
    {
        $id = (string) Str::uuid();
        $token = Str::random(48);
        DB::table('trees')->insert([
            'id' => $id, 'share' => bin2hex(random_bytes(16)),
            'owner_hash' => hash('sha256', $token), 'public_key' => $this->point(),
            'nickname' => '元旦测试空间', 'style' => 0, 'scene' => 0, 'lights' => 0,
            'visibility' => 'public', 'year' => $year, 'accepting' => true,
            'created_at' => now()->utc(), 'updated_at' => now()->utc(),
        ]);

        return [DB::table('trees')->find($id), $token];
    }

    private function design(): array
    {
        return ['color' => '#ffcc66', 'shape' => 'heart', 'type' => 'burst', 'size' => 2,
            'effect' => 'glow', 'x' => 0.15, 'y' => 0.8, 'z' => -0.2, 'seed' => 42, 'text' => null];
    }

    public function test_owner_can_store_firework_and_public_share_hides_locked_message(): void
    {
        [$tree, $token] = $this->tree();
        $launch = time() + 3600;
        $response = $this->postJson('/api/new-year/2027/space/'.$tree->share.'/fireworks', [
            'design' => $this->design(), 'author' => '朋友', 'private' => false,
            'content' => '元旦快乐', 'launchAt' => $launch, 'messageRevealAt' => $launch,
        ])->assertOk()->json();
        $this->assertSame($launch, $response['launchAt']);
        $this->assertNull($response['content']);
        $this->getJson('/api/new-year/2027/space/'.$tree->share)
            ->assertOk()->assertJsonPath('year', 2027)->assertJsonCount(0, 'fireworks');
        $this->withToken($token)->getJson('/api/new-year/2027/mine/'.$tree->id.'/fireworks')
            ->assertOk()->assertJsonPath('fireworks.0.messageUnlocked', false)->assertJsonPath('fireworks.0.content', null);
    }

    public function test_new_year_activity_is_denied_when_flag_is_explicitly_disabled(): void
    {
        app(SiteSettingsService::class)->update(['feature_flags' => ['new_year_activity' => false]]);
        [$tree] = $this->tree();
        $this->getJson('/api/new-year/2027/space/'.$tree->share)->assertForbidden();
    }

    public function test_creating_a_2027_space_is_denied_when_new_year_activity_is_disabled(): void
    {
        app(SiteSettingsService::class)->update(['feature_flags' => ['new_year_activity' => false]]);

        $this->postJson('/api/trees', [
            'nickname' => '测试元旦空间', 'style' => 0, 'scene' => 0, 'lights' => 0,
            'year' => 2027, 'visibility' => 'unlisted', 'publicKey' => $this->point(),
            'ownerHash' => str_repeat('a', 64),
        ])->assertStatus(503);
    }

    public function test_regular_space_creation_without_an_explicit_year_is_not_blocked_by_the_new_year_flag(): void
    {
        app(SiteSettingsService::class)->update(['feature_flags' => ['new_year_activity' => false]]);

        $this->postJson('/api/trees', [
            'nickname' => '普通节日空间', 'style' => 0, 'scene' => 0, 'lights' => 0,
            'visibility' => 'unlisted', 'publicKey' => $this->point(),
            'ownerHash' => str_repeat('b', 64),
        ])->assertOk();
    }

    public function test_new_year_activity_is_denied_when_flag_is_missing_or_malformed(): void
    {
        [$tree] = $this->tree();
        app(SiteSettingsService::class)->update(['feature_flags' => []]);
        $this->getJson('/api/new-year/2027/space/'.$tree->share)->assertForbidden();

        app(SiteSettingsService::class)->update(['feature_flags' => 'invalid']);
        $this->getJson('/api/new-year/2027/space/'.$tree->share)->assertForbidden();

        app(SiteSettingsService::class)->update(['feature_flags' => ['new_year_activity' => 'false']]);
        $this->getJson('/api/new-year/2027/space/'.$tree->share)->assertForbidden();
    }

    public function test_interactive_fireworks_are_rejected_until_they_have_a_separate_feed(): void
    {
        [$tree] = $this->tree();
        $this->postJson('/api/new-year/2027/space/'.$tree->share.'/fireworks', [
            'design' => $this->design(), 'private' => false, 'content' => '互动烟花', 'mode' => 'interactive',
        ])->assertUnprocessable();
    }

    public function test_firework_submission_rechecks_accepting_state_inside_the_write_transaction(): void
    {
        [$tree] = $this->tree();
        DB::table('trees')->where('id', $tree->id)->update(['accepting' => false]);

        $this->postJson('/api/new-year/2027/space/'.$tree->share.'/fireworks', [
            'design' => $this->design(), 'private' => false, 'content' => '元旦快乐',
        ])->assertStatus(409);
        $this->assertSame(0, DB::table('new_year_fireworks')->where('tree_id', $tree->id)->count());
    }

    public function test_public_fireworks_are_paginated_and_locked_schedules_are_not_returned(): void
    {
        [$tree] = $this->tree();
        $now = now()->utc();
        for ($i = 0; $i < 51; $i++) {
            DB::table('new_year_fireworks')->insert([
                'id' => (string) Str::uuid(), 'tree_id' => $tree->id, 'campaign_year' => 2027,
                'design' => json_encode($this->design(), JSON_THROW_ON_ERROR), 'private' => false,
                'mode' => 'formal', 'content' => '公开祝福 '.$i, 'created_at' => $now->copy()->addSeconds($i),
                'updated_at' => $now->copy()->addSeconds($i),
            ]);
        }
        DB::table('new_year_fireworks')->insert([
            'id' => (string) Str::uuid(), 'tree_id' => $tree->id, 'campaign_year' => 2027,
            'design' => json_encode($this->design(), JSON_THROW_ON_ERROR), 'private' => false,
            'mode' => 'formal', 'content' => '未来祝福',
            'launch_at' => now()->utc()->addDay(), 'created_at' => $now->copy()->addSeconds(60),
            'updated_at' => $now->copy()->addSeconds(60),
        ]);

        $this->getJson('/api/new-year/2027/space/'.$tree->share)
            ->assertOk()->assertJsonCount(50, 'fireworks')->assertJsonPath('hasMore', true);
        $this->getJson('/api/new-year/2027/space/'.$tree->share.'?page=2')
            ->assertOk()->assertJsonCount(1, 'fireworks')->assertJsonPath('hasMore', false);
    }

    public function test_owner_fireworks_are_paginated_in_bounded_batches(): void
    {
        [$tree, $token] = $this->tree();
        $now = now()->utc();
        for ($i = 0; $i < 11; $i++) {
            DB::table('new_year_fireworks')->insert([
                'id' => (string) Str::uuid(), 'tree_id' => $tree->id, 'campaign_year' => 2027,
                'design' => json_encode($this->design(), JSON_THROW_ON_ERROR), 'private' => false,
                'mode' => 'formal', 'content' => '祝福 '.$i, 'created_at' => $now->copy()->addSeconds($i),
                'updated_at' => $now->copy()->addSeconds($i),
            ]);
        }
        $this->withToken($token)->getJson('/api/new-year/2027/mine/'.$tree->id.'/fireworks')
            ->assertOk()->assertJsonCount(10, 'fireworks')->assertJsonPath('hasMore', true)
            ->assertJsonPath('fireworks.0.content', '祝福 0');
        $this->withToken($token)->getJson('/api/new-year/2027/mine/'.$tree->id.'/fireworks?page=2')
            ->assertOk()->assertJsonCount(1, 'fireworks')->assertJsonPath('hasMore', false);
    }

    public function test_private_firework_requires_envelope_and_wrong_tree_year_is_rejected(): void
    {
        [$tree] = $this->tree();
        $this->postJson('/api/new-year/2027/space/'.$tree->share.'/fireworks', [
            'design' => $this->design(), 'private' => true,
        ])->assertUnprocessable();
        [$old] = $this->tree(2026);
        $this->getJson('/api/new-year/2027/space/'.$old->share)->assertNotFound();
    }

    public function test_private_firework_accepts_existing_e2ee_box_sizes_and_only_owner_receives_box(): void
    {
        [$tree, $token] = $this->tree();
        $box = [
            'epk' => $this->point(),
            'salt' => base64_encode(random_bytes(16)),
            'wrapped' => base64_encode(random_bytes(40)),
            'iv' => base64_encode(random_bytes(12)),
            'cipher' => base64_encode(random_bytes(4096 + 16)),
            'v' => 3,
        ];
        $created = $this->postJson('/api/new-year/2027/space/'.$tree->share.'/fireworks', [
            'design' => $this->design(), 'private' => true, 'box' => $box,
        ])->assertOk()->assertJsonPath('private', true)->assertJsonPath('box', null)->json();

        $this->getJson('/api/new-year/2027/space/'.$tree->share)
            ->assertOk()->assertJsonPath('fireworks.0.box', null)->assertJsonPath('fireworks.0.content', null);
        $this->withToken($token)->getJson('/api/new-year/2027/mine/'.$tree->id.'/fireworks')
            ->assertOk()->assertJsonPath('fireworks.0.id', $created['id'])->assertJsonPath('fireworks.0.box.v', 3);

        $box['cipher'] = base64_encode(random_bytes(4100 + 16));
        $this->postJson('/api/new-year/2027/space/'.$tree->share.'/fireworks', [
            'design' => $this->design(), 'private' => true, 'box' => $box,
        ])->assertUnprocessable();

        $box['v'] = 2;
        $box['cipher'] = base64_encode(random_bytes(4004 + 16));
        $this->postJson('/api/new-year/2027/space/'.$tree->share.'/fireworks', [
            'design' => $this->design(), 'private' => true, 'box' => $box,
        ])->assertOk();

        $box['cipher'] = base64_encode(random_bytes(4008 + 16));
        $this->postJson('/api/new-year/2027/space/'.$tree->share.'/fireworks', [
            'design' => $this->design(), 'private' => true, 'box' => $box,
        ])->assertUnprocessable();
    }

    public function test_public_feed_redacts_private_firework_author_and_text_design(): void
    {
        [$tree, $token] = $this->tree();
        $design = $this->design();
        $design['shape'] = 'text';
        $design['text'] = '秘密口令';
        $box = [
            'epk' => $this->point(),
            'salt' => base64_encode(random_bytes(16)),
            'wrapped' => base64_encode(random_bytes(40)),
            'iv' => base64_encode(random_bytes(12)),
            'cipher' => base64_encode(random_bytes(4096 + 16)),
            'v' => 3,
        ];
        $created = $this->postJson('/api/new-year/2027/space/'.$tree->share.'/fireworks', [
            'design' => $design, 'author' => '真实署名', 'private' => true, 'box' => $box,
        ])->assertOk()->assertJsonPath('author', null)->assertJsonPath('design.text', null)->json();

        $this->getJson('/api/new-year/2027/space/'.$tree->share)
            ->assertOk()
            ->assertJsonPath('fireworks.0.id', $created['id'])
            ->assertJsonPath('fireworks.0.author', null)
            ->assertJsonPath('fireworks.0.design.shape', 'chrysanthemum')
            ->assertJsonPath('fireworks.0.design.text', null)
            ->assertJsonPath('fireworks.0.box', null)
            ->assertJsonPath('fireworks.0.content', null);

        $this->withToken($token)->getJson('/api/new-year/2027/mine/'.$tree->id.'/fireworks')
            ->assertOk()
            ->assertJsonPath('fireworks.0.author', '真实署名')
            ->assertJsonPath('fireworks.0.design.text', '秘密口令')
            ->assertJsonPath('fireworks.0.box.v', 3);
    }

    public function test_owner_can_withdraw_firework_without_exposing_plaintext(): void
    {
        [$tree, $token] = $this->tree();
        $created = $this->postJson('/api/new-year/2027/space/'.$tree->share.'/fireworks', [
            'design' => $this->design(), 'private' => false, 'content' => '要撤回的祝福',
        ])->assertOk()->json();
        $this->withToken($token)->deleteJson('/api/new-year/2027/mine/'.$tree->id.'/fireworks/'.$created['id'])
            ->assertOk()->assertJsonPath('withdrawn', true);
        $this->getJson('/api/new-year/2027/space/'.$tree->share)->assertOk()->assertJsonCount(0, 'fireworks');
    }

    public function test_private_firework_can_be_reported_without_uploading_plaintext(): void
    {
        [$tree, $token] = $this->tree();
        $box = [
            'epk' => $this->point(),
            'salt' => base64_encode(random_bytes(16)),
            'wrapped' => base64_encode(random_bytes(40)),
            'iv' => base64_encode(random_bytes(12)),
            'cipher' => base64_encode(random_bytes(4096 + 16)),
            'v' => 3,
        ];
        $firework = $this->postJson('/api/new-year/2027/space/'.$tree->share.'/fireworks', [
            'design' => $this->design(), 'private' => true, 'box' => $box,
        ])->assertOk()->json();

        $report = $this->postJson('/api/new-year/2027/space/'.$tree->share.'/fireworks/'.$firework['id'].'/report', [
            'category' => 'harassment', 'includePlaintext' => false,
        ])->assertOk()->assertJsonPath('recorded', true)->assertJsonPath('status', 'open')->json();
        $this->assertNull(DB::table('wish_reports')->where('id', $report['id'])->value('reported_content'));
        $this->withToken($token)->getJson('/api/new-year/2027/mine/'.$tree->id.'/fireworks/'.$firework['id'].'/report')
            ->assertOk()->assertJsonPath('status', 'open');

        $this->postJson('/api/new-year/2027/space/'.$tree->share.'/fireworks/'.$firework['id'].'/report', [
            'category' => 'harassment', 'includePlaintext' => true,
        ])->assertUnprocessable();
    }

    public function test_public_revealed_firework_report_includes_text_only_after_explicit_opt_in(): void
    {
        [$tree] = $this->tree();
        $firework = $this->postJson('/api/new-year/2027/space/'.$tree->share.'/fireworks', [
            'design' => $this->design(), 'private' => false, 'content' => '可主动附上的公开祝福',
        ])->assertOk()->json();

        $report = $this->postJson('/api/new-year/2027/space/'.$tree->share.'/fireworks/'.$firework['id'].'/report', [
            'category' => 'abusive', 'note' => '请检查措辞', 'includePlaintext' => true,
        ])->assertOk()->assertJsonPath('status', 'open')->json();
        $this->assertSame('可主动附上的公开祝福', DB::table('wish_reports')->where('id', $report['id'])->value('reported_content'));
    }
}
