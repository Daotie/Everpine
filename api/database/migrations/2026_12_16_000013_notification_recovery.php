<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('alert_events',fn(Blueprint $t)=>$t->unsignedInteger('opening')->nullable());
        Schema::table('alert_jobs',fn(Blueprint $t)=>$t->index(['channel','status','due'],'alert_channel_due'));
        Schema::create('alert_cursors',function(Blueprint $t) {
            $t->string('name',96)->primary();
            $t->unsignedInteger('stamp');
            $t->string('last',36)->default('');
        });
        Schema::create('alert_recovery',function(Blueprint $t) {
            $t->id();
            $t->foreignUuid('tree_id')->nullable()->constrained('trees')->cascadeOnDelete();
            $t->foreignUuid('wish_id')->nullable()->constrained('wishes')->cascadeOnDelete();
            $t->string('kind',32);
            $t->string('source',96);
            $t->unsignedInteger('created');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('alert_recovery');
        Schema::dropIfExists('alert_cursors');
        Schema::table('alert_jobs',fn(Blueprint $t)=>$t->dropIndex('alert_channel_due'));
        Schema::table('alert_events',fn(Blueprint $t)=>$t->dropColumn('opening'));
    }
};
