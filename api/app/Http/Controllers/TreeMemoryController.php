<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * One optional encrypted snapshot per tree. Only the original owner may
 * access it. Reader devices have no access even if they can open letters.
 */
final class TreeMemoryController
{
    private const RETENTION = 30 * 86400;
    private const MAX_ENCODED = 2097190; // 12-byte IV + up to 384 padded 4 KiB blocks + 16-byte tag
    private const CONFLICT = '云端资料已更新或过期。请先核对两份资料，再决定如何保存。';

    private function owner(Request $request, string $tree, bool $lock = false): void
    {
        $token = $request->bearerToken();
        $hash = DB::table('trees')->where('id', $tree)
            ->when($lock, fn ($query) => $query->lockForUpdate())->value('owner_hash');
        abort_unless($hash && $token && hash_equals($hash, hash('sha256', $token)), 403, '请先找回树主身份。');
        abort_if($request->query->count(), 422);
    }

    private function snapshot(?object $row = null): JsonResponse
    {
        return response()->json([
            'revision' => $row?->revision,
            'envelope' => $row?->envelope,
            'updated' => $row ? (int) $row->saved_at : null,
        ])->header('Cache-Control', 'private, no-store');
    }

    public function show(Request $request, string $tree): JsonResponse
    {
        $this->owner($request, $tree);
        $row = DB::table('tree_memories')->where('tree_id', $tree)->where('expires', '>', time())
            ->first(['revision', 'envelope', 'saved_at']);
        return $this->snapshot($row);
    }

    private function input(Request $request, bool $remove): array
    {
        abort_unless($request->isJson(), 422);
        $body = $request->getContent();
        abort_if(strlen($body) > ($remove ? 256 : self::MAX_ENCODED + 256), 413);
        // Inspect the exact JSON, without request middleware trimming or converting empty strings to null.
        $data = json_decode($body, true, 4);
        $allowed = $remove ? ['previous'] : ['previous', 'revision', 'envelope'];
        abort_unless(is_array($data) && count($data) === count($allowed) && !array_diff(array_keys($data), $allowed), 422);
        $valid = static fn ($value) => is_string($value) && preg_match('/\A[a-f0-9]{32}\z/', $value);
        abort_unless($valid($data['previous']) || (!$remove && $data['previous'] === null), 422);
        if ($remove) {
            return $data;
        }
        abort_unless($valid($data['revision']) && $data['revision'] !== $data['previous'], 422);
        $encoded = $data['envelope'];
        abort_unless(is_string($encoded) && strlen($encoded) <= self::MAX_ENCODED, 422);
        $bytes = base64_decode(strtr($encoded, '-_', '+/'), true);
        abort_unless($bytes !== false && strlen($bytes) >= 4124 && (strlen($bytes) - 28) % 4096 === 0
            && rtrim(strtr(base64_encode($bytes), '+/', '-_'), '=') === $encoded, 422);
        return $data;
    }

    private function change(Request $request, string $tree, bool $remove): JsonResponse
    {
        $this->owner($request, $tree);
        $data = $this->input($request, $remove);
        return DB::transaction(function () use ($request, $tree, $data, $remove) {
            // Lock the parent so concurrent first saves also compare against one consistent revision.
            $this->owner($request, $tree, true);
            $where = ['tree_id' => $tree];
            $record = DB::table('tree_memories')->where($where)->lockForUpdate()->first(['revision', 'expires']);
            $now = time();
            $current = $record && $record->expires > $now ? $record->revision : null;
            abort_unless($current === $data['previous'], 409, self::CONFLICT);
            if ($remove) {
                DB::table('tree_memories')->where($where)->delete();
                return $this->snapshot();
            }
            DB::table('tree_memories')->updateOrInsert($where, [
                'revision' => $data['revision'],
                'envelope' => $data['envelope'],
                'saved_at' => $now,
                'expires' => $now + self::RETENTION,
            ]);
            return response()->json(['revision' => $data['revision'], 'updated' => $now])
                ->header('Cache-Control', 'private, no-store');
        }, 3);
    }

    public function save(Request $request, string $tree): JsonResponse
    {
        return $this->change($request, $tree, false);
    }

    public function forget(Request $request, string $tree): JsonResponse
    {
        return $this->change($request, $tree, true);
    }
}
