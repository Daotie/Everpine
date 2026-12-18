<?php
// Self-contained local sightseeing fixture. Never usable against a deployed database.
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
if (PHP_SAPI !== 'cli' || getenv('DB_HOST') !== '127.0.0.1' ||
    !preg_match('/^everpine_(v3_[a-f0-9]{8}|test[a-z0-9_]*)$/D',(string)getenv('DB_DATABASE'))) exit(1);
require __DIR__.'/../../api/vendor/autoload.php';
$app = require __DIR__.'/../../api/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
if (DB::connection()->getDatabaseName() !== getenv('DB_DATABASE') ||
    DB::connection()->getConfig('host') !== '127.0.0.1') exit(1);

DB::transaction(function () {
    $slug = 'v-snowvalley';
    if (DB::table('villages')->where('slug',$slug)->exists()) return;
    $now = now()->utc();
    $village = (string) Str::uuid();
    $hash = hash('sha256',random_bytes(48));
    DB::table('villages')->insert([
        'id'=>$village, 'slug'=>$slug, 'name'=>'松雪谷', 'description'=>'本地体验小镇 · 沿着钟楼前的石板路，去三十座小屋走走。',
        'owner_hash'=>$hash, 'invite_code'=>bin2hex(random_bytes(16)), 'year'=>(int)$now->year,
        'theme'=>'alpine','visibility'=>'public','backdrop'=>0,'next_plot'=>30,'created_at'=>$now,'updated_at'=>$now
    ]);
    $names = ['松枝','白桦','雪鸮','北辰','榛子','冬青','小满','霜月','铃兰','枫糖'];
    for ($i=0; $i<30; ++$i) {
        $id=(string)Str::uuid();
        DB::table('trees')->insert([
            'id'=>$id,'owner_hash'=>$i ? hash('sha256',random_bytes(48)) : $hash,
            'share'=>Str::random(32),'public_key'=>Str::random(64),'style'=>$i%8,'scene'=>1,'lights'=>0,
            'created_at'=>$now,'nickname'=>$names[$i%10].['','溪','湾'][intdiv($i,10)],'visibility'=>'private'
        ]);
        DB::table('village_members')->insert([
            'id'=>(string)Str::uuid(),'village_id'=>$village,'tree_id'=>$id,'slot'=>$i,'status'=>'approved',
            'role'=>$i ? 'member' : 'creator','joined_at'=>$now
        ]);
    }
});
echo "local town ready\n";
