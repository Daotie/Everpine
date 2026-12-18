<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('villages', function (Blueprint $t) {
            // The immutable slug and this high-water mark define the procedural settlement.
            $t->unsignedInteger('next_plot')->default(1);
        });
        // Preserve historical positions, including any gaps left by former residents.
        DB::table('villages')->select('id')->chunkById(100, function ($villages) {
            foreach ($villages as $v) {
                $rows = DB::table('village_members')->where('village_id', $v->id);
                $next = max(1, (int) (clone $rows)->max('slot') + 1);
                $seen = [];
                foreach ($rows->orderBy('joined_at')->orderBy('id')->get(['id','slot','status']) as $row) {
                    if ($row->slot === null && $row->status === 'pending') continue;
                    if ($row->slot === null || isset($seen[$row->slot])) {
                        DB::table('village_members')->where('id', $row->id)->update(['slot'=>$next++]);
                    } else {
                        $seen[$row->slot] = true;
                    }
                }
                DB::table('villages')->where('id', $v->id)->update(['next_plot'=>$next]);
            }
        });
        Schema::table('village_members', function (Blueprint $t) {
            $t->unique(['village_id','slot']);
            $t->index(['village_id','status','joined_at']);
        });
        Schema::create('village_homes', function (Blueprint $t) {
            $t->foreignUuid('member_id')->primary()->constrained('village_members')->cascadeOnDelete();
            $t->unsignedInteger('version');
            $t->string('privacy', 10);
            // Public views never select the interior or guestbook.
            $t->json('exterior');
            $t->json('interior');
            $t->timestamp('updated_at');
        });
        foreach (['visits','favorites','notes'] as $kind) {
            Schema::create('village_'.$kind, function (Blueprint $t) use ($kind) {
                $t->foreignUuid('resident_id')->constrained('village_members')->cascadeOnDelete();
                $t->foreignUuid('actor_id')->constrained('village_members')->cascadeOnDelete();
                $t->timestamp('created_at');
                if ($kind === 'notes') {
                    $t->uuid('id')->primary();
                    $t->string('text', 180);
                } else {
                    $t->primary(['resident_id','actor_id']);
                }
                $t->index(['resident_id','created_at']);
                $t->index(['actor_id','created_at']);
            });
        }
    }

    public function down(): void
    {
        foreach (['visits','favorites','notes','homes'] as $kind) {
            Schema::dropIfExists('village_'.$kind);
        }
        Schema::table('village_members', function (Blueprint $t) {
            $t->dropUnique(['village_id','slot']);
            $t->dropIndex(['village_id','status','joined_at']);
        });
        Schema::table('villages', fn (Blueprint $t) => $t->dropColumn('next_plot'));
    }
};
