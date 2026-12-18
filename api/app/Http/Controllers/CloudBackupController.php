<?php

namespace App\Http\Controllers;

use App\Services\AlertEngine;
use App\Services\RecoveryGate;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Database\UniqueConstraintViolationException;

/**
 * Two independent slots per tree. A verified contact can only add a second
 * check to an existing lookup capability. It never grants access by itself.
 */
final class CloudBackupController
{
    private const SLOT = ['required', 'string', 'in:code,passkey'];
    private const REVISION = ['present', 'nullable', 'string', 'regex:/\A[a-f0-9]{32}\z/'];
    private const PROOF = ['required', 'string', 'regex:/\A[a-f0-9]{64}\z/'];
    private const CONFLICT = '云备份已在其他设备更改，请刷新后再试。';
    private const UNAVAILABLE = '无法使用这份备份。请核对恢复方式，或改用原设备和恢复卡。';

    private function authorizeOwner(Request $r, string $tree, bool $lock = false): void
    {
        $hash = DB::table('trees')->where('id', $tree)->when($lock, fn ($q) => $q->lockForUpdate())->value('owner_hash');
        abort_unless($hash && hash_equals($hash, hash('sha256', (string) $r->bearerToken())), 403, '请使用原树主密钥管理云备份。');
    }

    private function input(Request $r, array $rules): array
    {
        abort_unless($r->isJson() && !$r->query->count() && strlen($r->getContent()) <= 2048, 422);
        abort_if(array_diff(array_keys($r->json()->all()), array_keys($rules)), 422);
        return $r->validate($rules);
    }

    private function gates(string $tree): array
    {
        $available = AlertEngine::availability($tree);
        return DB::table('alert_subscriptions')->where('tree_id', $tree)->where('status', 'active')
            ->whereIn('channel', ['mail', 'wechat'])->pluck('id', 'channel')
            ->filter(fn ($id, $channel) => $available[$channel] ?? false)->all();
    }

    private function snapshot(string $tree): array
    {
        $gates = $this->gates($tree);
        $slots = DB::table('cloud_backups')->where('tree_id', $tree)->orderBy('kind')
            ->get(['kind', 'revision', 'gate', 'gate_subscription', 'saved_at']);
        return ['gates' => array_keys($gates), 'backups' => $slots->map(fn ($b) => [
            'kind' => $b->kind, 'revision' => $b->revision, 'updated' => (int) $b->saved_at,
            'gate' => $b->gate, 'available' => !$b->gate || (int) ($gates[$b->gate] ?? 0) === (int) $b->gate_subscription,
        ])->all()];
    }

    public function index(Request $r, string $tree): array
    {
        $this->authorizeOwner($r, $tree);
        return $this->snapshot($tree);
    }

    public function save(Request $r, string $tree): array
    {
        $this->authorizeOwner($r, $tree);
        $v = $this->input($r, [
            'kind' => self::SLOT, 'previous' => self::REVISION,
            'revision' => ['required', 'string', 'different:previous', 'regex:/\A[a-f0-9]{32}\z/'],
            'locatorHash' => self::PROOF,
            // v1 is exactly 12 bytes of IV + a fixed 384-byte message + a 16-byte tag, base64url.
            'envelope' => ['required', 'string', 'regex:/\A[A-Za-z0-9_-]{549}[AQgw]\z/'],
            'gate' => ['present', 'nullable', 'string', 'in:mail,wechat'],
        ]);
        try {
            DB::transaction(function () use ($r, $tree, $v) {
                $this->authorizeOwner($r, $tree, true);
                $subscription = null;
                if ($v['gate']) {
                    $subscription = DB::table('alert_subscriptions')->where('tree_id', $tree)
                        ->where('channel', $v['gate'])->where('status', 'active')->lockForUpdate()->value('id');
                    abort_unless($subscription && (AlertEngine::availability($tree)[$v['gate']] ?? false),
                        409, '请先在通知偏好中完成该渠道的绑定。');
                }
                $where = ['tree_id' => $tree, 'kind' => $v['kind']];
                $old = DB::table('cloud_backups')->where($where)->lockForUpdate()->first();
                abort_if($old?->revision !== $v['previous'] || $old?->locator_hash === $v['locatorHash'], 409, self::CONFLICT);
                DB::table('cloud_backups')->updateOrInsert($where, [
                    'revision' => $v['revision'], 'locator_hash' => $v['locatorHash'], 'envelope' => $v['envelope'],
                    'gate' => $v['gate'], 'gate_subscription' => $subscription, 'saved_at' => time(),
                ]);
            }, 3);
        } catch (UniqueConstraintViolationException) {
            abort(409, '请重新生成恢复码或新建通行密钥。');
        }
        AlertEngine::emit($tree, 'backup_changed', 'save:'.$v['revision']);
        return $this->snapshot($tree);
    }

    public function forget(Request $r, string $tree): array
    {
        $this->authorizeOwner($r, $tree);
        $v = $this->input($r, ['kind' => self::SLOT, 'revision' => ['required', 'string', 'regex:/\A[a-f0-9]{32}\z/']]);
        DB::transaction(function () use ($tree, $v, $r) {
            $this->authorizeOwner($r, $tree, true);
            $removed = DB::table('cloud_backups')->where('tree_id', $tree)->where($v)->delete();
            abort_unless($removed === 1, 409, self::CONFLICT);
        }, 3);
        AlertEngine::emit($tree, 'backup_changed', 'delete:'.$v['revision']);
        return $this->snapshot($tree);
    }

    public function recover(Request $r): array
    {
        $v = $this->input($r, [
            'kind' => self::SLOT, 'locator' => self::PROOF,
            'challenge' => ['required_with:code', 'string', 'regex:/\A[a-f0-9]{64}\z/'],
            'code' => ['required_with:challenge', 'string', 'regex:/\A[0-9]{6}\z/'],
        ]);
        $lookup = ['kind' => $v['kind'], 'locator_hash' => hash('sha256', $v['locator'])];
        $slot = DB::table('cloud_backups')->where($lookup)->first();
        abort_unless($slot, 404, self::UNAVAILABLE);
        $tree = $slot->tree_id;
        if ($slot->gate) {
            $channel = $slot->gate;
            $sub = (int) $slot->gate_subscription;
            abort_unless($sub && (int) ($this->gates($tree)[$channel] ?? 0) === $sub, 409,
                '原来的验证渠道已暂停或解绑。请使用恢复卡，或在原设备上重新备份。');
            $gate = app(RecoveryGate::class);
            if (!isset($v['challenge'])) {
                $challenge = $gate->begin($tree, $channel, $slot->revision, $sub);
                return ['gate' => $channel, 'challenge' => $challenge];
            }
            // Never roll back failed-attempt counting when rejecting the request.
            $ok = $gate->consume($tree, $channel, $slot->revision, $v['challenge'], $v['code'], $sub);
            abort_unless($ok, 422, '验证码有误或已过期，请核对后重试。');
        } else {
            abort_if(isset($v['challenge']), 409, self::CONFLICT);
        }

        // Recheck the version and the pinned subscription after verification, under locks.
        $result = DB::transaction(function () use ($tree, $slot, $lookup) {
            abort_unless(DB::table('trees')->where('id', $tree)->sharedLock()->first(['id']), 404, self::UNAVAILABLE);
            if ($slot->gate) {
                $sub = DB::table('alert_subscriptions')->where('tree_id', $tree)->where('channel', $slot->gate)
                    ->where('id', $slot->gate_subscription)->where('status', 'active')->sharedLock()->value('id');
                abort_unless($sub, 409, self::UNAVAILABLE);
            }
            $current = DB::table('cloud_backups')->where($lookup)->where('tree_id', $tree)
                ->where('revision', $slot->revision)->sharedLock()->first();
            abort_unless($current && $current->gate === $slot->gate && $current->gate_subscription === $slot->gate_subscription,
                409, self::CONFLICT);
            return ['revision' => $current->revision, 'gate' => $current->gate, 'envelope' => $current->envelope];
        });
        AlertEngine::emit($tree, 'backup_opened', (string) Str::uuid());
        return $result;
    }
}
