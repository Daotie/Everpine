<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('cloud_backups', function (Blueprint $t) {
            $t->foreignUuid('tree_id')->constrained('trees')->cascadeOnDelete();
            $t->string('kind', 12);
            $t->primary(['tree_id', 'kind']);
            $t->char('locator_hash', 64)->unique();
            $t->char('revision', 32);
            $t->string('envelope', 550);
            $t->string('gate', 12)->nullable();
            // Pin this exact opt-in. Losing a subscription must not silently disable the second factor.
            $t->unsignedBigInteger('gate_subscription')->nullable();
            $t->unsignedBigInteger('saved_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('cloud_backups');
    }
};
