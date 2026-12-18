<?php
// CLI-only fixture cleanup. Require BOTH an integration-test nickname and matching management token.
if (PHP_SAPI!=='cli') exit(1);
require __DIR__.'/../../api/vendor/autoload.php';
$app = require __DIR__.'/../../api/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
use Illuminate\Support\Facades\DB;
[$id,$token]=json_decode(stream_get_contents(STDIN),true);
$tree=DB::table('trees')->where('id',$id)->where('owner_hash',hash('sha256',$token))->where('nickname','like','EP测试%')->first();
if(!$tree)exit(2);
if(($argv[1]??'')==='check'){
    echo json_encode(DB::table('wishes')->where('tree_id',$id)->where('private',true)->get(['box','content','paper','private']));
    exit;
}
DB::table('trees')->where('id',$tree->id)->delete();
