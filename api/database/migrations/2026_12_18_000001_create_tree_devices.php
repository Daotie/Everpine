<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('tree_devices', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->foreignUuid('tree_id')->constrained('trees')->cascadeOnDelete();
            $t->char('token_hash', 64)->unique();
            $t->string('label', 40);
            $t->unsignedBigInteger('added');
            $t->unsignedBigInteger('last_seen')->nullable();
            $t->unsignedBigInteger('expires')->index();
            $t->index(['tree_id','expires']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('tree_devices');
    }
};
