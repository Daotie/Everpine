<?php

namespace App\Http\Controllers;

use App\Services\ContentFilter;
use App\Services\ReleaseClock;
use App\Services\SiteSettingsService;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

/** Persisted fireworks use the existing tree identity and sharing rules. */
final class NewYearFireworkController
{
    private const MAX_PER_TREE = 1000;

    // New Year wishes are short. Keep the public upload bound close to that
    // use case instead of inheriting the much larger letter-envelope limit.
    private const MAX_BOX_CIPHER_BASE64 = 5500;

    private const SHAPES = ['chrysanthemum', 'weeping', 'ring', 'heart', 'star', 'digits', 'text'];

    private const TYPES = ['burst', 'fountain', 'comet'];

    private const EFFECTS = ['glow', 'trail', 'smoke', 'shimmer'];

    public function __construct(
        private readonly ContentFilter $filter,
        private readonly SiteSettingsService $settings,
    ) {}

    private function enabled(): void
    {
        abort_if((bool) $this->settings->get('maintenance_mode', false), 503, '站点维护中');
        abort_unless($this->settings->featureEnabled('new_year_activity'), 403, '元旦活动暂不可用');
    }

    private function owner(Request $request, string $tree, bool $lock = false): object
    {
        $query = DB::table('trees')->where('id', $tree);
        $row = ($lock ? $query->lockForUpdate() : $query)->first();
        abort_unless($row && $request->bearerToken() && hash_equals($row->owner_hash, hash('sha256', $request->bearerToken())), 403, '树主密钥无效');
        abort_unless((int) ($row->year ?? 2026) === 2027, 404, '请使用 2027 元旦空间');

        return $row;
    }

    private function shared(string $share, bool $lock = false): object
    {
        $query = DB::table('trees')->where('share', $share);
        $row = ($lock ? $query->lockForUpdate() : $query)->first();
        abort_unless($row, 404, '分享链接无效');
        abort_unless((int) ($row->year ?? 2026) === 2027, 404, '该链接不是 2027 元旦空间');
        abort_if(($row->visibility ?? 'public') === 'private', 403, '该空间当前设为私密');

        return $row;
    }

    private function validPoint(string $encoded): bool
    {
        $raw = base64_decode($encoded, true);
        if (! $raw || strlen($raw) !== 65 || $raw[0] !== "\x04") {
            return false;
        }
        $spki = hex2bin('3059301306072a8648ce3d020106082a8648ce3d030107034200').$raw;

        return openssl_pkey_get_public("-----BEGIN PUBLIC KEY-----\n".chunk_split(base64_encode($spki), 64, "\n")."-----END PUBLIC KEY-----\n") !== false;
    }

    private function validateBox(Request $request): string
    {
        $box = $request->validate([
            'box' => 'required|array:epk,salt,wrapped,iv,cipher,v',
            'box.epk' => 'required|string|size:88',
            'box.salt' => 'required|string|size:24',
            'box.wrapped' => 'required|string|size:56',
            'box.iv' => 'required|string|size:16',
            'box.v' => 'required|integer|in:1,2,3',
            'box.cipher' => 'required|string|max:'.self::MAX_BOX_CIPHER_BASE64,
        ])['box'];
        abort_unless($this->validPoint($box['epk']), 422, '烟花祝福公钥无效');
        foreach (['salt' => 16, 'wrapped' => 40, 'iv' => 12] as $field => $bytes) {
            abort_unless(strlen((string) base64_decode($box[$field], true)) === $bytes, 422, '烟花祝福密文格式无效');
        }
        $cipher = base64_decode($box['cipher'], true);
        abort_unless($cipher !== false, 422, '烟花祝福密文编码无效');
        $size = strlen($cipher) - 16;
        $version = (int) $box['v'];
        // Keep existing E2EE box versions compatible while validating the
        // same padded plaintext boundaries used by WinterController.
        if ($version === 3) {
            abort_unless($size === 4096, 422, '烟花祝福密文长度无效');
        } elseif ($version === 1) {
            abort_unless($size >= 4 && $size <= 4000 && $size % 4 === 0, 422, '烟花祝福密文长度无效');
        } else {
            abort_unless($size >= 8 && $size <= 4004 && $size % 4 === 0, 422, '烟花祝福密文长度无效');
        }

        return json_encode($box, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES);
    }

    private function design(Request $request): array
    {
        $data = $request->validate([
            'design' => 'required|array:color,shape,type,size,effect,x,y,z,seed,text',
            'design.color' => ['required', 'string', 'regex:/^#[0-9a-fA-F]{6}$/'],
            'design.shape' => ['required', 'string', Rule::in(self::SHAPES)],
            'design.type' => ['required', 'string', Rule::in(self::TYPES)],
            'design.size' => 'required|integer|between:1,3',
            'design.effect' => ['required', 'string', Rule::in(self::EFFECTS)],
            'design.x' => 'required|numeric|between:-1,1',
            'design.y' => 'required|numeric|between:0,1',
            'design.z' => 'required|numeric|between:-1,1',
            'design.seed' => 'required|integer|min:0|max:2147483647',
            'design.text' => 'nullable|string|max:12',
            'author' => 'nullable|string|max:24',
            'private' => 'required|boolean',
            // Interactive fireworks are ephemeral and are not part of the
            // persisted, replayable formal show yet. Reject them explicitly.
            'mode' => 'sometimes|in:formal',
            'launchAt' => 'nullable|integer|min:1|max:4102444799',
            'messageRevealAt' => 'nullable|integer|min:1|max:4102444799',
        ]);
        if (($data['design']['shape'] ?? '') === 'text') {
            abort_unless(trim((string) ($data['design']['text'] ?? '')) !== '', 422, '文字烟花需要填写内容');
        }
        if (isset($data['messageRevealAt'], $data['launchAt'])) {
            abort_if((int) $data['messageRevealAt'] < (int) $data['launchAt'], 422, '祝福开启时间不能早于烟花发射时间');
        }

        return $data;
    }

    private function safe(?string $text): void
    {
        if ($text === null || trim($text) === '' || ! $this->settings->get('content_filter_enabled', true)) {
            return;
        }
        $result = $this->filter->check($text);
        abort_if(! $result['ok'], 422, $result['message']);
    }

    private function view(object $row, bool $owner = false): array
    {
        $launch = $row->launch_at ? Carbon::parse($row->launch_at, 'UTC')->timestamp : null;
        $reveal = $row->message_reveal_at ? Carbon::parse($row->message_reveal_at, 'UTC')->timestamp : $launch;
        $unlocked = $reveal === null || ReleaseClock::now() >= $reveal;
        $isPrivate = (bool) $row->private;
        // A public visitor may see the existence and timing of a private
        // firework, but never its authored shape text or identity. Tree owners
        // retain the design and envelope required for their own space tools.
        $design = json_decode($row->design, true);
        if ($isPrivate && ! $owner && is_array($design)) {
            if (in_array($design['shape'] ?? null, ['digits', 'text'], true)) {
                $design['shape'] = 'chrysanthemum';
            }
            $design['text'] = null;
        }

        return [
            'id' => $row->id,
            'design' => $design,
            'author' => $isPrivate && ! $owner ? null : $row->author,
            'private' => $isPrivate,
            'mode' => $row->mode ?? 'formal',
            'launchAt' => $launch,
            'messageRevealAt' => $reveal,
            'launched' => $launch === null || ReleaseClock::now() >= $launch,
            'messageUnlocked' => $unlocked,
            'hasMessage' => $isPrivate ? ($owner && isset($row->box)) : $row->content !== null,
            'content' => (! $isPrivate && $unlocked) ? $row->content : null,
            'box' => ($owner && $isPrivate && $unlocked) ? json_decode($row->box, true) : null,
            'createdAt' => Carbon::parse($row->created_at, 'UTC')->timestamp,
        ];
    }

    private function page(object $tree, bool $owner = false, int $page = 1): array
    {
        $now = ReleaseClock::now();
        $query = DB::table('new_year_fireworks')
            ->where('tree_id', $tree->id)
            ->whereNull('withdrawn_at')
            ->where('mode', 'formal');
        if (! $owner) {
            $query->where(function ($scheduled) use ($now) {
                $scheduled->whereNull('launch_at')->orWhere('launch_at', '<=', Carbon::createFromTimestampUTC($now));
            });
        }

        // Public reads deliberately omit the private envelope column. Owner
        // management pages expose only ten envelopes per response because a
        // single valid envelope may be hundreds of kilobytes.
        $perPage = $owner ? 10 : 50;
        $columns = ['id', 'tree_id', 'design', 'author', 'private', 'mode', 'launch_at', 'message_reveal_at', 'created_at'];
        // Owner pages also render public message bodies once their reveal time
        // has passed. Keep the column projection aligned with view().
        $columns[] = 'content';
        if ($owner) {
            $columns[] = 'box';
        }
        $rows = $query->select($columns)->orderBy('created_at')->orderBy('id')
            ->offset(($page - 1) * $perPage)->limit($perPage + 1)->get();
        $hasMore = $rows->count() > $perPage;
        $items = $rows->take($perPage)->map(fn (object $row) => $this->view($row, $owner))->values()->all();

        return ['fireworks' => $items, 'page' => $page, 'perPage' => $perPage, 'hasMore' => $hasMore];
    }

    public function index(Request $request, string $share): array
    {
        $this->enabled();
        $tree = $this->shared($share);
        $page = $request->validate(['page' => 'sometimes|integer|min:1|max:20'])['page'] ?? 1;

        return ['year' => 2027, 'now' => ReleaseClock::now()] + $this->page($tree, false, $page);
    }

    public function mine(Request $request, string $tree): array
    {
        $this->enabled();
        $row = $this->owner($request, $tree);
        $page = $request->validate(['page' => 'sometimes|integer|min:1|max:100'])['page'] ?? 1;

        return ['year' => 2027, 'now' => ReleaseClock::now()] + $this->page($row, true, $page);
    }

    public function create(Request $request, string $share): array
    {
        $this->enabled();
        $tree = $this->shared($share);
        $data = $this->design($request);
        $this->safe($data['author'] ?? null);
        $this->safe($data['design']['text'] ?? null);
        $private = (bool) $data['private'];
        if ($private) {
            abort_if($request->has('content'), 422, '私密烟花不可附带明文');
            $box = $this->validateBox($request);
            $content = null;
        } else {
            abort_if($request->has('box'), 422, '公开烟花不可附带密文');
            $content = $request->validate(['content' => 'required|string|max:1000'])['content'];
            $this->safe($content);
            $box = null;
        }
        $launch = isset($data['launchAt']) ? (int) $data['launchAt'] : null;
        $reveal = isset($data['messageRevealAt']) ? (int) $data['messageRevealAt'] : $launch;
        abort_if($launch !== null && $launch < ReleaseClock::now(), 422, '请选择将来的发射时间');

        return DB::transaction(function () use ($tree, $share, $data, $private, $box, $content, $launch, $reveal) {
            // Lock the parent row inside the transaction. This serializes
            // submissions for one space and rechecks state after lock waits.
            $lockedTree = DB::table('trees')->where('id', $tree->id)->lockForUpdate()->first();
            abort_unless($lockedTree && hash_equals((string) $lockedTree->share, $share), 404, '分享链接无效');
            abort_unless((int) ($lockedTree->year ?? 2026) === 2027, 404, '该链接不是 2027 元旦空间');
            abort_if(($lockedTree->visibility ?? 'public') === 'private', 403, '该空间当前设为私密');
            abort_unless(($lockedTree->accepting ?? true), 409, '该空间暂时停止接收烟花');

            $count = DB::table('new_year_fireworks')->where('tree_id', $tree->id)->whereNull('withdrawn_at')->lockForUpdate()->count();
            abort_if($count >= self::MAX_PER_TREE, 422, '烟花数量已达上限');
            $id = (string) Str::uuid();
            $now = now()->utc();
            DB::table('new_year_fireworks')->insert([
                'id' => $id, 'tree_id' => $tree->id,
                'campaign_year' => 2027,
                'design' => json_encode($data['design'], JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES),
                'author' => $data['author'] ?? null, 'private' => $private,
                'content' => $content, 'box' => $box,
                'mode' => $data['mode'] ?? 'formal',
                'launch_at' => $launch ? Carbon::createFromTimestampUTC($launch) : null,
                'message_reveal_at' => $reveal ? Carbon::createFromTimestampUTC($reveal) : null,
                'created_at' => $now, 'updated_at' => $now,
            ]);

            return $this->view(DB::table('new_year_fireworks')->find($id));
        });
    }

    public function withdraw(Request $request, string $tree, string $id): array
    {
        $this->enabled();
        $this->owner($request, $tree);
        $deleted = DB::table('new_year_fireworks')->where('id', $id)->where('tree_id', $tree)->whereNull('withdrawn_at')->update(['withdrawn_at' => now()->utc(), 'updated_at' => now()->utc()]);
        abort_unless($deleted, 404, '烟花不存在');

        return ['ok' => true, 'withdrawn' => true];
    }

    public function reportStatus(Request $request, string $tree, string $id): array
    {
        $this->enabled();
        $this->owner($request, $tree);
        abort_unless(DB::table('new_year_fireworks')->where('id', $id)->where('tree_id', $tree)->exists(), 404, '烟花不存在');
        $status = DB::table('wish_reports')->where('tree_id', $tree)->where('wish_id', $id)
            ->orderByDesc('created_at')->value('status');

        return ['status' => $status];
    }

    public function report(Request $request, string $share, string $id): array
    {
        $this->enabled();
        $tree = $this->shared($share);
        $categories = config('everpine.report_categories', ['other']);
        $data = $request->validate([
            'category' => ['required', 'string', Rule::in($categories)],
            'note' => 'nullable|string|max:500',
            'includePlaintext' => 'required|boolean',
        ]);

        return DB::transaction(function () use ($tree, $share, $id, $data) {
            $lockedTree = DB::table('trees')->where('id', $tree->id)->lockForUpdate()->first();
            abort_unless($lockedTree && hash_equals((string) $lockedTree->share, $share), 404, '分享链接无效');
            abort_unless((int) ($lockedTree->year ?? 2026) === 2027, 404, '该链接不是 2027 元旦空间');
            abort_if(($lockedTree->visibility ?? 'public') === 'private', 403, '该空间当前设为私密');
            $firework = DB::table('new_year_fireworks')->where('id', $id)->where('tree_id', $tree->id)
                ->whereNull('withdrawn_at')->first();
            abort_unless($firework, 404, '烟花不存在');

            $include = (bool) $data['includePlaintext'];
            if ($include) {
                abort_if((bool) $firework->private, 422, '私密烟花不能附带原文，请使用不含正文的举报');
                ReleaseClock::requireOpen($firework->message_reveal_at ?? $firework->launch_at, '祝福公开解封前不能附带正文');
            }
            $reportedContent = $include ? $firework->content : null;
            if ($include) {
                abort_unless(is_string($reportedContent) && trim($reportedContent) !== '', 422, '未找到可附带的公开正文');
            }

            $previous = DB::table('wish_reports')->where('tree_id', $tree->id)->where('wish_id', $id)
                ->where('status', '!=', 'resolved')->where('category', $data['category'])
                ->where('include_plaintext', $include)->where('note', $data['note'] ?? null)
                ->orderByDesc('created_at')->first();
            if ($previous && $previous->reported_content === $reportedContent) {
                return ['id' => $previous->id, 'recorded' => true, 'status' => $previous->status];
            }

            $reportId = (string) Str::uuid();
            DB::table('wish_reports')->insert([
                'id' => $reportId, 'tree_id' => $tree->id, 'wish_id' => $id,
                'category' => $data['category'], 'note' => $data['note'] ?? null,
                'include_plaintext' => $include, 'reported_content' => $reportedContent,
                'status' => 'open', 'created_at' => now()->utc(),
            ]);

            return ['id' => $reportId, 'recorded' => true, 'status' => 'open'];
        });
    }
}
