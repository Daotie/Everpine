<?php

namespace Tests\Feature;

use App\Http\Controllers\OpsController;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class ReleaseClockTest extends TestCase
{
    use DatabaseTransactions;

    private int $at;
    private string $owner;
    private string $sender;
    private string $pub;

    protected function setUp(): void
    {
        parent::setUp();
        if (DB::connection()->getDriverName() === 'sqlite' && DB::connection()->getDatabaseName() === ':memory:') {
            $this->artisan('migrate')->assertSuccessful();
        }
        config(['alerts.external' => false]);
        $this->at = Carbon::parse('2030-12-24 20:00:00', 'Asia/Shanghai')->timestamp;
        $this->travelTo(Carbon::createFromTimestampUTC($this->at - 1));
        $this->owner = bin2hex(random_bytes(32));
        $this->sender = bin2hex(random_bytes(32));
        $this->pub = base64_encode(hex2bin(
            '046b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296'
            .'4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5'
        ));
    }

    private function envelope(): array
    {
        return [
            'v'=>1, 'epk'=>$this->pub, 'salt'=>base64_encode(random_bytes(16)),
            'wrapped'=>base64_encode(random_bytes(40)), 'iv'=>base64_encode(random_bytes(12)),
            'cipher'=>base64_encode(random_bytes(32)),
        ];
    }

    private function schedule(): array
    {
        return ['opensAt'=>$this->at, 'publicKey'=>$this->pub, 'ownerHash'=>hash('sha256', $this->owner)];
    }

    public function test_release_is_decided_by_server_for_all_wish_readers_and_sender_actions(): void
    {
        $profile = ['style'=>0, 'scene'=>0, 'lights'=>0];
        $tree = $this->postJson('/api/trees', $profile + $this->schedule())->assertOk()->json();
        $mine = '/api/mine/'.$tree['id'];
        $share = '/api/t/'.$tree['share'];
        $file = (string) Str::uuid();
        DB::table('wish_attachments')->insert([
            'id'=>$file, 'tree_id'=>$tree['id'], 'kind'=>'custom_ornament', 'encrypted'=>true,
            'mime'=>'application/octet-stream', 'size_bytes'=>256, 'storage_path'=>$file.'.bin', 'created_at'=>now(),
        ]);
        $payload = $this->envelope();
        $id = $this->postJson("$share/wishes", [
            'ornament'=>4, 'private'=>true, 'author'=>'冬日好友', 'revealMode'=>'on_open',
            'senderTokenHash'=>hash('sha256', $this->sender), 'attachmentIds'=>[$file], 'box'=>$payload,
        ])->assertOk()->json('id');
        $public = $this->postJson("$share/wishes", [
            'ornament'=>3, 'private'=>false, 'content'=>'定时公开的信',
        ])->assertOk()->json('id');
        $this->withHeaders(['Date'=>'Sun, 01 Jan 2090 00:00:00 GMT', 'X-Everpine-Time'=>'4102444799'])
            ->getJson("$share/wishes/$public?now=4102444799")->assertStatus(423)->assertJsonMissingPath('content')
            ->assertHeader('X-Everpine-Time', (string) ($this->at - 1));
        $this->withToken($this->owner)->getJson($mine)->assertOk()->assertJsonPath('now', $this->at-1)
            ->assertJsonMissingPath('wishes.0.box')->assertDontSee($payload['cipher'], false)->assertDontSee('冬日好友');
        $this->getJson("$mine/notifications/pulse")->assertJsonPath('now', $this->at-1);
        $this->patchJson($mine, $profile + ['opensAt'=>null])->assertUnprocessable();
        $this->getJson("$mine/wishes/$id")->assertStatus(423)->assertJsonMissingPath('box');
        $this->postJson("$mine/wishes/$id/seen")->assertStatus(423);
        $this->postJson("$mine/wishes/$id/reply", ['private'=>false, 'content'=>'谢谢'])->assertStatus(423);
        $this->postJson("$mine/wishes/$public/report", ['category'=>'spam', 'includePlaintext'=>true])->assertStatus(423);
        $this->getJson("/api/media/$file")->assertStatus(423);
        $this->flushHeaders()->withHeader('X-Sender-Token', $this->sender);
        $this->getJson("/api/media/$file")->assertStatus(423);
        $this->getJson("/api/wishes/$id/replies")->assertStatus(423);
        $ops = app(OpsController::class);
        $preview = fn () => collect($ops->wishes(Request::create('/'))['wishes'])->firstWhere('id', $public);
        $this->assertTrue($preview()['sealed']);
        $this->assertNull($preview()['contentPreview']);
        $this->assertSame($this->at, $preview()['opensAt']);
        $this->flushHeaders()->postJson("$share/wishes", [
            'ornament'=>3, 'private'=>false, 'content'=>'   ', 'attachmentIds'=>[(string) Str::uuid()],
        ])->assertUnprocessable();
        $this->withHeader('X-Sender-Token', $this->sender);

        $this->travelTo(Carbon::createFromTimestampUTC($this->at));
        $this->putJson("/api/wishes/$id/sender", ['box'=>$this->envelope()])->assertConflict();
        $this->deleteJson("/api/wishes/$id/sender")->assertConflict();
        $this->getJson("/api/wishes/$id/replies")->assertOk();
        $this->flushHeaders()->getJson("$share/wishes/$public")->assertOk()->assertJsonPath('content','定时公开的信');
        $this->getJson("$share/wishes/$id")->assertNotFound();
        $this->assertSame('定时公开的信', $preview()['contentPreview']);
        $this->withToken($this->owner)->getJson("$mine/wishes/$id")->assertOk()
            ->assertJsonPath('box.cipher', $payload['cipher'])->assertJsonPath('author', '冬日好友');
    }

    public function test_public_wishes_require_visible_text_on_create_and_edit(): void
    {
        $tree = $this->postJson('/api/trees', ['style'=>0,'scene'=>0,'lights'=>0] + $this->schedule())->assertOk()->json();
        $url = '/api/t/'.$tree['share'].'/wishes';
        $base = ['private'=>false, 'ornament'=>4, 'senderTokenHash'=>hash('sha256', $this->sender)];
        $blank = "\u{200B}\u{200D}\u{FE0F}\u{3164}\u{2800}\u{00A0}";
        $this->postJson($url, $base + ['content'=>$blank])->assertUnprocessable();
        $this->postJson($url, $base)->assertUnprocessable();
        $emoji = "☃️🎄👩‍🎨";
        $id = $this->postJson($url, $base + ['content'=>$emoji])->assertOk()->json('id');
        $this->withHeader('X-Sender-Token', $this->sender)
            ->putJson("/api/wishes/$id/sender", ['content'=>$blank])->assertUnprocessable();
        $this->assertDatabaseHas('wishes', ['id'=>$id, 'content'=>$emoji]);
    }

    public function test_public_summary_counts_exclude_private_and_do_not_print_content(): void
    {
        $readSummary = function (): array {
            $output = new \Symfony\Component\Console\Output\BufferedOutput();
            app(\Illuminate\Contracts\Console\Kernel::class)->call('everpine:check-public-previews', [], $output);

            return json_decode(trim($output->fetch()), true, flags: JSON_THROW_ON_ERROR);
        };
        $before = $readSummary();
        $profile = ['style'=>0,'scene'=>0,'lights'=>0];
        $future = $this->postJson('/api/trees', $profile + $this->schedule())->assertOk()->json();
        $open = $this->postJson('/api/trees', $profile + ['opensAt'=>null] + $this->schedule())->assertOk()->json();
        $this->postJson('/api/t/'.$future['share'].'/wishes', ['ornament'=>4, 'private'=>false, 'content'=>'未开放'])->assertOk();
        $url = '/api/t/'.$open['share'].'/wishes';
        $this->postJson($url, ['ornament'=>1, 'private'=>true, 'box'=>$this->envelope()])->assertOk();
        foreach (['可读', str_repeat("\u{200B}", 240).'文字', '没有附件', '有附件'] as $index=>$text) {
            $id = $this->postJson($url, ['ornament'=>2, 'private'=>false, 'content'=>$text])->assertOk()->json('id');
            if ($index>=2) DB::table('wishes')->where('id', $id)->update(['content'=>null]);
        }
        foreach (['image','audio'] as $kind) {
            $file = (string) Str::uuid();
            DB::table('wish_attachments')->insert([
                'id'=>$file, 'tree_id'=>$open['id'], 'wish_id'=>$id, 'kind'=>$kind, 'encrypted'=>false,
                'mime'=>'application/octet-stream', 'size_bytes'=>256, 'storage_path'=>$file.'.bin', 'created_at'=>now(),
            ]);
        }
        $after = $readSummary();
        $this->assertSame(
            ['sealed'=>1, 'visible'=>1, 'blank_prefix'=>1, 'empty_with_media'=>1, 'empty_without_media'=>1],
            array_combine(array_keys($before), array_map(fn (string $key): int => $after[$key] - $before[$key], array_keys($before))),
        );
    }

    public function test_ops_distinguishes_public_attachments_and_legacy_empty_text(): void
    {
        $tree = $this->postJson('/api/trees', ['style'=>0,'scene'=>0,'lights'=>0,'opensAt'=>null] + $this->schedule())->assertOk()->json();
        $id = $this->postJson('/api/t/'.$tree['share'].'/wishes', [
            'ornament'=>1, 'private'=>false, 'content'=>str_repeat("\u{200B}", 250).'有文字',
        ])->assertOk()->json('id');
        $read = fn () => collect(app(OpsController::class)->wishes(Request::create('/'))['wishes'])->firstWhere('id', $id);
        $this->assertFalse($read()['sealed']);
        $this->assertSame('有文字', $read()['contentPreview']);
        DB::table('wishes')->where('id', $id)->update(['content'=>null]);
        $this->assertSame('', $read()['contentPreview']);
        $this->assertEmpty((array) $read()['attachmentKinds']);
        foreach (['image','image','audio','handwriting'] as $kind) {
            $file = (string) Str::uuid();
            DB::table('wish_attachments')->insert([
                'id'=>$file, 'tree_id'=>$tree['id'], 'wish_id'=>$id, 'kind'=>$kind, 'encrypted'=>false,
                'mime'=>'application/octet-stream', 'size_bytes'=>256, 'storage_path'=>$file.'.bin', 'created_at'=>now(),
            ]);
        }
        $this->assertSame(2, $read()['attachmentKinds']->image);
        $this->assertSame(1, $read()['attachmentKinds']->audio);
        $this->assertSame(1, $read()['attachmentKinds']->handwriting);
        $this->assertStringNotContainsString('storage_path', json_encode($read()));
    }

    public function test_private_capsule_only_releases_to_corresponding_reader_at_exact_second(): void
    {
        $box = $this->envelope() + ['delivery'=>base64_encode(random_bytes(40))];
        $cap = $this->postJson('/api/capsules', $this->schedule() + [
            'kind'=>'future_friend', 'private'=>true, 'box'=>$box,
        ])->assertOk()->assertJsonPath('unlocked',false)->json();
        $shared = '/api/capsules/'.$cap['share'];
        $mine = '/api/capsules/mine/'.$cap['id'];
        $this->withHeaders(['X-Everpine-Time'=>'4102444799'])->getJson("$shared/open?now=4102444799")
            ->assertStatus(423)->assertJsonMissingPath('box');
        $this->withToken($this->owner)->getJson($mine)->assertOk()->assertJsonMissingPath('box');
        $this->getJson("$mine/open")->assertStatus(423)->assertJsonMissingPath('box');
        $this->patchJson($mine, ['opensAt'=>1])->assertUnprocessable();
        $this->patchJson($mine, ['opens_at'=>null])->assertUnprocessable();
        $this->travelTo(Carbon::createFromTimestampUTC($this->at));
        $this->patchJson($mine, ['author'=>'迟了'])->assertConflict();
        $this->getJson("$mine/open")->assertOk()->assertJsonPath('box.wrapped', $box['wrapped']);
        $this->flushHeaders()->getJson($shared)->assertOk()->assertJsonPath('unlocked', true);
        $this->getJson("$shared/open")->assertOk()->assertJsonPath('box.delivery', $box['delivery'])
            ->assertJsonMissingPath('box.wrapped');
    }
}
