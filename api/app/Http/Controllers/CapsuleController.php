<?php

namespace App\Http\Controllers;

use App\Services\ContentFilter;
use App\Services\ReleaseClock;
use App\Services\SiteSettingsService;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class CapsuleController extends Controller
{
    public function __construct(
        private readonly ContentFilter $filter,
        private readonly SiteSettingsService $settings
    ) {}

    private function assertSafe(?string $text): void
    {
        if ($text === null || trim($text) === '' || !$this->settings->get('content_filter_enabled', true)) {
            return;
        }
        $res = $this->filter->check($text);
        if (!$res['ok']) {
            throw new HttpResponseException(response()->json([
                'message' => $res['message'],
                'code' => 'CONTENT_FILTERED',
                'category' => $res['category'],
            ], 422));
        }
    }

    private function validPoint(string $encoded): bool
    {
        $raw = base64_decode($encoded, true);
        if (!$raw || strlen($raw) !== 65 || $raw[0] !== "\x04") {
            return false;
        }
        $spki = hex2bin('3059301306072a8648ce3d020106082a8648ce3d030107034200') . $raw;
        return openssl_pkey_get_public("-----BEGIN PUBLIC KEY-----\n" . chunk_split(base64_encode($spki), 64, "\n") . "-----END PUBLIC KEY-----\n") !== false;
    }

    private function envelope(Request $request, string $kind): string
    {
        $box = $request->validate([
            'box' => 'required|array:epk,salt,wrapped,iv,cipher,v,delivery',
            'box.epk' => 'required|string|size:88',
            'box.salt' => 'required|string|size:24',
            'box.wrapped' => 'required|string|size:56',
            'box.iv' => 'required|string|size:16',
            'box.v' => 'required|integer|in:1,2',
            'box.cipher' => 'required|string|max:1600028',
            'box.delivery' => 'sometimes|required|string|size:56',
        ])['box'];
        abort_unless($this->validPoint($box['epk']), 422, '密信临时公钥无效');
        abort_if(isset($box['delivery']) && $kind !== 'future_friend', 422, '仅好友胶囊支持阅读码');
        foreach (['salt' => 16, 'wrapped' => 40, 'iv' => 12, 'delivery' => 40] as $field => $length) {
            if (isset($box[$field])) {
                abort_unless(strlen((string) base64_decode($box[$field], true)) === $length, 422, '密信格式无效');
            }
        }
        $length = strlen((string) base64_decode($box['cipher'], true));
        abort_unless($length >= 20 && $length <= 1200020 && $length % 4 === 0, 422, '密信长度无效');
        return json_encode($box, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES);
    }

    private function capsuleView(object $row, bool $isOwner = false): array
    {
        $opensAt = ReleaseClock::deadline($row->opens_at);
        abort_if($opensAt === null, 503, '暂时无法确认胶囊开启时间');
        $now = ReleaseClock::now();
        return [
            'id' => $row->id,
            'share' => $row->share,
            'publicKey' => $row->public_key,
            'kind' => $row->kind,
            'year' => (int) $row->year,
            'author' => $row->author,
            'recipientLabel' => $row->recipient_label,
            'paper' => $row->paper,
            'wrap' => $row->wrap,
            'wrapCustom' => $row->wrap_custom ? json_decode($row->wrap_custom, true) : null,
            'private' => (bool) $row->private,
            'hasDelivery' => $row->kind === 'future_friend' && isset(json_decode($row->box ?? '{}', true)['delivery']),
            'opensAt' => $opensAt,
            'now' => $now,
            'unlocked' => $now >= $opensAt,
            'reminderNote' => $isOwner ? $row->reminder_note : null,
            'createdAt' => Carbon::parse($row->created_at, 'UTC')->timestamp,
        ];
    }

    public function create(Request $r): array
    {
        abort_unless($this->settings->featureEnabled('capsules'), 403, '时间胶囊功能当前已暂停');
        abort_if((bool) $this->settings->get('maintenance_mode', false), 503, '站点维护中');

        $themes = config('everpine.stationery_themes', []);
        $wraps = config('everpine.wrap_presets', []);
        $data = $r->validate([
            'kind' => 'required|in:new_year_wish,future_self,future_friend',
            'author' => 'nullable|string|max:24',
            'recipientLabel' => 'nullable|string|max:32',
            'paper' => ['nullable', 'string', Rule::in($themes)],
            'wrap' => ['nullable', 'string', Rule::in($wraps)],
            'wrapCustom' => 'nullable|array',
            'private' => 'required|boolean',
            'opensAt' => 'required|integer|min:1|max:4102444799',
            'reminderNote' => 'nullable|string|max:120',
            'publicKey' => 'required|string|size:88',
            'ownerHash' => 'required|string|size:64|regex:/^[0-9a-f]+$/D',
        ]);

        abort_unless($this->validPoint($data['publicKey']), 422, '公钥无效');
        abort_if((int) $data['opensAt'] <= ReleaseClock::now(), 422, '请选择未来的开启时间');
        $this->assertSafe($data['author'] ?? null);
        $this->assertSafe($data['recipientLabel'] ?? null);

        $private = (bool) $data['private'];
        $box = null;
        $content = null;
        if ($private) {
            abort_if($r->filled('content'), 422, '私密胶囊不可附带明文');
            $box = $this->envelope($r, $data['kind']);
        } else {
            $r->validate(['content' => 'required|string|max:300000']);
            $content = (string) $r->input('content');
            abort_if(trim($content) === '', 422, '请填写心愿或时间胶囊内容');
            $this->assertSafe($content);
        }

        $id = (string) Str::uuid();
        $now = now()->utc();
        DB::table('capsules')->insert([
            'id' => $id,
            'share' => bin2hex(random_bytes(16)),
            'owner_hash' => $data['ownerHash'],
            'public_key' => $data['publicKey'],
            'kind' => $data['kind'],
            'year' => (int) $now->copy()->addHours(8)->year,
            'author' => $data['author'] ?? null,
            'recipient_label' => $data['recipientLabel'] ?? null,
            'paper' => $data['paper'] ?? 'classic-christmas',
            'wrap' => $data['wrap'] ?? 'classic-christmas',
            'wrap_custom' => isset($data['wrapCustom']) ? json_encode($data['wrapCustom'], JSON_UNESCAPED_UNICODE) : null,
            'private' => $private,
            'content' => $content,
            'box' => $box,
            'opens_at' => Carbon::createFromTimestampUTC((int) $data['opensAt']),
            'reminder_note' => $data['reminderNote'] ?? null,
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        return $this->capsuleView(DB::table('capsules')->find($id), true);
    }

    public function show(string $share): array
    {
        $row = DB::table('capsules')->where('share', $share)->whereNull('withdrawn_at')->first();
        abort_unless($row, 404, '未找到该时间胶囊或已被撤回');
        return $this->capsuleView($row, false);
    }

    public function openPublic(string $share): array
    {
        $row = DB::table('capsules')->where('share', $share)->whereNull('withdrawn_at')->first();
        abort_unless($row, 404, '未找到该时间胶囊');
        abort_if($row->opens_at === null, 503, '暂时无法确认胶囊开启时间');
        ReleaseClock::requireOpen($row->opens_at, '时间胶囊尚未到达开启时刻');
        if ($row->private) {
            $box = json_decode($row->box, true);
            abort_unless($row->kind === 'future_friend' && isset($box['delivery']), 403, '这封私密胶囊仅限寄件人开启');
            // A separate AES-KW recipient slot is usable only with the out-of-band reading code.
            return ['box' => array_intersect_key($box, array_flip(['delivery', 'cipher', 'iv', 'v']))];
        }
        return ['content' => $row->content, 'paper' => $row->paper, 'wrap' => $row->wrap];
    }

    private function ownerRow(Request $r, string $id): object
    {
        $row = DB::table('capsules')->where('id', $id)->whereNull('withdrawn_at')->first();
        abort_unless($row && $r->bearerToken() && hash_equals($row->owner_hash, hash('sha256', $r->bearerToken())), 403, '胶囊密钥无效');
        return $row;
    }

    public function mine(Request $r, string $id): array
    {
        return $this->capsuleView($this->ownerRow($r, $id), true);
    }

    public function openOwner(Request $r, string $id): array
    {
        $row = $this->ownerRow($r, $id);
        abort_if($row->opens_at === null, 503, '暂时无法确认胶囊开启时间');
        ReleaseClock::requireOpen($row->opens_at, '时间胶囊尚未到达开启时刻');
        if ($row->private) {
            return ['box' => json_decode($row->box, true), 'paper' => $row->paper, 'wrap' => $row->wrap];
        }
        return ['content' => $row->content, 'paper' => $row->paper, 'wrap' => $row->wrap];
    }

    public function update(Request $r, string $id): array
    {
        $row = $this->ownerRow($r, $id);
        ReleaseClock::requireSealed($row->opens_at, '胶囊已到开启时间，无法修改');
        $themes = config('everpine.stationery_themes', []);
        $wraps = config('everpine.wrap_presets', []);
        $data = $r->validate([
            'opensAt' => 'missing',
            'opens_at' => 'missing',
            'author' => 'nullable|string|max:24',
            'recipientLabel' => 'nullable|string|max:32',
            'paper' => ['nullable', 'string', Rule::in($themes)],
            'wrap' => ['nullable', 'string', Rule::in($wraps)],
            'reminderNote' => 'nullable|string|max:120',
            'content' => 'nullable|string|max:300000',
            'box' => 'nullable|array',
        ]);
        $this->assertSafe($data['author'] ?? null);
        $this->assertSafe($data['recipientLabel'] ?? null);
        abort_if($row->private ? isset($data['content']) : isset($data['box']), 422, '胶囊的可见性不可修改');
        $updates = ['updated_at' => now()->utc()];
        foreach (['author' => 'author', 'recipientLabel' => 'recipient_label', 'paper' => 'paper', 'wrap' => 'wrap', 'reminderNote' => 'reminder_note'] as $in => $col) {
            if (array_key_exists($in, $data)) {
                $updates[$col] = $data[$in];
            }
        }
        if ($row->private && isset($data['box'])) {
            $updates['box'] = $this->envelope($r, $row->kind);
            abort_if(isset(json_decode($row->box, true)['delivery']) && !isset($data['box']['delivery']), 422, '请保留好友阅读码');
        } elseif (!$row->private && isset($data['content'])) {
            abort_if(trim((string) $data['content']) === '', 422, '内容不能为空');
            $this->assertSafe($data['content']);
            $updates['content'] = $data['content'];
        }
        $updated = DB::table('capsules')->where('id', $id)->whereNull('withdrawn_at')
            ->where('opens_at', '>', now()->utc())->update($updates);
        if (!$updated) {
            $current = $this->ownerRow($r, $id);
            ReleaseClock::requireSealed($current->opens_at, '胶囊已到开启时间，无法修改');
        }
        return $this->capsuleView(DB::table('capsules')->find($id), true);
    }

    public function withdraw(Request $r, string $id): array
    {
        $this->ownerRow($r, $id);
        DB::table('capsules')->where('id', $id)->update([
            'withdrawn_at' => now()->utc(),
            'content' => null,
            'box' => null,
            'updated_at' => now()->utc(),
        ]);
        return ['ok' => true, 'withdrawn' => true];
    }
}
