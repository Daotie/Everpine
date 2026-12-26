<?php

namespace App\Http\Controllers;

use App\Services\AlertEngine;
use App\Services\CollectiveService;
use App\Services\ContentFilter;
use App\Services\SiteSettingsService;
use App\Services\VillageAccess;
use App\Services\VillageLayout;
use App\Services\VillageStreet;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class VillageController extends Controller
{
    public function __construct(
        private readonly ContentFilter $filter,
        private readonly VillageAccess $access,
        private readonly CollectiveService $collective,
        private readonly SiteSettingsService $settings
    ) {}

    public function street(Request $r, string $slug, VillageStreet $street): JsonResponse
    {
        [$village] = $this->access->resolve($r, $slug);

        return response()->json($street->timetable($village))->header('Cache-Control', 'private, no-store');
    }

    public function index(Request $request): array
    {
        abort_unless($this->settings->featureEnabled('villages'), 403, '冬日小镇功能当前已暂停');
        $query = DB::table('villages')->orderByDesc('created_at');
        if ($request->boolean('mine')) {
            $token = (string) $request->bearerToken();
            abort_if($token === '', 403, '请选择一棵自己的树');
            $query->whereIn('id', DB::table('village_members')
                ->join('trees', 'village_members.tree_id', '=', 'trees.id')
                ->where('trees.owner_hash', hash('sha256', $token))
                ->where('village_members.status', 'approved')->select('village_members.village_id'));
        } else {
            $query->where('visibility', 'public')->limit(60);
        }
        $rows = $query->get();

        $ids = $rows->pluck('id')->all();
        $counts = $ids
            ? DB::table('village_members')
                ->select('village_id', DB::raw('COUNT(*) as cnt'))
                ->whereIn('village_id', $ids)
                ->where('status', 'approved')
                ->groupBy('village_id')->pluck('cnt', 'village_id')->all()
            : [];

        return [
            'villages' => $rows->map(static fn (object $v) => [
                'slug' => $v->slug,
                'name' => $v->name,
                'description' => $v->description,
                'theme' => $v->theme,
                'backdrop' => (int) $v->backdrop,
                'visibility' => $v->visibility,
                'year' => (int) $v->year,
                'memberCount' => (int) ($counts[$v->id] ?? 0),
                'ceremonyAt' => $v->ceremony_at ? Carbon::parse($v->ceremony_at, 'UTC')->timestamp : null,
            ])->all(),
        ];
    }

    public function create(Request $r): array
    {
        abort_unless($this->settings->featureEnabled('villages'), 403, '冬日小镇功能当前已暂停');
        abort_if((bool) $this->settings->get('maintenance_mode', false), 503, '站点维护中');

        $themes = config('everpine.village_themes', ['alpine', 'harbor', 'aurora', 'forest', 'starlight']);
        $data = $r->validate([
            'name' => 'required|string|max:48',
            'description' => 'nullable|string|max:200',
            'theme' => ['sometimes', 'string', Rule::in($themes)],
            'backdrop' => 'sometimes|integer|between:0,2',
            'visibility' => 'sometimes|in:public,unlisted,approval,private',
            'ceremonyAt' => 'nullable|integer|min:1|max:4102444799',
            'creatorTreeId' => 'required|uuid',
            'homeStyle' => ['sometimes', 'string', Rule::in(array_keys(VillageLayout::STYLES))],
        ]);

        foreach (['name', 'description'] as $f) {
            if (! empty($data[$f]) && ! $this->filter->check($data[$f])['ok']) {
                abort(422, '小镇名称或介绍包含受限内容，请修改后重试');
            }
        }

        // Verify creator genuinely owns the tree via Bearer token
        $tree = DB::table('trees')->where('id', $data['creatorTreeId'])->first();
        abort_unless($tree && hash_equals($tree->owner_hash, hash('sha256', (string) $r->bearerToken())), 403, '需要有效的树主密钥才能创建小镇');

        $id = (string) Str::uuid();
        $slug = 'v2-'.bin2hex(random_bytes(8));
        $inviteCode = bin2hex(random_bytes(16));
        $now = now()->utc();

        DB::transaction(function () use ($id, $slug, $inviteCode, $tree, $data, $now) {
            DB::table('villages')->insert([
                'id' => $id,
                'slug' => $slug,
                'invite_code' => $inviteCode,
                'owner_hash' => $tree->owner_hash,
                'name' => trim($data['name']),
                'description' => isset($data['description']) ? trim($data['description']) : null,
                'theme' => $data['theme'] ?? 'alpine',
                'backdrop' => $data['backdrop'] ?? 0,
                'visibility' => $data['visibility'] ?? 'unlisted',
                'ceremony_at' => ! empty($data['ceremonyAt']) ? Carbon::createFromTimestampUTC((int) $data['ceremonyAt']) : null,
                'year' => (int) $now->copy()->addHours(8)->year,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
            $memberId = (string) Str::uuid();
            DB::table('village_members')->insert([
                'id' => $memberId,
                'village_id' => $id,
                'tree_id' => $tree->id,
                'role' => 'creator',
                'status' => 'approved',
                'slot' => 0,
                'joined_at' => $now,
            ]);
            VillageLayout::settle($memberId, $data['homeStyle'] ?? null);
        });

        return $this->showVillage($r, $slug);
    }

    public function showVillage(Request $r, string $slug): array
    {
        [$village, $caller, $validInvite] = $this->access->resolve($r, $slug);
        $isAdmin = in_array($caller['role'], ['creator', 'admin'], true);
        $args = $r->validate([
            'start' => 'sometimes|integer|between:0,4294967295',
            'limit' => 'sometimes|integer|between:1,100',
            'q' => 'nullable|string|max:48',
            'favorites' => 'sometimes|boolean',
            'mine' => 'sometimes|boolean',
        ]);
        $start = (int) ($args['start'] ?? 0);
        $limit = (int) ($args['limit'] ?? 64);
        $search = $args['q'] ?? '';
        $byFilter = $search !== '' || $r->boolean('favorites') || $r->boolean('mine');
        $base = DB::table('village_members')->where('village_id', $village->id);
        $count = (clone $base)->where('status', 'approved')->count();
        $pendingMembers = [];
        if ($isAdmin && ! $byFilter && $start === 0) {
            $pendingMembers = (clone $base)->where('status', 'pending')
                ->join('trees', 'village_members.tree_id', '=', 'trees.id')
                ->orderBy('joined_at')->limit(100)->get(['village_members.id', 'nickname', 'style', 'joined_at'])
                ->map(fn ($m) => [
                    'memberId' => $m->id, 'nickname' => $m->nickname ?: '匿名朋友',
                    'style' => (int) $m->style, 'joinedAt' => Carbon::parse($m->joined_at, 'UTC')->timestamp,
                ])->all();
        }
        $members = $base->where('status', 'approved')
            ->join('trees', 'village_members.tree_id', '=', 'trees.id')
            ->leftJoin('village_homes as home', 'home.member_id', '=', 'village_members.id')
            ->leftJoin('village_favorites as fav', fn ($join) => $join
                ->on('fav.resident_id', '=', 'village_members.id')->where('fav.actor_id', $caller['memberId']))
            ->where('village_members.slot', '>=', $start)
            ->when(! $byFilter, fn ($q) => $q->where('village_members.slot', '<', $start + $limit))
            ->when($r->boolean('favorites'), fn ($q) => $q->whereNotNull('fav.actor_id'))
            ->when($r->boolean('mine'), fn ($q) => $q->where('village_members.id', $caller['memberId']))
            ->when($search !== '', fn ($q) => $q
                ->whereIn('trees.visibility', $caller['memberId'] ? ['public', 'unlisted'] : ['public'])
                ->whereRaw("trees.nickname LIKE ? ESCAPE '!'", ['%'.strtr($search, ['!' => '!!', '%' => '!%', '_' => '!_']).'%']))
            ->orderBy('village_members.slot')->limit($limit)
            ->get([
                'village_members.id as member_id', 'home.exterior', 'fav.actor_id',
                'village_members.role',
                'village_members.status',
                'village_members.slot',
                'village_members.joined_at',
                'trees.id as tree_id',
                'trees.share',
                'trees.public_key',
                'trees.nickname',
                'trees.greeting',
                'trees.style',
                'trees.scene',
                'trees.lights',
                'trees.topper',
                'trees.foreground',
                'trees.growth',
                'trees.visibility',
                'trees.accepting',
                'trees.opens_at',
                'trees.created_at',
            ]);

        $treeIds = $members->pluck('tree_id')->all();
        [$wishCounts, $samples] = $this->collective->decorations($treeIds);

        $approvedTrees = [];
        foreach ($members as $m) {
            $visCount = (int) ($wishCounts[$m->tree_id] ?? 0);
            $visibility = $m->visibility ?? 'public';
            $canVisit = $visibility === 'public' || ($visibility === 'unlisted' && $caller['role'] !== 'visitor');
            $rawPub = base64_decode((string) $m->public_key, true);
            $fp = $rawPub ? hash('sha256', $rawPub) : '';
            $slot = (int) $m->slot;

            // Never expose internal tree_id, owner_hash, or private wish content!
            $approvedTrees[] = [
                'memberId' => $isAdmin ? $m->member_id : null,
                'role' => $m->role,
                'look' => VillageLayout::outside($slug, $slot, $m->exterior),
                'houseType' => VillageLayout::houseType($m->exterior),
                'favorite' => $m->actor_id !== null,
                'slot' => $slot,
                'share' => $canVisit ? $m->share : null,
                'fingerprint' => $canVisit ? $fp : null,
                'canVisit' => $canVisit,
                'nickname' => $canVisit ? $m->nickname : null,
                'greeting' => $canVisit ? $m->greeting : null,
                'style' => (int) $m->style,
                'scene' => (int) $m->scene,
                'lights' => (int) $m->lights,
                'topper' => $m->topper !== null ? (int) $m->topper : null,
                'foreground' => (int) $m->foreground,
                'growth' => $m->growth,
                'growthStage' => $canVisit ? $this->collective->growthStage($m, $visCount, time()) : 4,
                'wishCount' => $canVisit ? $visCount : 0,
                'ornaments' => $canVisit ? array_column($samples[$m->tree_id] ?? [], 'ornament') : [],
                'ornamentSlots' => $canVisit ? array_column($samples[$m->tree_id] ?? [], 'slot') : [],
                'mine' => $caller['treeId'] === $m->tree_id,
                'accepting' => (bool) $m->accepting,
                'joinedAt' => Carbon::parse($m->joined_at, 'UTC')->timestamp,
                'updatedAt' => (string) $m->joined_at,
            ];
        }

        return [
            'village' => [
                'slug' => $village->slug,
                'name' => $village->name,
                'description' => $village->description,
                'theme' => $village->theme,
                'backdrop' => (int) $village->backdrop,
                'visibility' => $village->visibility,
                'year' => (int) $village->year,
                'ceremonyAt' => $village->ceremony_at ? Carbon::parse($village->ceremony_at, 'UTC')->timestamp : null,
                'inviteCode' => ($isAdmin || $validInvite) ? $village->invite_code : null,
                'memberCount' => $count,
                'plotCount' => (int) $village->next_plot,
                'seed' => $village->slug,
            ],
            'mySlot' => $caller['slot'],
            'callerRole' => $caller['role'],
            'trees' => $approvedTrees,
            'pendingMembers' => $pendingMembers,
            'serverTime' => time(),
        ];
    }

    public function join(Request $r, string $slug): array
    {
        abort_unless($this->settings->featureEnabled('villages'), 403, '冬日小镇功能当前已暂停');
        $village = DB::table('villages')->where('slug', $slug)->first();
        abort_unless($village, 404, '未找到该冬日小镇');

        $data = $r->validate([
            'treeId' => 'required|uuid',
            'inviteCode' => 'nullable|string|max:64',
            'homeStyle' => ['sometimes', 'string', Rule::in(array_keys(VillageLayout::STYLES))],
        ]);

        $tree = DB::table('trees')->where('id', $data['treeId'])->first();
        abort_unless($tree && hash_equals($tree->owner_hash, hash('sha256', (string) $r->bearerToken())), 403, '树主密钥无效');
        abort_if(($tree->visibility ?? 'public') === 'private', 422, '私密圣诞树不可加入公开小镇，请先调整树的访问权限');

        if (in_array($village->visibility, ['unlisted', 'private'], true)) {
            $inv = (string) ($data['inviteCode'] ?? '');
            abort_unless($inv !== '' && hash_equals($village->invite_code, $inv), 403, '需要有效的邀请码才能加入该小镇');
        }

        return DB::transaction(function () use ($village, $tree, $data) {
            $locked = DB::table('villages')->where('id', $village->id)->lockForUpdate()->first();
            abort_unless($locked, 404);
            $existing = DB::table('village_members')->where('village_id', $village->id)->where('tree_id', $tree->id)->first();
            if ($existing) {
                return ['status' => $existing->status, 'slot' => $existing->slot];
            }

            $status = $village->visibility === 'approval' ? 'pending' : 'approved';
            $slot = null;
            if ($status === 'approved') {
                $slot = $this->access->allocate($locked);
            }

            $memberId = (string) Str::uuid();
            DB::table('village_members')->insert([
                'id' => $memberId,
                'village_id' => $village->id,
                'tree_id' => $tree->id,
                'role' => 'member',
                'status' => $status,
                'slot' => $slot,
                'joined_at' => now()->utc(),
            ]);
            // Pending homes are not addressable until approval allocates a slot.
            // Rejecting a request deletes the corresponding home by foreign key.
            VillageLayout::settle($memberId, $data['homeStyle'] ?? null);

            $creator = DB::table('village_members')->where('village_id', $village->id)->where('role', 'creator')->value('tree_id');
            if ($creator) {
                AlertEngine::emit($creator, 'village', (string) Str::uuid());
            }

            return ['status' => $status, 'slot' => $slot];
        }, 3);
    }

    public function leave(Request $r, string $slug): array
    {
        $village = DB::table('villages')->where('slug', $slug)->first();
        abort_unless($village, 404);
        $data = $r->validate(['treeId' => 'required|uuid']);
        $tree = DB::table('trees')->where('id', $data['treeId'])->first();
        abort_unless($tree && hash_equals($tree->owner_hash, hash('sha256', (string) $r->bearerToken())), 403, '树主密钥无效');
        DB::table('village_members')
            ->where('village_id', $village->id)
            ->where('tree_id', $tree->id)
            ->where('role', '!=', 'creator')
            ->delete();

        return ['ok' => true];
    }

    public function moderateMember(Request $r, string $slug, string $memberId): array
    {
        $village = DB::table('villages')->where('slug', $slug)->first();
        abort_unless($village, 404);
        $caller = $this->access->caller($r, $village);
        abort_unless(in_array($caller['role'], ['creator', 'admin'], true), 403, '需要小镇管理员权限');

        $data = $r->validate(['action' => 'required|in:approve,reject,remove,promote,demote']);

        return DB::transaction(function () use ($village, $memberId, $r, $data) {
            $locked = DB::table('villages')->where('id', $village->id)->lockForUpdate()->first();
            abort_unless($locked, 404);
            $caller = $this->access->caller($r, $locked);
            abort_unless(in_array($caller['role'], ['creator', 'admin'], true), 403);
            $member = DB::table('village_members')->where('village_id', $village->id)->where('id', $memberId)->lockForUpdate()->first();
            abort_unless($member, 404, '未找到该成员');
            DB::afterCommit(fn () => AlertEngine::emit($member->tree_id, 'village', (string) Str::uuid()));
            abort_if($member->role === 'creator', 403, '不可修改小镇创建者');

            if ($member->role === 'admin' || in_array($data['action'], ['promote', 'demote'], true)) {
                abort_unless($caller['role'] === 'creator', 403, '只有镇长可管理管理员');
            }
            if (in_array($data['action'], ['approve', 'reject'], true)) {
                abort_unless($member->status === 'pending', 409, '入驻申请已处理');
            } else {
                abort_unless($member->status === 'approved', 409, '请先审核入驻申请');
            }

            if ($data['action'] === 'reject' || $data['action'] === 'remove') {
                DB::table('village_members')->where('id', $memberId)->delete();
            } elseif ($data['action'] === 'approve') {
                $slot = $this->access->allocate($locked);
                DB::table('village_members')->where('id', $memberId)->update(['status' => 'approved', 'slot' => $slot]);
            } elseif ($data['action'] === 'promote' && $caller['role'] === 'creator') {
                DB::table('village_members')->where('id', $memberId)->update(['role' => 'admin']);
            } elseif ($data['action'] === 'demote' && $caller['role'] === 'creator') {
                DB::table('village_members')->where('id', $memberId)->update(['role' => 'member']);
            }

            return ['ok' => true];
        }, 3);
    }
}
