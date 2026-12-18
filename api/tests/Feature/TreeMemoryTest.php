<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

final class TreeMemoryTest extends TestCase
{
    use DatabaseTransactions;

    private string $owner;
    private string $tree;
    private string $url;
    private const EMPTY = ['revision' => null, 'envelope' => null, 'updated' => null];

    protected function setUp(): void
    {
        parent::setUp();
        if (DB::connection()->getDriverName() === 'sqlite' && DB::connection()->getDatabaseName() === ':memory:') {
            $this->artisan('migrate')->assertSuccessful();
        }
        $this->tree = (string) Str::uuid();
        $this->owner = bin2hex(random_bytes(32));
        $this->url = '/api/mine/'.$this->tree.'/memory';
        DB::table('trees')->insert([
            'id' => $this->tree, 'owner_hash' => hash('sha256', $this->owner),
            'share' => Str::random(32), 'public_key' => Str::random(64),
            'style' => 1, 'scene' => 1, 'lights' => 0, 'created_at' => now()->utc(),
        ]);
    }

    private function packet(?string $previous = null, int $blocks = 1): array
    {
        return [
            'previous' => $previous,
            'revision' => bin2hex(random_bytes(16)),
            'envelope' => rtrim(strtr(base64_encode(random_bytes(28 + $blocks * 4096)), '+/', '-_'), '='),
        ];
    }

    public function test_owner_only_access_and_cascade(): void
    {
        $reader = bin2hex(random_bytes(32));
        DB::table('tree_devices')->insert([
            'id' => (string) Str::uuid(), 'tree_id' => $this->tree, 'label' => '阅读设备',
            'token_hash' => hash('sha256', $reader), 'added' => time(), 'expires' => time() + 3600,
        ]);
        $first = $this->packet();
        $this->getJson($this->url)->assertForbidden();
        $this->withToken($this->owner)->putJson($this->url, $first)->assertOk();
        foreach ([$reader, '123456', bin2hex(random_bytes(32))] as $token) {
            $this->withToken($token)->getJson($this->url)->assertForbidden()->assertDontSee($first['envelope']);
            $this->putJson($this->url, $this->packet($first['revision']))->assertForbidden();
            $this->deleteJson($this->url, ['previous' => $first['revision']])->assertForbidden();
        }
        $response = $this->withToken($this->owner)->getJson($this->url)->assertOk()->assertJsonPath('envelope', $first['envelope']);
        $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control'));
        DB::table('trees')->where('id', $this->tree)->delete();
        $this->assertDatabaseMissing('tree_memories', ['tree_id' => $this->tree]);
    }

    public function test_competing_edits_and_delete_require_current_revision(): void
    {
        $first = $this->packet();
        $next = $this->packet($first['revision'], 2);
        $this->withToken($this->owner)->getJson($this->url)->assertOk()->assertExactJson(self::EMPTY);
        $this->putJson($this->url, $first)->assertOk()->assertJsonPath('revision', $first['revision'])->assertDontSee($first['envelope']);
        $this->putJson($this->url, $this->packet())->assertConflict();
        $this->putJson($this->url, $next)->assertOk();
        $this->putJson($this->url, $this->packet($first['revision']))->assertConflict();
        $this->deleteJson($this->url, ['previous' => $first['revision']])->assertConflict();
        $this->getJson($this->url)->assertJsonPath('envelope', $next['envelope']);
        $this->deleteJson($this->url, ['previous' => $next['revision']])->assertOk()->assertExactJson(self::EMPTY);
        $this->assertDatabaseMissing('tree_memories', ['tree_id' => $this->tree]);
        $this->assertDatabaseHas('trees', ['id' => $this->tree]);
    }

    public function test_expired_data_is_not_returned_even_when_cleanup_is_delayed(): void
    {
        $first = $this->packet();
        $stamp = $this->withToken($this->owner)->putJson($this->url, $first)->assertOk()->json('updated');
        $rows = DB::table('tree_memories')->where('tree_id', $this->tree);
        $this->assertSame($stamp + 30 * 86400, (int) $rows->value('expires'));
        $rows->update(['expires' => time() - 1]);
        $this->getJson($this->url)->assertOk()->assertExactJson(self::EMPTY);
        $this->putJson($this->url, $this->packet($first['revision']))->assertConflict();
        $this->putJson($this->url, $this->packet())->assertOk();
    }

    public function test_strict_envelope_and_plaintext_rejection(): void
    {
        $data = $this->packet();
        $this->withToken($this->owner);
        foreach ([
            ['text' => '明文'], ['revision' => 'BAD'], ['previous' => ''], ['previous' => $data['revision']],
            ['envelope' => $data['envelope'].'='], ['envelope' => 'not-a-snapshot'], ['envelope' => substr($data['envelope'], 4)],
        ] as $invalid) {
            $this->putJson($this->url, $invalid + $data)->assertUnprocessable();
        }
        $this->deleteJson($this->url, ['previous' => null])->assertUnprocessable();
        $this->putJson($this->url, $this->packet(null, 385))->assertStatus(413);
        $this->assertDatabaseMissing('tree_memories', ['tree_id' => $this->tree]);
        $this->putJson($this->url, $this->packet(null, 384))->assertOk();
    }
}
