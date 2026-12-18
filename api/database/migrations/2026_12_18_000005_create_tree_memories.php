<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('tree_memories', function (Blueprint $table) {
            $table->foreignUuid('tree_id')->primary()->constrained('trees')->cascadeOnDelete();
            $table->char('revision', 32);
            $table->mediumText('envelope');
            $table->unsignedBigInteger('saved_at');
            $table->unsignedBigInteger('expires')->index();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('tree_memories');
    }
};
