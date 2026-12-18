<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('pushplus_bindings', function (Blueprint $table) {
            $table->foreignUuid('tree_id')->primary()->constrained('trees')->cascadeOnDelete();
            $table->char('nonce_hash', 64)->unique();
            $table->unsignedBigInteger('expires_at')->index();
            $table->text('candidate')->nullable();
            $table->char('code_hash', 64)->nullable();
            $table->unsignedTinyInteger('attempts')->default(0);
            $table->unsignedBigInteger('retry_at')->default(0);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('pushplus_bindings');
    }
};
