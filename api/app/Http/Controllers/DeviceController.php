<?php

namespace App\Http\Controllers;

use App\Services\AlertEngine;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

final class DeviceController extends Controller
{
    private function primary(Request $r, string $tree, bool $lock=false): object
    {
        $q=DB::table('trees')->where('id',$tree);
        $row=($lock?$q->lockForUpdate():$q)->first(['id','owner_hash']);
        abort_unless($row && $r->bearerToken() && hash_equals($row->owner_hash,hash('sha256',$r->bearerToken())),403,'请在持有原始恢复卡的设备上管理授权。');
        return $row;
    }

    public function index(Request $r, string $tree): array
    {
        $this->primary($r,$tree);
        return ['devices'=>DB::table('tree_devices')->where('tree_id',$tree)->where('expires','>',time())
            ->orderByDesc('added')->get(['id','label','added','last_seen','expires'])];
    }

    public function store(Request $r, string $tree): array
    {
        $v=$r->validate(['hash'=>['required','string','regex:/\A[a-f0-9]{64}\z/'],
            'name'=>['required','string','max:40','not_regex:/[\p{C}]/u']]);
        $id=(string)Str::uuid();
        $now=time();
        $expires=$now+90*86400;
        DB::transaction(function () use ($r,$tree,$v,$id,$now,$expires) {
            $owner=$this->primary($r,$tree,true);
            abort_if(hash_equals($owner->owner_hash,$v['hash']),422);
            abort_if(DB::table('tree_devices')->where('tree_id',$tree)->where('expires','>',$now)->count()>=8,409,'最多同时授权 8 台设备，请先移除不常用的设备。');
            $ok=DB::table('tree_devices')->insertOrIgnore(['tree_id'=>$tree,'id'=>$id,'label'=>trim($v['name']),
                'token_hash'=>$v['hash'],'added'=>$now,'expires'=>$expires]);
            abort_unless($ok,409,'请重新发起配对。');
        },3);
        AlertEngine::emit($tree,'device_added',$id);
        return ['id'=>$id,'expires'=>$expires];
    }

    public function revoke(Request $r, string $tree, string $device): array
    {
        DB::transaction(function () use ($r,$tree,$device) {
            $this->primary($r,$tree,true);
            $removed=DB::table('tree_devices')->where('tree_id',$tree)->where('id',$device)->delete();
            abort_unless($removed===1,404);
        },3);
        AlertEngine::emit($tree,'device_removed',$device);
        return ['revoked'=>true];
    }
    public function transfer(Request $r, string $tree): array
    {
        $this->primary($r,$tree);
        // No pairing identifier, key material or device fingerprint is needed for this alert.
        AlertEngine::emit($tree,'owner_transfer',(string)Str::uuid());
        return ['ok'=>true];
    }
}

