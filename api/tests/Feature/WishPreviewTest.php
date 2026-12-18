<?php

namespace Tests\Feature;

use App\Services\WishPreview;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class WishPreviewTest extends TestCase
{
    use DatabaseTransactions;

    private const POINT = '046b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c2964fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5';

    public function test_unicode_and_rich_format_counting(): void
    {
        $this->assertSame(6, WishPreview::count("你a🎄\r\n B", 'plain'));
        $this->assertSame(6, WishPreview::count("::style align=center\n# <b>你</b>**a**🎄\r\n>  B", 'rich'));
        $this->assertSame(300000, WishPreview::count(str_repeat('🎄', 300000), 'plain'));
    }

    public function test_sealed_metadata_owner_statistics_and_idempotent_open(): void
    {
        $owner = bin2hex(random_bytes(32));
        $sender = bin2hex(random_bytes(32));
        $key = base64_encode(hex2bin(self::POINT));
        $tree = $this->postJson('/api/trees', [
            'style' => 0, 'scene' => 0, 'lights' => 0, 'ownerHash' => hash('sha256', $owner),
            'publicKey' => $key, 'opensAt' => time() + 3600,
        ])->assertOk()->json();
        $share = '/api/t/'.$tree['share'];
        $mine = '/api/mine/'.$tree['id'];
        $one = $this->postJson($share.'/wishes', [
            'ornament' => 1, 'author' => '雪', 'face' => 0, 'private' => false, 'content' => "冬A🎄\r\n**b**",
            'format' => 'rich', 'visibleChars' => 999, 'senderTokenHash' => hash('sha256', $sender),
        ])->assertOk()->json('id');
        $this->postJson($share.'/wishes', [
            'ornament' => 2, 'private' => false, 'countMode' => 'range', 'content' => str_repeat('松', 105),
        ])->assertOk();
        $this->postJson($share.'/wishes', [
            'ornament' => 3, 'private' => false, 'countMode' => 'hidden', 'content' => '想你',
        ])->assertOk();
        $private = [
            'ornament' => 4, 'private' => true, 'author' => '迟来的名字', 'face' => 5, 'revealMode' => 'on_open',
            'box' => ['epk' => $key, 'v' => 1, 'salt' => base64_encode(random_bytes(16)),
                'wrapped' => base64_encode(random_bytes(40)), 'iv' => base64_encode(random_bytes(12)),
                'cipher' => base64_encode(random_bytes(44))],
        ];
        $this->postJson($share.'/wishes', $private + ['countMode' => 'exact', 'visibleChars' => 300001])->assertUnprocessable();
        $this->postJson($share.'/wishes', $private + ['countMode' => 'range', 'charBand' => 100, 'visibleChars' => 71])->assertUnprocessable();
        $this->postJson($share.'/wishes', $private + ['countMode' => 'exact', 'visibleChars' => 17])->assertOk();
        $this->postJson($share.'/wishes', $private + ['countMode' => 'range', 'charBand' => 100])->assertOk();
        $this->postJson($share.'/wishes', $private)->assertOk();

        $this->getJson($share)->assertOk()->assertJsonMissingPath('wishStats')
            ->assertJsonPath('wishes.0.visibleChars', 5)->assertJsonPath('wishes.0.face', 0)
            ->assertJsonPath('wishes.1.charBand', 300)->assertJsonPath('wishes.1.visibleChars', null)
            ->assertJsonPath('wishes.2.visibleChars', null)->assertJsonPath('wishes.3.author', null)
            ->assertJsonPath('wishes.3.face', null)->assertJsonMissingPath('wishes.3.visibleChars')
            ->assertJsonMissingPath('wishes.3.receivedAt')->assertJsonMissingPath('wishes.3.attachmentKinds')
            ->assertJsonMissingPath('wishes.0.opened');
        $this->withToken(bin2hex(random_bytes(32)))->getJson($mine)->assertForbidden();
        $this->postJson("$mine/wishes/$one/seen")->assertForbidden();
        $this->withToken($owner)->getJson($mine)->assertOk()
            ->assertJsonPath('wishes.3.visibleChars', 17)->assertJsonPath('wishes.4.charBand', 100)
            ->assertJsonPath('wishes.5.visibleChars', null)->assertJsonPath('wishes.3.author', null)
            ->assertJsonMissingPath('wishes.0.content')->assertJsonMissingPath('wishes.3.box')
            ->assertJsonPath('wishStats', ['total'=>6,'unopened'=>6,'today'=>6,'opened'=>0,'exactLetters'=>2,'totalChars'=>22,'longest'=>17]);
        $this->getJson("$mine/wishes/$one")->assertStatus(423);
        $this->postJson("$mine/wishes/$one/seen")->assertStatus(423);
        $this->withHeader('X-Sender-Token', $sender)->putJson("/api/wishes/$one/sender", [
            'content' => '改写', 'countMode' => 'hidden',
        ])->assertOk();
        DB::table('trees')->where('id', $tree['id'])->update(['opens_at' => now()->utc()->subMinute()]);
        $this->getJson("$mine/wishes/$one")->assertOk();
        $this->getJson($mine)->assertJsonPath('wishStats.opened', 0)->assertJsonPath('wishes.3.author', '迟来的名字');
        $this->postJson("$mine/wishes/$one/seen")->assertOk()->assertJsonPath('first', true);
        $this->postJson("$mine/wishes/$one/seen")->assertOk()->assertJsonPath('first', false);
        $this->getJson($mine)->assertJsonPath('wishStats.opened', 1)->assertJsonPath('wishStats.unopened', 5)
            ->assertJsonPath('wishStats.totalChars', 17)->assertJsonPath('wishStats.exactLetters', 1);
    }
}
