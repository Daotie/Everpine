<?php

namespace App\Services;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

final class TreeDevice
{
    /** Authentication for explicitly delegated actions only. Never substitutes the root token. */
    public static function allows(Request $r, object $tree): bool
    {
        $raw=(string)$r->bearerToken();
        if ($raw==='') return false;
        $hash=hash('sha256',$raw);
        if (hash_equals($tree->owner_hash,$hash)) return true;
        if (!preg_match('/\A[a-f0-9]{64}\z/',$raw)) return false;
        $now=time();
        $device=DB::table('tree_devices')->where('tree_id',$tree->id)->where('token_hash',$hash)
            ->where('expires','>',$now)->first(['id','last_seen','expires']);
        if (!$device) return false;
        $r->attributes->set('everpine.device',$device);
        // Keep only the most recent use, rounded to the hour. No IP, user agent or device fingerprint.
        $hour=intdiv($now,3600)*3600;
        if (($device->last_seen??0)<$hour) {
            DB::table('tree_devices')->where('id',$device->id)->update(['last_seen'=>$hour]);
        }
        return true;
    }
}
