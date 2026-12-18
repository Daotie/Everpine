<?php

namespace App\Services;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

final class VillageAccess
{
    public function __construct(private readonly SiteSettingsService $settings) {}

    /** Caller identity is only the current, approved tree holder. Invites never grant write access. */
    public function caller(Request $r, object $village): array
    {
        $token = (string) $r->bearerToken();
        $row = $token === '' ? null : DB::table('village_members as m')
            ->join('trees as t', 'm.tree_id', '=', 't.id')
            ->where('m.village_id', $village->id)->where('m.status', 'approved')
            ->where('t.owner_hash', hash('sha256', $token))
            ->orderBy('m.slot')->first(['m.id','m.role','m.tree_id','m.slot']);
        return [
            'role' => $row?->role ?? 'visitor',
            'treeId' => $row?->tree_id,
            'memberId' => $row?->id,
            'slot' => $row ? (int) $row->slot : null,
        ];
    }

    public function resolve(Request $r, string $slug, bool $write = false): array
    {
        abort_unless($this->settings->featureEnabled('villages'), 403, '冬日小镇功能当前已暂停');
        if ($write) abort_if((bool) $this->settings->get('maintenance_mode', false), 503, '站点维护中');
        $village = DB::table('villages')->where('slug', $slug)->first();
        abort_unless($village, 404, '未找到该冬日小镇');
        $caller = $this->caller($r, $village);
        $invite = $r->header('X-Village-Invite', $r->query('invite', ''));
        $validInvite = is_string($invite) && $invite !== '' && hash_equals($village->invite_code, $invite);
        if (!$caller['memberId']) {
            abort_if($village->visibility === 'private', 403, '请先加入这座私密小镇');
            abort_if($village->visibility === 'unlisted' && !$validInvite, 403, '请使用有效的邀请链接进入该小镇');
        }
        return [$village, $caller, $validInvite];
    }

    /** Caller holds the village row lock. Never move a neighbour or reuse a demolished address. */
    public function allocate(object $village): int
    {
        $slot = (int) $village->next_plot;
        DB::table('villages')->where('id', $village->id)->increment('next_plot');
        return $slot;
    }
}
