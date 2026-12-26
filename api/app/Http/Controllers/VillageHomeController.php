<?php

namespace App\Http\Controllers;

use App\Services\ContentFilter;
use App\Services\VillageAccess;
use App\Services\VillageLayout;
use App\Services\VillageStreet;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

final class VillageHomeController extends Controller
{
    public function __construct(
        private readonly VillageAccess $access,
        private readonly ContentFilter $filter
    ) {}

    public function catalog(Request $r, string $slug): array
    {
        $this->access->resolve($r, $slug);

        return ['sizes' => VillageLayout::SIZES];
    }

    /**
     * Lock the membership row even for the first edit, when no home record exists.
     * A manager can moderate the village but never gains the resident's rights.
     */
    private function open(Request $r, string $slug, int $slot, bool $write = false, bool $outside = false): array
    {
        [$village, $caller] = $this->access->resolve($r, $slug, $write);
        $resident = DB::table('village_members')->where('village_id', $village->id)
            ->where('slot', $slot)->where('status', 'approved')
            ->when($write, fn ($q) => $q->lockForUpdate())->value('id');
        abort_unless($resident, 404, '这块宅地还没有住户');
        $mine = $caller['memberId'] === $resident;
        $row = DB::table('village_homes')->where('member_id', $resident)
            ->when($write, fn ($q) => $q->lockForUpdate())->first();
        $privacy = $row->privacy ?? 'public';
        if (! $mine && ! $outside) {
            abort_unless($privacy === 'public' || ($privacy === 'members' && $caller['memberId']), 403,
                $privacy === 'members' ? '这座小屋只向小镇居民开放' : '主人暂时关闭了小屋');
        }
        $actor = $caller['memberId'];
        if ($write && $actor) {
            abort_unless(DB::table('village_members')->where('id', $actor)->where('village_id', $village->id)
                ->where('status', 'approved')->sharedLock()->first(), 403, '请先加入小镇');
        }

        return compact('village', 'resident', 'actor', 'slot', 'mine', 'row', 'privacy');
    }

    private function entries(array $home, string $kind): array
    {
        $columns = ['m.slot', 't.nickname', 't.visibility', 'e.created_at'];
        if ($kind === 'notes') {
            array_push($columns, 'e.id', 'e.text');
        }

        return DB::table('village_'.$kind.' as e')
            ->join('village_members as m', 'e.actor_id', '=', 'm.id')
            ->join('trees as t', 'm.tree_id', '=', 't.id')
            ->where('m.village_id', $home['village']->id)->where('m.status', 'approved')
            ->where('e.resident_id', $home['resident'])->orderByDesc('e.created_at')
            ->when($kind === 'notes', fn ($query) => $query->orderByDesc('e.id'))
            ->limit($kind === 'notes' ? 50 : 30)->get($columns)
            ->map(static function ($entry) use ($home, $kind) {
                $visible = $entry->visibility === 'public' || ($entry->visibility === 'unlisted' && $home['actor']);

                return [
                    'slot' => (int) $entry->slot,
                    'nickname' => $visible && $entry->nickname ? $entry->nickname : '小镇居民',
                    'at' => Carbon::parse($entry->created_at, 'UTC')->timestamp,
                ] + ($kind === 'notes' ? ['id' => $entry->id, 'text' => $entry->text] : []);
            })->all();
    }

    private function view(array $home): array
    {
        $row = $home['row'];
        $inside = $row ? json_decode($row->interior, true) : [];
        $look = VillageLayout::outside($home['village']->slug, $home['slot'], $row?->exterior);

        return [
            'slot' => $home['slot'], 'mine' => $home['mine'], 'privacy' => $home['privacy'],
            'version' => (int) ($row->version ?? 0),
            'look' => array_replace($look, Arr::only($inside, ['paper', 'floor'])),
            'items' => $inside['items'] ?? VillageLayout::starter(),
            'rooms' => (object) ($inside['rooms'] ?? []),
            'visits' => $home['mine'] ? $this->entries($home, 'visits') : [],
            'notes' => $this->entries($home, 'notes'),
        ];
    }

    public function show(Request $r, string $slug, int $slot, VillageStreet $street): array
    {
        $home = $this->open($r, $slug, $slot);
        $view = $this->view($home);
        if ($home['mine']) {
            $view['npcVisits'] = $street->footprints($home['village'], $home['resident'], $slot);
        }

        return $view;
    }

    public function save(Request $r, string $slug, int $slot): array
    {
        $data = VillageLayout::validate($r);

        return DB::transaction(function () use ($r, $slug, $slot, $data) {
            $home = $this->open($r, $slug, $slot, true);
            abort_unless($home['mine'], 403, '只有主人可以装修这座小屋');
            $version = (int) ($home['row']->version ?? 0);
            abort_if((int) $data['version'] !== $version, 409, '小屋已在其他设备更新，请重新进入再装修');
            $outside = Arr::only($data['look'], VillageLayout::OUTSIDE);
            $shape = VillageLayout::houseType($home['row']?->exterior);
            if ($shape !== null) {
                $outside['houseType'] = $shape;
            }
            $previous = $home['row'] ? json_decode($home['row']->interior, true) : [];
            $rooms = $data['rooms'] ?? ($previous['rooms'] ?? []);
            // Older clients cannot represent a split-level home. Reject destructive downgrades.
            if (! isset($data['rooms'])) {
                foreach ($previous['items'] ?? [] as $item) {
                    abort_if(($item['zone'] ?? 'ground') !== 'ground' || isset($item['bundle']) ||
                        isset($item['finish']) || isset($item['tint']), 409, '请刷新页面后再装修这座小屋');
                }
            }
            $fields = [
                'version' => $version + 1, 'privacy' => $data['privacy'],
                'exterior' => json_encode($outside, JSON_THROW_ON_ERROR),
                'interior' => json_encode(Arr::only($data['look'], ['paper', 'floor']) + ['items' => $data['items'], 'rooms' => $rooms], JSON_THROW_ON_ERROR),
                'updated_at' => now()->utc(),
            ];
            if (! $home['row']) {
                DB::table('village_homes')->insert(['member_id' => $home['resident']] + $fields);
            } else {
                DB::table('village_homes')->where('member_id', $home['resident'])->update($fields);
            }
            $home['row'] = (object) $fields;
            $home['privacy'] = $data['privacy'];

            return $this->view($home);
        }, 3);
    }

    public function favorite(Request $r, string $slug, int $slot): array
    {
        $favorite = (bool) $r->validate(['favorite' => 'required|boolean'])['favorite'];

        return DB::transaction(function () use ($r, $slug, $slot, $favorite) {
            $home = $this->open($r, $slug, $slot, true, true);
            abort_unless($home['actor'], 403, '加入小镇后就能收藏宅地');
            $pair = ['resident_id' => $home['resident'], 'actor_id' => $home['actor']];
            if ($favorite) {
                DB::table('village_favorites')->insertOrIgnore($pair + ['created_at' => now()->utc()]);
            } else {
                DB::table('village_favorites')->where($pair)->delete();
            }

            return ['favorite' => $favorite];
        }, 3);
    }

    public function visit(Request $r, string $slug, int $slot): array
    {
        // Do not store IP addresses, visitor identifiers, or a full browsing history.
        return DB::transaction(function () use ($r, $slug, $slot) {
            $home = $this->open($r, $slug, $slot, true);
            if ($home['actor'] && ! $home['mine']) {
                DB::table('village_visits')->updateOrInsert([
                    'resident_id' => $home['resident'], 'actor_id' => $home['actor'],
                ], ['created_at' => now()->utc()]);
                $this->prune('visits', $home['resident'], 30, 'actor_id');
            }

            return $this->view($home);
        }, 3);
    }

    private function prune(string $kind, string $resident, int $limit, string $key): void
    {
        $query = DB::table('village_'.$kind)->where('resident_id', $resident);
        $old = (clone $query)->orderByDesc('created_at')->orderByDesc($key)
            ->offset($limit)->limit(50)->pluck($key);
        if ($old->isNotEmpty()) {
            $query->whereIn($key, $old)->delete();
        }
    }

    public function note(Request $r, string $slug, int $slot): array
    {
        $text = trim($r->validate(['text' => 'required|string|max:180'])['text']);
        abort_unless($text !== '' && ! preg_match('/[\x00-\x08\x0B\x0C\x0E-\x1F<>]/u', $text)
            && $this->filter->check($text)['ok'], 422, '请用纯文字留言，去掉链接和受限内容');

        return DB::transaction(function () use ($r, $slug, $slot, $text) {
            $home = $this->open($r, $slug, $slot, true);
            abort_unless($home['actor'], 403, '加入小镇后就能留言');
            DB::table('village_notes')->insert([
                'id' => (string) Str::uuid7(), 'resident_id' => $home['resident'],
                'actor_id' => $home['actor'], 'created_at' => now()->utc(), 'text' => $text,
            ]);
            $this->prune('notes', $home['resident'], 50, 'id');

            return $this->view($home);
        }, 3);
    }

    public function removeNote(Request $r, string $slug, int $slot, string $id): array
    {
        return DB::transaction(function () use ($r, $slug, $slot, $id) {
            $home = $this->open($r, $slug, $slot, true);
            abort_unless($home['actor'], 403);
            $query = DB::table('village_notes')->where('resident_id', $home['resident'])->where('id', $id);
            $author = $query->lockForUpdate()->value('actor_id');
            abort_unless($author, 404, '这条留言已移除');
            abort_unless($home['mine'] || $author === $home['actor'], 403, '只有房主和留言人可以移除留言');
            $query->delete();

            return $this->view($home);
        }, 3);
    }
}
