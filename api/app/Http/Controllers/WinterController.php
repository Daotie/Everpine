<?php

namespace App\Http\Controllers;

use App\Services\AlertEngine;

use App\Services\CollectiveService;
use App\Services\ReleaseClock;
use App\Services\WishPreview;
use App\Services\ContentFilter;
use App\Services\SiteSettingsService;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class WinterController extends Controller
{
    private const PAGE_SIZE = 21;

    private const FIELDS = [
        'nickname' => 'nullable|string|max:24',
        'greeting' => 'nullable|string|max:72',
        'style' => 'required|integer|between:0,23',
        'scene' => 'required|integer|between:0,3',
        'lights' => 'required|integer|between:0,6',
        'snow' => 'sometimes|boolean',
        'sway' => 'sometimes|boolean',
        'growth' => 'sometimes|in:off,count,time',
        'topper' => 'nullable|integer|between:0,7',
        'foreground' => 'sometimes|integer|between:0,3',
        'track' => 'nullable|string|in:letters,hearth,half-sweet,aurora,late-train,lantern-walk,blue-hour,station-snow',
        'visibility' => 'sometimes|in:public,unlisted,private',
        'collectiveOptIn' => 'sometimes|boolean',
    ];

    public function __construct(
        private readonly ContentFilter $filter,
        private readonly CollectiveService $collective,
        private readonly SiteSettingsService $settings
    ) {}

    public function siteStatus(): array
    {
        return [
            'maintenance' => (bool) $this->settings->get('maintenance_mode', false),
            'announcement' => (string) $this->settings->get('announcement', ''),
            'pauseTreeCreation' => (bool) $this->settings->get('pause_tree_creation', false),
            'pauseWishSubmission' => (bool) $this->settings->get('pause_wish_submission', false),
            'peakProtection' => (bool) $this->settings->get('peak_protection', false),
            'features' => $this->settings->get('feature_flags', []),
            'mediaQuotas' => $this->settings->get('media_quotas', config('everpine.media', [])),
        ];
    }

    private function assertSafePublicText(?string $text, string $fieldLabel = '内容', ?Request $r = null): void
    {
        if ($text === null || trim($text) === '') {
            return;
        }
        if (!$this->settings->get('content_filter_enabled', true)) {
            return;
        }
        $result = $this->filter->check($text);
        if (!$result['ok']) {
            // Log ONLY metadata (never user text) for operational security telemetry.
            try {
                DB::table('security_events')->insert([
                    'type' => 'content_filter',
                    'ip' => $r?->ip(),
                    'path' => $r ? substr($r->path(), 0, 128) : null,
                    'category' => $result['category'],
                    'detail' => "Filtered public field: {$fieldLabel}",
                    'created_at' => now()->utc(),
                ]);
            } catch (\Throwable) {
                // Non-fatal
            }
            throw new HttpResponseException(response()->json([
                'message' => $result['message'],
                'code' => 'CONTENT_FILTERED',
                'field' => $fieldLabel,
                'category' => $result['category'],
                'label' => $result['label'],
                'appealable' => $result['appealable'],
            ], 422));
        }
    }

    private function owner(Request $r, string $id, bool $lock = false, bool $allowDevice = false): object
    {
        $q = DB::table('trees')->where('id', $id);
        $row = ($lock ? $q->lockForUpdate() : $q)->first();
        abort_unless($row && ($allowDevice ? \App\Services\TreeDevice::allows($r,$row)
            : hash_equals($row->owner_hash, hash('sha256', (string) $r->bearerToken()))), 403, '请检查树主密钥或设备授权。');
        return $row;
    }

    private function shared(string $share, bool $lock = false): object
    {
        $q = DB::table('trees')->where('share', $share);
        $row = ($lock ? $q->lockForUpdate() : $q)->first();
        abort_unless($row, 404, '这条分享链接已失效');
        abort_if(($row->visibility ?? 'public') === 'private', 403, '这棵圣诞树当前设为私密，仅树主本人可访问');
        return $row;
    }

    /** The revision is based on visible identifiers and positions, never on message bodies. */
    private function revision(array $positions): string
    {
        ksort($positions, SORT_STRING);
        return hash('sha256', json_encode($positions, JSON_THROW_ON_ERROR));
    }

    private function effectiveAuthor(object $wish, ?Carbon $opensAt): ?string
    {
        $mode = $wish->reveal_mode ?? 'immediate';
        if ($mode === 'anonymous') {
            return null;
        }
        if ($mode === 'on_open') {
            $unlocked = !$opensAt || now()->utc()->gte($opensAt);
            return $unlocked ? ($wish->revealed_author ?? $wish->author) : null;
        }
        if ($mode === 'scheduled') {
            $revealAt = !empty($wish->reveal_at) ? Carbon::parse($wish->reveal_at, 'UTC') : $opensAt;
            $unlocked = !$revealAt || now()->utc()->gte($revealAt);
            return $unlocked ? ($wish->revealed_author ?? $wish->author) : null;
        }
        return $wish->author;
    }

    private function view(object $row, bool $owner = false): array
    {
        $opensAt = $row->opens_at ? Carbon::parse($row->opens_at, 'UTC') : null;
        $rawItems = DB::table('wishes')->where('tree_id', $row->id)
            ->when(!$owner, fn ($q) => $q->whereNotNull('slot'))
            ->orderBy('created_at')->orderBy('id')
            ->get([
                'id', 'slot', 'ornament', 'paper', 'wrap', 'wrap_custom', 'format',
                'author', 'reveal_mode', 'reveal_at', 'revealed_author', 'reply_public_key',
                'private', 'year', 'created_at', 'visible_chars', 'char_band', 'author_face', 'opened_at',
            ]);

        $wishIds = $rawItems->pluck('id')->all();
        $replyCounts = $wishIds
            ? DB::table('wish_replies')->select('wish_id', DB::raw('COUNT(*) as c'))
                ->whereIn('wish_id', $wishIds)->groupBy('wish_id')->pluck('c', 'wish_id')->all()
            : [];
        $attCounts = [];
        if ($wishIds) {
            $counts = DB::table('wish_attachments')->select('wish_id', 'kind', DB::raw('COUNT(*) as c'))
                ->whereIn('wish_id', $wishIds)->groupBy('wish_id', 'kind')->get();
            foreach ($counts as $a) $attCounts[$a->wish_id][$a->kind] = (int) $a->c;
        }

        $items = $rawItems->map(function (object $w) use ($opensAt, $replyCounts, $attCounts, $owner) {
            $author = $this->effectiveAuthor($w, $opensAt);
            $permitted = $owner || !$w->private;
            $counts = $permitted ? ($attCounts[$w->id] ?? []) : [];
            return [
                ...($permitted ? [
                    'visibleChars' => $w->visible_chars,
                    'charBand' => $w->char_band,
                    'attachmentKinds' => (object) $counts,
                    'receivedAt' => $w->created_at ? Carbon::parse($w->created_at, 'UTC')->timestamp : null,
                ] : []),
                ...($owner ? ['opened' => $w->opened_at !== null] : []),
                'id' => $w->id,
                'slot' => $w->slot !== null ? (int) $w->slot : null,
                'ornament' => (int) $w->ornament,
                'paper' => $w->paper,
                'wrap' => $w->wrap,
                'wrapCustom' => $w->wrap_custom ? json_decode($w->wrap_custom, true) : null,
                'format' => $w->format ?? 'plain',
                'author' => $author,
                'face' => $author !== null ? $w->author_face : null,
                'revealMode' => $w->reveal_mode ?? 'immediate',
                'revealAt' => $w->reveal_at ? Carbon::parse($w->reveal_at, 'UTC')->timestamp : null,
                'hasReplyKey' => !empty($w->reply_public_key),
                'replyCount' => (int) ($replyCounts[$w->id] ?? 0),
                'attachmentCount' => array_sum($counts),
                'private' => (bool) $w->private,
                'year' => (int) ($w->year ?? 2026),
            ];
        })->values();

        $result = [
            'id' => $row->id,
            'share' => $row->share,
            'publicKey' => $row->public_key,
            'nickname' => $row->nickname,
            'greeting' => $row->greeting,
            'style' => $row->style,
            'scene' => $row->scene,
            'lights' => $row->lights,
            'now' => ReleaseClock::now(),
            'createdAt' => Carbon::parse($row->created_at, 'UTC')->timestamp,
            'snow' => (bool) $row->snow,
            'sway' => (bool) $row->sway,
            'growth' => $row->growth,
            'accepting' => (bool) $row->accepting,
            'visibility' => $row->visibility ?? 'public',
            'year' => (int) ($row->year ?? 2026),
            'inheritedFrom' => $row->inherited_from ?? null,
            'collectiveOptIn' => (bool) ($row->collective_opt_in ?? false),
            'collectiveSlot' => isset($row->collective_slot) && $row->collective_slot !== null ? (int) $row->collective_slot : null,
            'topper' => $row->topper,
            'foreground' => $row->foreground,
            'track' => $row->track,
            'opensAt' => $opensAt ? $opensAt->timestamp : null,
            'wishes' => $items,
        ];
        if ($owner) {
            $posMap = [];
            foreach ($rawItems as $w) {
                if ($w->slot !== null) {
                    $posMap[$w->id] = (int) $w->slot;
                }
            }
            $result['layoutRevision'] = $this->revision($posMap);
            $result['wishStats'] = WishPreview::statistics($rawItems);
            $result['villageMemories'] = DB::table('village_members as m')
                ->join('villages as v', 'm.village_id', '=', 'v.id')
                ->where('m.tree_id', $row->id)->where('m.status', 'approved')
                ->orderBy('m.joined_at')->get(['v.name', 'v.year', 'm.joined_at'])
                ->map(static fn (object $v) => [
                    'name' => $v->name,
                    'year' => (int) $v->year,
                    'joinedAt' => Carbon::parse($v->joined_at, 'UTC')->timestamp,
                ])->all();
            $result['unreadNotifications'] = DB::table('tree_notifications')->where('tree_id', $row->id)->where('read', false)->count();
        }
        return $result;
    }

    private function validPoint(string $encoded): bool
    {
        $raw = base64_decode($encoded, true);
        if (!$raw || strlen($raw) !== 65 || $raw[0] !== "\x04") {
            return false;
        }
        // SubjectPublicKeyInfo for an uncompressed prime256v1 point.
        $spki = hex2bin('3059301306072a8648ce3d020106082a8648ce3d030107034200') . $raw;
        return openssl_pkey_get_public("-----BEGIN PUBLIC KEY-----\n" . chunk_split(base64_encode($spki), 64, "\n") . "-----END PUBLIC KEY-----\n") !== false;
    }

    public function create(Request $r): array
    {
        abort_if((bool) $this->settings->get('maintenance_mode', false), 503, '站点正在例行维护中，请稍后再试');
        abort_if((bool) $this->settings->get('pause_tree_creation', false) || !$this->settings->featureEnabled('tree_creation'), 503, '当前暂缓创建新圣诞树，请稍后再试');
        $data = $r->validate(self::FIELDS + [
            'opensAt' => 'nullable|integer|min:1|max:4102444799',
            'publicKey' => 'required|string|size:88',
            'ownerHash' => 'required|string|size:64|regex:/^[0-9a-f]+$/D',
            'year' => 'sometimes|integer|between:2025,2099',
            'inheritedFrom' => 'nullable|uuid',
        ]);
        abort_unless($this->validPoint($data['publicKey']), 422, '公钥无效');
        $this->assertSafePublicText($data['nickname'] ?? null, '树主昵称', $r);
        $this->assertSafePublicText($data['greeting'] ?? null, '欢迎语', $r);
        $opens = $data['opensAt'] ?? null;
        abort_if(!$opens && ($data['growth'] ?? '') === 'time', 422, '按时间成长需要先设置拆信时间');
        abort_if($opens && $opens <= ReleaseClock::now(), 422, '请选择将来的拆信时间');

        $vis = $data['visibility'] ?? 'unlisted';
        // Privacy invariant: only public trees may participate in The Everpine Collective.
        $optIn = $vis === 'public' && (bool) ($data['collectiveOptIn'] ?? false) && $this->settings->featureEnabled('collective');

        $id = (string) Str::uuid();
        $now = now()->utc();
        $year = (int) ($data['year'] ?? $now->copy()->addHours(8)->year);
        // A 2027 space is an entry into the New Year activity. Keep the same
        // server-side feature gate on creation and fireworks APIs so a closed
        // activity cannot leave users with a space they cannot use.
        abort_if(array_key_exists('year', $data) && $year === 2027 && !$this->settings->featureEnabled('new_year_activity'), 503, '元旦活动暂不可用');
        $treeFields = $r->only(array_diff(array_keys(self::FIELDS), ['collectiveOptIn']));

        $result = DB::transaction(function () use ($treeFields, $vis, $optIn, $id, $data, $opens, $now, $year) {
            $collectiveSlot = $optIn ? $this->collective->allocateSlot() : null;
            DB::table('trees')->insert($treeFields + [
                'visibility' => $vis,
                'year' => $year,
                'inherited_from' => $data['inheritedFrom'] ?? null,
                'collective_opt_in' => $optIn,
                'collective_slot' => $collectiveSlot,
                'collective_joined_at' => $optIn ? $now : null,
                'collective_updated_at' => $optIn ? $now->format('Y-m-d H:i:s.u') : null,
                'id' => $id,
                'share' => bin2hex(random_bytes(16)),
                'public_key' => $data['publicKey'],
                'owner_hash' => $data['ownerHash'],
                'opens_at' => $opens ? Carbon::createFromTimestampUTC($opens) : null,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
            return $this->view(DB::table('trees')->find($id), true);
        });
        if ($optIn) {
            $this->collective->invalidateCache();
        }
        return $result;
    }

    public function show(string $share): array
    {
        return $this->view($this->shared($share));
    }

    public function mine(Request $r, string $tree): array
    {
        $result=$this->view($this->owner($r,$tree,allowDevice:true),true);
        if ($device=$r->attributes->get('everpine.device')) {
            unset($result['share'],$result['villageMemories'],$result['inheritedFrom'],$result['collectiveSlot'],$result['layoutRevision']);
            $result['deviceAccess']=['id'=>$device->id,'expires'=>(int)$device->expires];
        }
        return $result;
    }

    public function edit(Request $r, string $tree): array
    {
        $data = $r->validate(self::FIELDS + ['opensAt' => 'missing', 'opens_at' => 'missing']);
        $this->assertSafePublicText($data['nickname'] ?? null, '树主昵称', $r);
        $this->assertSafePublicText($data['greeting'] ?? null, '欢迎语', $r);
        $treeFields = $r->only(array_diff(array_keys(self::FIELDS), ['collectiveOptIn']));

        $result = DB::transaction(function () use ($r, $tree, $data, $treeFields) {
            $row = $this->owner($r, $tree, true);
            abort_if(!$row->opens_at && $r->input('growth') === 'time', 422, '此树未设置拆信时间');

            $vis = $data['visibility'] ?? ($row->visibility ?? 'public');
            $wantedOptIn = array_key_exists('collectiveOptIn', $data)
                ? (bool) $data['collectiveOptIn']
                : (bool) ($row->collective_opt_in ?? false);
            $optIn = $vis === 'public' && $wantedOptIn;

            $slot = $row->collective_slot;
            $joinedAt = $row->collective_joined_at;
            $now = now()->utc();
            if ($optIn && $slot === null) {
                $slot = $this->collective->allocateSlot();
                $joinedAt = $now;
            } elseif (!$optIn) {
                $slot = null;
            }

            DB::table('trees')->where('id', $tree)->update($treeFields + [
                'visibility' => $vis,
                'collective_opt_in' => $optIn,
                'collective_slot' => $slot,
                'collective_joined_at' => $joinedAt,
                'collective_updated_at' => $now->format('Y-m-d H:i:s.u'),
                'updated_at' => $now,
            ]);
            return $this->mine($r, $tree);
        });
        $this->collective->invalidateCache();
        return $result;
    }

    public function renew(Request $r, string $tree): array
    {
        $result = DB::transaction(function () use ($r, $tree) {
            $this->owner($r, $tree, true);
            DB::table('trees')->where('id', $tree)->update([
                'share' => bin2hex(random_bytes(16)),
                'collective_updated_at' => now()->utc()->format('Y-m-d H:i:s.u'),
                'updated_at' => now()->utc(),
            ]);
            AlertEngine::emit($tree,'security',(string)Str::uuid());
            return $this->mine($r, $tree);
        });
        $this->collective->invalidateCache();
        return $result;
    }

    public function receiving(Request $r, string $tree): array
    {
        $r->validate(['accepting' => 'required|boolean']);
        $result = DB::transaction(function () use ($r, $tree) {
            $this->owner($r, $tree, true);
            DB::table('trees')->where('id', $tree)->update([
                'accepting' => $r->boolean('accepting'),
                'collective_updated_at' => now()->utc()->format('Y-m-d H:i:s.u'),
                'updated_at' => now()->utc(),
            ]);
            return $this->mine($r, $tree);
        });
        $this->collective->invalidateCache();
        return $result;
    }

    public function layout(Request $r, string $tree): array
    {
        $data = $r->validate(['revision' => 'required|string|size:64', 'positions' => 'required|array']);
        $result = DB::transaction(function () use ($r, $tree, $data) {
            $row = $this->owner($r, $tree, true);
            $current = DB::table('wishes')->where('tree_id', $tree)->whereNotNull('slot')
                ->lockForUpdate()->pluck('slot', 'id')->all();
            abort_unless(
                hash_equals($this->revision($current), $data['revision']),
                409,
                '树上的挂件有变化，未保存这次调整。请刷新布局后再试。'
            );
            $positions = $data['positions'];
            abort_if(
                count($positions) !== count($current) || array_diff_key($current, $positions),
                422,
                '请保留全部可见挂件'
            );
            $pages = [];
            foreach ($current as $slot) {
                $pages[intdiv($slot, self::PAGE_SIZE)] = true;
            }
            $used = [];
            $moves = [];
            foreach ($positions as $id => $slot) {
                abort_unless(
                    is_int($slot) && $slot >= 0 && isset($pages[intdiv($slot, self::PAGE_SIZE)]) && !isset($used[$slot]),
                    422,
                    '请选择已有页面中不重复的枝位'
                );
                $used[$slot] = true;
                if ($current[$id] !== $slot) {
                    $moves[$id] = $slot;
                }
            }
            // Free only the affected positions inside this transaction, so cycles of any length are safe.
            foreach (array_chunk(array_keys($moves), 200) as $ids) {
                DB::table('wishes')->where('tree_id', $tree)->whereIn('id', $ids)->update(['slot' => null]);
            }
            foreach (array_chunk($moves, 200, true) as $group) {
                $bindings = [];
                foreach ($group as $id => $slot) {
                    array_push($bindings, $id, $slot);
                }
                $cases = str_repeat(' WHEN ? THEN ?', count($group));
                $holders = implode(',', array_fill(0, count($group), '?'));
                DB::update(
                    "UPDATE wishes SET slot = CASE id $cases END WHERE tree_id = ? AND id IN ($holders)",
                    array_merge($bindings, [$tree], array_keys($group))
                );
            }
            if ($moves) $this->touchDecorations($tree);
            return $this->view($row, true);
        });
        if ($result['collectiveOptIn']) $this->collective->invalidateCache();
        return $result;
    }

    /** Update the incremental cursor in the same transaction as the visible change. */
    private function touchDecorations(string $tree): void
    {
        DB::table('trees')->where('id', $tree)->where('collective_opt_in', true)
            ->update(['collective_updated_at' => now()->utc()->format('Y-m-d H:i:s.u')]);
    }

    private function chooseSlot(string $tree, ?int $preferred): int
    {
        // Called inside a transaction with the parent tree locked. Absolute slots
        // group into pages of 21 without moving existing encrypted messages.
        $pageSize = self::PAGE_SIZE;
        $used = array_fill_keys(
            DB::table('wishes')->where('tree_id', $tree)->whereNotNull('slot')->pluck('slot')->all(),
            true
        );
        $first = 0;
        while (isset($used[$first])) {
            $first++;
        }
        $page = intdiv($first, $pageSize);
        if ($preferred !== null) {
            $wanted = intdiv($preferred, $pageSize);
            $occupied = false;
            for ($i = 0; $i < $pageSize; $i++) {
                if (isset($used[$wanted * $pageSize + $i])) {
                    $occupied = true;
                    break;
                }
            }
            // A stale client may have seen a different set of pages. Never create
            // arbitrary gaps or overwrite another user's slot.
            if ($wanted === $page || $occupied) {
                if (!isset($used[$preferred])) {
                    return $preferred;
                }
                $page = $wanted;
            }
        }
        $start = $page * $pageSize;
        $free = array_diff_key(array_fill($start, $pageSize, true), $used);
        return $free ? array_rand($free) : $first;
    }

    private function validateBox(Request $r): string
    {
        $box = $r->validate([
            'box' => 'required|array:epk,salt,wrapped,iv,cipher,v',
            'box.epk' => 'required|string|size:88',
            'box.salt' => 'required|string|size:24',
            'box.wrapped' => 'required|string|size:56',
            'box.iv' => 'required|string|size:16',
            'box.v' => 'required|integer|in:1,2,3',
            'box.cipher' => 'required|string|max:1600032',
        ])['box'];
        abort_unless($this->validPoint($box['epk']), 422);
        foreach (['salt' => 16, 'wrapped' => 40, 'iv' => 12] as $field => $size) {
            abort_unless(strlen((string) base64_decode($box[$field], true)) === $size, 422);
        }
        $decoded = base64_decode($box['cipher'], true);
        abort_unless($decoded !== false, 422, '密信编码无效');
        // v1: 1..300,000 Unicode scalars (4..1,200,000 bytes) + 16-byte GCM tag.
        // v2: 4-byte stationery header + 1..300,000 Unicode scalars (8..1,200,004 bytes) + 16-byte GCM tag.
        $size = strlen($decoded) - 16;
        $box['v'] = (int) $box['v'];
        if ($box['v'] === 3) {
            abort_unless(in_array($size, [4096,16384,65536,262144,524288,1048576,1200008], true), 422, '密信长度无效');
        } elseif ($box['v'] === 1) {
            abort_unless($size > 0 && $size <= 1200000 && $size % 4 === 0, 422, '密信长度无效');
        } else {
            abort_unless($size >= 8 && $size <= 1200004 && $size % 4 === 0, 422, '密信长度无效');
        }
        return json_encode($box, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES);
    }

    private function storeWish(Request $r, callable $fetchLockedTree): array
    {
        abort_if((bool) $this->settings->get('maintenance_mode', false), 503, '站点正在例行维护中，请稍后再试');
        abort_if((bool) $this->settings->get('pause_wish_submission', false) || !$this->settings->featureEnabled('wish_submission'), 503, '当前暂缓提交新祝福，请稍后再试');
        $themes = config('everpine.stationery_themes', []);
        $wraps = config('everpine.wrap_presets', []);
        $maxAtt = (int) ($this->settings->get('media_quotas', [])['max_attachments_per_wish'] ?? 10);
        $data = $r->validate([
            'slot' => 'nullable|integer|between:0,4294967279',
            'author' => 'nullable|string|max:24',
            'face' => 'nullable|integer|between:0,5',
            'revealMode' => 'sometimes|in:anonymous,immediate,on_open,scheduled',
            'revealAt' => 'nullable|integer|min:1|max:4102444799',
            'ornament' => 'required|integer|between:0,99',
            'paper' => ['nullable', 'string', Rule::in($themes)],
            'wrap' => ['nullable', 'string', Rule::in($wraps)],
            'wrapCustom' => 'nullable|array',
            'format' => 'sometimes|in:plain,rich',
            'private' => 'required|boolean',
            'senderTokenHash' => 'nullable|string|size:64|regex:/^[0-9a-f]+$/D',
            'replyPublicKey' => 'nullable|string|size:88',
            'attachmentIds' => "nullable|array|max:{$maxAtt}",
            'attachmentIds.*' => 'uuid',
        ]);
        if (!empty($data['replyPublicKey'])) {
            abort_unless($this->validPoint($data['replyPublicKey']), 422, '回信公钥无效');
        }
        $this->assertSafePublicText($data['author'] ?? null, '发布昵称', $r);
        $private = (bool) $data['private'];
        $box = null;
        if ($private) {
            abort_if($r->has('content'), 422);
            // Private wish plaintext is never sent to or inspected by the server.
            $box = $this->validateBox($r);
        } else {
            abort_if($r->has('box'), 422);
            $r->validate(['content' => 'required|string|max:300000']);
            $content = (string) $r->input('content');
            abort_if(WishPreview::withoutBlankPrefix($content) === '', 422, '请至少输入一个可见字符');
            $this->assertSafePublicText($content, '祝福内容', $r);
        }

        $preview = WishPreview::columns($r, $private, $data['format'] ?? 'plain');
        $revealMode = $data['revealMode'] ?? 'immediate';
        $rawAuthor = $data['author'] ?? null;
        // Delayed identity reveal protection: store author only in revealed_author (never in immediate author) until unlock.
        $publicAuthorNow = $revealMode === 'immediate' ? $rawAuthor : null;
        $delayedAuthor = in_array($revealMode, ['on_open', 'scheduled'], true) ? $rawAuthor : null;

        $paused = '树主已暂停收信。请保留当前草稿，恢复后再试。';
        $defaultMax = (int) $this->settings->get('default_wish_quota', config('everpine.max_wishes_per_tree', 1000));
        $result = DB::transaction(function () use ($r, $fetchLockedTree, $data, $preview, $private, $box, $paused, $defaultMax, $revealMode, $publicAuthorNow, $delayedAuthor) {
            $row = $fetchLockedTree();
            abort_unless($row->accepting, 409, $paused);
            $maxWishes = isset($row->wish_quota) && $row->wish_quota !== null ? (int) $row->wish_quota : $defaultMax;
            $count = DB::table('wishes')->where('tree_id', $row->id)->count();
            abort_if($count >= $maxWishes, 422, '这棵树的祝福数量已达上限');
            $slot = $this->chooseSlot($row->id, $data['slot'] ?? null);
            $id = (string) Str::uuid();
            $now = now()->utc();
            // Recheck after the tree lock. A stale selection must never publish a name immediately.
            if ($revealMode === 'scheduled') {
                abort_if((int) ($data['revealAt'] ?? 0) <= $now->timestamp, 422, '请选择将来的署名揭晓时间。');
            }
            DB::table('wishes')->insert([
                'tree_id' => $row->id,
                'id' => $id,
                'slot' => $slot,
                'author' => $publicAuthorNow,
                'author_face' => $publicAuthorNow !== null ? ($data['face'] ?? null) : null,
                ...$preview,
                'reveal_mode' => $revealMode,
                'reveal_at' => $revealMode === 'scheduled' ? Carbon::createFromTimestampUTC((int) $data['revealAt']) : null,
                'revealed_author' => $delayedAuthor,
                'sender_token_hash' => $data['senderTokenHash'] ?? null,
                'reply_public_key' => $data['replyPublicKey'] ?? null,
                'ornament' => $data['ornament'],
                'paper' => $data['paper'] ?? null,
                'wrap' => $data['wrap'] ?? null,
                'wrap_custom' => isset($data['wrapCustom']) ? json_encode($data['wrapCustom'], JSON_UNESCAPED_UNICODE) : null,
                'format' => $data['format'] ?? 'plain',
                'private' => $private,
                'year' => (int) ($row->year ?? $now->copy()->addHours(8)->year),
                'box' => $box,
                'content' => $private ? null : $r->input('content'),
                'created_at' => $now->format('Y-m-d H:i:s.u'),
                'updated_at' => $now,
            ]);
            if (!empty($data['attachmentIds'])) {
                $attached = DB::table('wish_attachments')
                    ->where('tree_id', $row->id)
                    ->whereNull('wish_id')
                    ->whereNull('capsule_id')
                    ->where('encrypted', $private)
                    ->whereIn('id', $data['attachmentIds'])
                    ->update(['wish_id' => $id]);
                abort_unless($attached === count($data['attachmentIds']), 422, '附件状态或加密方式与信件不一致，请重新选择附件');
            }
            AlertEngine::emit($row->id,'new_wish',$id);
            if ($row->collective_opt_in ?? false) {
                DB::table('trees')->where('id', $row->id)->update([
                    'collective_updated_at' => $now->format('Y-m-d H:i:s.u'),
                ]);
            }
            return ['id' => $id, 'slot' => $slot, 'paper' => $data['paper'] ?? null, 'wrap' => $data['wrap'] ?? null];
        });
        $this->collective->invalidateCache();
        return $result;
    }

    public function hang(Request $r, string $share): array
    {
        $paused = '树主已暂停收信。请保留当前草稿，恢复后再试。';
        abort_unless($this->shared($share)->accepting, 409, $paused);
        return $this->storeWish($r, fn () => $this->shared($share, true));
    }

    public function hangAsOwner(Request $r, string $tree): array
    {
        $paused = '树主已暂停收信。请保留当前草稿，恢复后再试。';
        abort_unless($this->owner($r, $tree)->accepting, 409, $paused);
        return $this->storeWish($r, fn () => $this->owner($r, $tree, true));
    }

    private function reveal(object $row, string $id, bool $owner): array
    {
        ReleaseClock::requireOpen($row->opens_at);
        $opensAt = $row->opens_at ? Carbon::parse($row->opens_at, 'UTC') : null;
        $wish = DB::table('wishes')->where('tree_id', $row->id)
            ->when(!$owner, fn ($q) => $q->whereNotNull('slot')->where('private', false))
            ->find($id);
        abort_unless($wish, 404, '这封信不可见');

        $attachments = DB::table('wish_attachments')
            ->where('wish_id', $wish->id)
            ->orderBy('created_at')
            ->get(['id', 'kind', 'encrypted', 'mime', 'size_bytes', 'duration_sec', 'meta'])
            ->map(static fn (object $a) => [
                'id' => $a->id,
                'kind' => $a->kind,
                'encrypted' => (bool) $a->encrypted,
                'mime' => $a->mime,
                'sizeBytes' => (int) $a->size_bytes,
                'durationSec' => $a->duration_sec !== null ? (int) $a->duration_sec : null,
                'meta' => $a->meta ? json_decode($a->meta, true) : null,
            ])->all();

        $base = [
            'paper' => $wish->paper,
            'wrap' => $wish->wrap,
            'wrapCustom' => $wish->wrap_custom ? json_decode($wish->wrap_custom, true) : null,
            'format' => $wish->format ?? 'plain',
            'author' => $this->effectiveAuthor($wish, $opensAt),
            'replyPublicKey' => $owner ? $wish->reply_public_key : null,
            'attachments' => $attachments,
        ];
        if ($wish->private) {
            return $base + ['box' => json_decode($wish->box, true)];
        }
        return $base + ['content' => $wish->content];
    }

    public function read(string $share, string $id): array
    {
        return $this->reveal($this->shared($share), $id, false);
    }

    public function open(Request $r, string $tree, string $id): array
    {
        return $this->reveal($this->owner($r, $tree, allowDevice:true), $id, true);
    }

    /** Acknowledge only after successful local decryption and display, never on a preview GET. */
    public function seenWish(Request $r, string $tree, string $id): array
    {
        $row = $this->owner($r, $tree, allowDevice:true);
        ReleaseClock::requireOpen($row->opens_at);
        $wish = DB::table('wishes')->where('tree_id', $tree)->where('id', $id);
        abort_unless($wish->exists(), 404);
        $first = (bool) $wish->whereNull('opened_at')->update(['opened_at' => now()->utc()]);
        if ($first && AlertEngine::prefs($tree)['opened']) AlertEngine::sender($id,'opened',$id);
        return ['opened' => true, 'first' => $first];
    }

    public function moderate(Request $r, string $tree, string $id): array
    {
        $r->validate(['hidden' => 'required|boolean']);
        $result = DB::transaction(function () use ($r, $tree, $id) {
            $row = $this->owner($r, $tree, true);
            $wish = DB::table('wishes')->where('tree_id', $tree)->find($id);
            abort_unless($wish, 404);
            $slot = $r->boolean('hidden') ? null : ($wish->slot ?? $this->chooseSlot($tree, null));
            DB::table('wishes')->where('id', $id)->update(['slot' => $slot, 'updated_at' => now()->utc()]);
            $this->touchDecorations($tree);
            return $this->view($row, true);
        });
        if ($result['collectiveOptIn']) $this->collective->invalidateCache();
        return $result;
    }

    public function destroyWish(Request $r, string $tree, string $id): array
    {
        $result = DB::transaction(function () use ($r, $tree, $id) {
            $row = $this->owner($r, $tree, true);
            $deleted = DB::table('wishes')->where('tree_id', $tree)->where('id', $id)->delete();
            abort_unless($deleted > 0, 404, '未找到这封祝福');
            $this->touchDecorations($tree);
            return $this->view($row, true);
        });
        $this->collective->invalidateCache();
        return $result;
    }

    public function reportStatus(Request $r, string $tree, string $id): array
    {
        $this->owner($r, $tree);
        $status = DB::table('wish_reports')->where('tree_id', $tree)->where('wish_id', $id)
            ->orderByDesc('created_at')->value('status');
        return ['status' => $status];
    }

    public function reportWish(Request $r, string $tree, string $id): array
    {
        $categories = config('everpine.report_categories', ['other']);
        $data = $r->validate([
            'category' => ['required', 'string', Rule::in($categories)],
            'note' => 'nullable|string|max:500',
            'includePlaintext' => 'required|boolean',
            'plaintext' => 'nullable|string|max:300000',
        ]);
        return DB::transaction(function () use ($r, $tree, $id, $data) {
            $row = $this->owner($r, $tree, true);
            if ($data['includePlaintext']) ReleaseClock::requireOpen($row->opens_at, '拆封后才能附带原文');
            $wish = DB::table('wishes')->where('tree_id', $tree)->find($id);
            abort_unless($wish, 404, '未找到这封祝福');
            $include = (bool) $data['includePlaintext'];
            $reportedContent = null;
            if ($include) {
                // For private wishes, plaintext is ONLY recorded if the owner explicitly decrypts and submits it.
                $reportedContent = $wish->private
                    ? ($data['plaintext'] ?? null)
                    : ($data['plaintext'] ?? $wish->content);
            }
            if ($include) {
                abort_unless(is_string($reportedContent) && trim($reportedContent) !== '', 422, '未读取到原文，请重新拆信后再试');
            }
            // The owner row is locked above. A retry of the same evidence is idempotent.
            $previous = DB::table('wish_reports')->where('tree_id',$tree)->where('wish_id',$id)
                ->where('status','!=','resolved')->where('category',$data['category'])
                ->where('include_plaintext',$include)->where('note',$data['note'] ?? null)
                ->orderByDesc('created_at')->first();
            if ($previous && $previous->reported_content === $reportedContent) {
                return ['id' => $previous->id, 'recorded' => true, 'status' => $previous->status];
            }
            $reportId = (string) Str::uuid();
            DB::table('wish_reports')->insert([
                'id' => $reportId,
                'tree_id' => $tree,
                'wish_id' => $id,
                'category' => $data['category'],
                'note' => $data['note'] ?? null,
                'include_plaintext' => $include,
                'reported_content' => $reportedContent,
                'created_at' => now()->utc(),
            ]);
            return ['id' => $reportId, 'recorded' => true, 'status' => 'open'];
        });
    }

    /** Sender edit before unseal (authenticated strictly via unguessable X-Sender-Token, never by ID alone). */
    public function senderUpdateWish(Request $r, string $id): array
    {
        $token = (string) $r->header('X-Sender-Token', '');
        abort_unless(strlen($token) >= 32, 403, '缺少发送者管理凭证');
        $wish = DB::table('wishes')->where('id', $id)->first();
        abort_unless($wish && $wish->sender_token_hash && hash_equals($wish->sender_token_hash, hash('sha256', $token)), 403, '发送者管理凭证无效');
        $tree = DB::table('trees')->where('id', $wish->tree_id)->first();
        abort_unless($tree, 404);
        ReleaseClock::requireSealed($tree->opens_at, '该祝福已到拆封时间，无法再修改');

        $themes = config('everpine.stationery_themes', []);
        $wraps = config('everpine.wrap_presets', []);
        $data = $r->validate([
            'paper' => ['nullable', 'string', Rule::in($themes)],
            'wrap' => ['nullable', 'string', Rule::in($wraps)],
            'format' => 'sometimes|in:plain,rich',
        ]);
        $updates = ['updated_at' => now()->utc()];
        if (array_key_exists('paper', $data)) $updates['paper'] = $data['paper'];
        if (array_key_exists('wrap', $data)) $updates['wrap'] = $data['wrap'];
        if (array_key_exists('format', $data)) $updates['format'] = $data['format'];

        if ($wish->private) {
            abort_if($r->has('content'), 422);
            $updates['box'] = $this->validateBox($r);
        } else {
            $r->validate(['content' => 'required|string|max:300000']);
            $content = (string) $r->input('content');
            abort_if(WishPreview::withoutBlankPrefix($content) === '', 422, '请至少输入一个可见字符');
            $this->assertSafePublicText($content, '祝福内容', $r);
            $updates['content'] = $content;
        }
        $updates += WishPreview::columns($r, (bool) $wish->private, $data['format'] ?? $wish->format ?? 'plain', $wish);
        $this->beforeRelease($wish, fn ($query) => $query->update($updates));
        AlertEngine::emit($wish->tree_id,'modified',(string)Str::uuid());
        return ['ok' => true, 'id' => $id];
    }

    /** Sender withdraw before unseal (authenticated strictly via X-Sender-Token). */
    public function senderWithdrawWish(Request $r, string $id): array
    {
        $token = (string) $r->header('X-Sender-Token', '');
        abort_unless(strlen($token) >= 32, 403, '缺少发送者管理凭证');
        $wish = DB::table('wishes')->where('id', $id)->first();
        abort_unless($wish && $wish->sender_token_hash && hash_equals($wish->sender_token_hash, hash('sha256', $token)), 403, '发送者管理凭证无效');
        $tree = DB::table('trees')->where('id', $wish->tree_id)->first();
        abort_unless($tree, 404);
        $this->beforeRelease($wish, function ($query) use ($wish) {
            $query->delete();
            $this->touchDecorations($wish->tree_id);
        });
        AlertEngine::emit($wish->tree_id,'withdrawn',$id);
        $this->collective->invalidateCache();
        return ['ok' => true, 'withdrawn' => true];
    }

    /** Re-check after validation and lock waits, immediately before a sender mutation. */
    private function beforeRelease(object $wish, callable $mutate): void
    {
        DB::transaction(function () use ($wish, $mutate) {
            $parent = DB::table('trees')->where('id', $wish->tree_id)->lockForUpdate()->first(['opens_at']);
            abort_unless($parent, 404);
            $query = DB::table('wishes')->where('id', $wish->id)->where('tree_id', $wish->tree_id)
                ->where('sender_token_hash', $wish->sender_token_hash);
            abort_unless((clone $query)->lockForUpdate()->first(['id']), 404);
            ReleaseClock::requireSealed($parent->opens_at, '已经到了拆封时间，不能再修改或撤回');
            $mutate($query);
        }, 3);
    }

    /** Tree owner sends a thank-you reply after unsealing a wish. */
    public function replyWish(Request $r, string $tree, string $id): array
    {
        $row = $this->owner($r, $tree);
        ReleaseClock::requireOpen($row->opens_at, '拆封后才能发送感谢回信');
        $wish = DB::table('wishes')->where('tree_id', $tree)->where('id', $id)->first();
        abort_unless($wish, 404, '未找到该祝福');

        $themes = config('everpine.stationery_themes', []);
        $data = $r->validate([
            'paper' => ['nullable', 'string', Rule::in($themes)],
            'private' => 'required|boolean',
            'attachmentsMeta' => 'nullable|array',
        ]);
        $private = (bool) $data['private'];
        $box = null;
        $content = null;
        if ($private) {
            $box = $this->validateBox($r);
        } else {
            $r->validate(['content' => 'required|string|max:10000']);
            $content = (string) $r->input('content');
            abort_if(trim($content) === '', 422, '请输入回信内容');
            $this->assertSafePublicText($content, '感谢回信', $r);
        }
        $replyId = (string) Str::uuid();
        DB::table('wish_replies')->insert([
            'id' => $replyId,
            'wish_id' => $id,
            'tree_id' => $tree,
            'paper' => $data['paper'] ?? 'classic-christmas',
            'private' => $private,
            'content' => $content,
            'box' => $box,
            'attachments_meta' => isset($data['attachmentsMeta']) ? json_encode($data['attachmentsMeta'], JSON_UNESCAPED_UNICODE) : null,
            'created_at' => now()->utc(),
        ]);
        AlertEngine::sender($id,'reply_received',$replyId);
        return ['id' => $replyId, 'ok' => true];
    }

    /** View thank-you replies (accessible by tree owner OR anonymous sender with X-Sender-Token). */
    public function listReplies(Request $r, string $id): array
    {
        $wish = DB::table('wishes')->where('id', $id)->first();
        abort_unless($wish, 404);
        $tree = DB::table('trees')->where('id', $wish->tree_id)->first();
        abort_unless($tree, 404);
        $isOwner = \App\Services\TreeDevice::allows($r,$tree);
        $senderToken = (string) $r->header('X-Sender-Token', '');
        $isSender = $wish->sender_token_hash && $senderToken !== ''
            && hash_equals($wish->sender_token_hash, hash('sha256', $senderToken));
        abort_unless($isOwner || $isSender, 403, '仅树主或持有发送凭证的好友可查看感谢回信');
        ReleaseClock::requireOpen($tree->opens_at, '拆封后才能查看感谢回信');

        $rows = DB::table('wish_replies')->where('wish_id', $id)->orderBy('created_at')->get();
        return [
            'replies' => $rows->map(static fn (object $rep) => [
                'id' => $rep->id,
                'paper' => $rep->paper,
                'private' => (bool) $rep->private,
                'content' => $rep->private ? null : $rep->content,
                'box' => $rep->private ? json_decode($rep->box, true) : null,
                'attachmentsMeta' => $rep->attachments_meta ? json_decode($rep->attachments_meta, true) : null,
                'createdAt' => Carbon::parse($rep->created_at, 'UTC')->timestamp,
            ])->all(),
        ];
    }

    /** Owner in-app notifications (no private plaintext). */
    public function pulse(Request $r,string $tree): array
    {
        $row=$this->owner($r,$tree,allowDevice:true);
        $cursor=DB::table('alert_events')->where('tree_id',$tree)->max('id');
        $unread=DB::table('tree_notifications')->where('tree_id',$tree)->where('read',false)->count();
        return ['version'=>hash('sha256',$row->updated_at.'|'.$cursor),'unread'=>$unread,'now'=>ReleaseClock::now(),
            'interval'=>$this->settings->get('peak_protection',false)?24:3];
    }

    public function notifications(Request $r, string $tree): array
    {
        $this->owner($r, $tree,allowDevice:true);
        $data = $r->validate(['before'=>'sometimes|uuid', 'unread'=>'sometimes|boolean']);
        $treeNotes = DB::table('tree_notifications')->where('tree_id', $tree);
        $unread = (clone $treeNotes)->where('read', false);
        $query = $r->boolean('unread') ? clone $unread : clone $treeNotes;
        if (isset($data['before'])) {
            $cursor = (clone $treeNotes)->where('id', $data['before'])->first(['created_at','id']);
            abort_unless($cursor, 404, '请刷新通知列表');
            $query->where(fn($q) => $q->where('created_at', '<', $cursor->created_at)
                ->orWhere(fn($q) => $q->where('created_at', $cursor->created_at)->where('id', '<', $cursor->id)));
        }
        $rows = $query->orderByDesc('created_at')->orderByDesc('id')->limit(51)->get();
        return ['notifications'=>$rows->take(50), 'unread'=>$unread->count(),
            'next'=>$rows->count()>50 ? $rows[49]->id : null];
    }

    public function markNotificationsRead(Request $r, string $tree): array
    {
        $this->owner($r, $tree,allowDevice:true);
        $r->validate(['id'=>'sometimes|uuid']);
        DB::table('tree_notifications')->where('tree_id', $tree)->when($r->has('id'),fn($q)=>$q->where('id',$r->input('id')))->where('read', false)->update(['read' => true]);
        return ['ok' => true];
    }

    /** Data sovereignty: owner permanently deletes own tree and all its data. */
    public function destroyTree(Request $r, string $tree): array
    {
        $this->owner($r, $tree);
        DB::table('trees')->where('id', $tree)->delete();
        $this->collective->invalidateCache();
        return ['ok' => true, 'deleted' => true];
    }
}
