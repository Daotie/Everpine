<?php

namespace App\Services;

use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

final class VillageLayout
{
    /** Sizes are [width, depth] on the unrotated floor grid. No client-supplied meshes or URLs. */
    public const SIZES = [
        'fireplace'=>[2,1], 'record'=>[1,1], 'book'=>[1,1], 'photo'=>[2,1], 'mailbox'=>[1,1],
        'sofa'=>[3,1], 'chair'=>[1,1], 'bed'=>[2,3], 'table'=>[2,2], 'lamp'=>[1,1],
        'plant'=>[1,1], 'shelf'=>[2,1], 'tree'=>[2,2], 'gift'=>[1,1], 'desk'=>[2,1],
        'stool'=>[1,1], 'clock'=>[1,1], 'bear'=>[1,1],
        'piano'=>[2,1], 'cocoa'=>[2,1], 'wardrobe'=>[2,1], 'ottoman'=>[1,1],
        'fox'=>[1,1], 'sleigh'=>[2,1], 'lantern'=>[1,1], 'easel'=>[1,1],
        'rug'=>[3,2], 'screen'=>[2,1], 'telescope'=>[1,1], 'bench'=>[2,1],
    ];
    public const OUTSIDE = ['wall','roof','door','garden','light'];
    // House shape is independent of paint. Keep it outside the editable colour array,
    // so old clients cannot accidentally change it on their next save.
    public const STYLES = ['hazel'=>0,'dawn'=>4,'harbor'=>5,'berry'=>6,'mist'=>7];

    public static function settle(string $memberId, ?string $style): void
    {
        // Legacy clients retain the same seeded default as established residents.
        if ($style === null) return;
        $tone = self::STYLES[$style];
        $exterior = array_fill_keys(self::OUTSIDE, $tone) + ['houseType'=>$style];
        $interior = ['paper'=>$tone, 'floor'=>$tone, 'items'=>self::starter($style)];
        DB::table('village_homes')->insert([
            'member_id'=>$memberId, 'version'=>0, 'privacy'=>'members',
            'exterior'=>json_encode($exterior, JSON_THROW_ON_ERROR),
            'interior'=>json_encode($interior, JSON_THROW_ON_ERROR),
            'updated_at'=>now()->utc(),
        ]);
    }

    public static function houseType(?string $stored): ?string
    {
        return $stored ? json_decode($stored, true)['houseType'] ?? null : null;
    }

    public static function outside(string $seed, int $slot, ?string $stored): array
    {
        if ($stored !== null) return Arr::only(json_decode($stored, true), self::OUTSIDE) + ['paper'=>0,'floor'=>0];
        $palette = hash('sha256', "$seed:$slot", true);
        $look = ['paper'=>0,'floor'=>0];
        $count = str_starts_with($seed, 'v2-') ? 8 : 4;
        foreach (self::OUTSIDE as $i=>$key) $look[$key] = ord($palette[$i]) % $count;
        return $look;
    }

    public static function starter(string $style = 'hazel'): array
    {
        $items = [];
        // The hearth, album, guest book and turntable are functional in every home.
        // Each style has a different seating plan. Leave the door area open.
        $suite = match ($style) {
            'dawn' => [
                ['piano',0,0,0], ['stool',1,1,0], ['clock',6,0,0], ['plant',9,0,0],
                ['rug',3,2,0], ['chair',6,3,1], ['sofa',3,4,2], ['lamp',2,4,0],
                ['bed',0,5,1], ['bench',9,3,1], ['cocoa',7,6,0], ['bear',9,6,0],
            ],
            'harbor' => [
                ['shelf',0,0,0], ['telescope',9,1,0], ['lantern',6,0,0], ['plant',9,0,0],
                ['desk',0,2,1], ['stool',1,2,1], ['table',4,2,0], ['sofa',3,2,1],
                ['ottoman',5,4,0], ['bed',8,4,0], ['screen',7,4,1], ['rug',1,5,0],
            ],
            'berry' => [
                ['cocoa',0,0,0], ['clock',6,0,0], ['plant',9,0,0], ['easel',0,2,0],
                ['stool',1,3,0], ['tree',8,3,0], ['gift',7,4,0], ['rug',4,3,0],
                ['sofa',4,5,2], ['chair',3,3,3], ['bed',0,5,1], ['lamp',9,6,0],
            ],
            'mist' => [
                ['wardrobe',0,0,0], ['lantern',6,0,0], ['plant',9,0,0], ['shelf',0,2,1],
                ['tree',1,2,0], ['table',4,2,0], ['bench',4,4,2], ['chair',6,2,1],
                ['bed',8,4,0], ['sleigh',1,6,0], ['fox',3,5,0], ['lamp',7,6,0],
            ],
            default => [
                ['shelf',0,0,0], ['clock',6,0,0], ['plant',9,0,0], ['tree',0,2,0], ['gift',2,3,1],
                ['lamp',9,2,0], ['sofa',3,5,2], ['table',4,2,0], ['chair',6,3,1],
                ['bed',8,4,0], ['bear',7,6,0],
            ],
        };
        foreach ([
            ['record',2,0,0], ['fireplace',4,0,0], ['photo',7,0,0], ['book',7,2,0], ...$suite,
        ] as [$kind,$x,$z,$r]) {
            $items[] = ['id'=>'first-'.$kind] + compact('kind','x','z','r');
        }
        return $items;
    }

    public static function validate(Request $r): array
    {
        abort_if(strlen($r->getContent()) > 32768, 413, '这次保存的内容太多了');
        abort_if(is_array($r->input('items')) && count($r->input('items')) > 96, 422, '小屋最多能放 96 件家具');
        $keys = implode(',', [...self::OUTSIDE,'paper','floor']);
        $data = $r->validate([
            'version'=>'required|integer|between:0,4294967294',
            'privacy'=>'required|in:public,members,private',
            'look'=>"required|array:$keys|required_array_keys:$keys",
            'look.*'=>'required|integer:strict|between:0,7',
            'rooms'=>'sometimes|array:upper,attic,cellar,balcony,yard',
            'rooms.*'=>'array:paper,floor,light|required_array_keys:paper,floor,light',
            'rooms.*.*'=>'required|integer:strict|between:0,7',
            'items'=>'present|array|list|max:96',
            'items.*'=>'array:id,kind,x,z,r,zone,tint,finish,bundle',
            'items.*.zone'=>'sometimes|string|in:ground,upper,attic,cellar,balcony,yard',
            'items.*.tint'=>'sometimes|integer:strict|between:0,7',
            'items.*.finish'=>'sometimes|integer:strict|between:0,3',
            'items.*.bundle'=>'sometimes|string|uuid',
            'items.*.id'=>['required','string','distinct:strict','regex:/\A[a-zA-Z0-9_-]{1,48}\z/'],
            'items.*.kind'=>['required','string',Rule::in(array_keys(self::SIZES))],
            'items.*.x'=>'required|integer:strict|between:0,9',
            'items.*.z'=>'required|integer:strict|between:0,7',
            'items.*.r'=>'required|integer:strict|between:0,3',
        ]);
        $occupied = $bundles = $counts = [];
        foreach ($data['items'] as $item) {
            $zone = $item['zone'] ?? 'ground';
            $counts[$zone] = ($counts[$zone] ?? 0) + 1;
            abort_if($counts[$zone] > 48, 422, '每个空间最多能放 48 件家具');
            if (isset($item['bundle'])) {
                $id = $item['bundle'];
                $bundles[$id] ??= $zone;
                abort_if($bundles[$id] !== $zone, 422, '同一组家具需要放在一起');
            }
            [$w,$d] = self::SIZES[$item['kind']];
            if ($item['r'] % 2) [$d,$w] = [$w,$d];
            $margin = $zone === 'balcony' ? 2 : 0;
            abort_if($item['x'] + $w > 10 || $item['z'] < $margin || $item['z'] + $d > 8 - $margin, 422, '请把家具放在可用范围内');
            for ($x = $item['x']; $x < $item['x'] + $w; $x++) {
                for ($z = $item['z']; $z < $item['z'] + $d; $z++) {
                    abort_if(isset($occupied[$zone][$z][$x]), 422, '家具重叠了，请移到空位');
                    $occupied[$zone][$z][$x] = true;
                }
            }
        }
        return $data;
    }
}
