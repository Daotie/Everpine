<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Three-minute opaque mailbox. Reader and writer capabilities are independent
 * of the keys used to encrypt and authenticate the payload in the two browsers.
 * A room can be joined, approved, written and consumed once, in that order.
 */
final class DevicePairController
{
    private const HEX = ['required', 'string', 'regex:/\A[a-f0-9]{64}\z/'];
    private const EXPIRED = '配对已结束，请在新设备上重新生成二维码。';
    private const CHANGED = '配对进度已变化，请重新扫码。';

    public function create(Request $r): array
    {
        $p = $r->validate(['room'=>self::HEX, 'readerHash'=>self::HEX]);
        $now = time();
        DB::table('device_pairings')->where('expires','<=',$now)->delete();
        $ok = DB::table('device_pairings')->insertOrIgnore([
            'room'=>$p['room'], 'reader'=>$p['readerHash'], 'expires'=>$now+180,
        ]);
        abort_unless($ok, 409, self::CHANGED);
        return ['seconds'=>180];
    }

    public function join(Request $r): array
    {
        $p = $r->validate(['invite'=>self::HEX, 'writerHash'=>self::HEX,
            'offer'=>['required','string','regex:/\A[A-Za-z0-9_-]{87}\.[a-f0-9]{64}\z/']]);
        return $this->locked(hash('sha256',$p['invite']), function ($row) use ($p) {
            abort_if($row->writer !== null || hash_equals($row->reader,$p['writerHash']), 409, self::CHANGED);
            DB::table('device_pairings')->where('room',$row->room)
                ->update(['writer'=>$p['writerHash'],'offer'=>$p['offer']]);
            return ['seconds'=>max(0,$row->expires-time())];
        });
    }

    public function check(Request $r): array
    {
        return $this->access($r, function ($row, bool $reader) {
            if (!$reader) return ['confirmation'=>$row->confirmation];
            if (!$row->packet) return ['offer'=>$row->offer];
            DB::table('device_pairings')->where('room',$row->room)->delete();
            return ['packet'=>$row->packet];
        });
    }

    public function confirm(Request $r): array
    {
        $p = $r->validate(['confirmation'=>self::HEX]);
        return $this->access($r, function ($row, bool $reader) use ($p) {
            abort_unless($reader && $row->writer && !$row->confirmation, 409, self::CHANGED);
            DB::table('device_pairings')->where('room',$row->room)->update($p);
            return ['ok'=>true];
        });
    }

    public function publish(Request $r): array
    {
        $p = $r->validate(['packet'=>['required','string','regex:/\A[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{360,960}\z/']]);
        return $this->access($r, function ($row, bool $reader) use ($p) {
            abort_unless(!$reader && $row->confirmation && !$row->packet, 409, self::CHANGED);
            DB::table('device_pairings')->where('room',$row->room)->update($p);
            return ['ok'=>true];
        });
    }

    public function cancel(Request $r): array
    {
        return $this->access($r, function ($row) {
            DB::table('device_pairings')->where('room',$row->room)->delete();
            return ['ok'=>true];
        });
    }

    private function access(Request $r, callable $action): array
    {
        $p = $r->validate(['room'=>self::HEX,'proof'=>self::HEX]);
        return $this->locked($p['room'], function ($row) use ($p,$action) {
            $hash = hash('sha256',$p['proof']);
            $reader = hash_equals($row->reader,$hash);
            abort_unless($reader || ($row->writer && hash_equals($row->writer,$hash)), 410, self::EXPIRED);
            return $action($row,$reader);
        });
    }

    private function locked(string $room, callable $action): array
    {
        return DB::transaction(function () use ($room,$action) {
            $row = DB::table('device_pairings')->where('room',$room)->lockForUpdate()->first();
            abort_unless($row && $row->expires > time(), 410, self::EXPIRED);
            return $action($row);
        }, 3);
    }
}
