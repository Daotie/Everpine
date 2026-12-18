<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('trees', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->char('share', 32)->unique();
            $table->char('owner_hash', 64);
            $table->string('public_key', 100);
            $table->string('nickname', 24)->nullable();
            $table->string('greeting', 72)->nullable();
            $table->unsignedTinyInteger('style');
            $table->unsignedTinyInteger('scene');
            $table->unsignedTinyInteger('lights');
            $table->dateTime('opens_at')->nullable();
            $table->timestamps();
        });
        Schema::create('wishes', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('tree_id')->constrained()->cascadeOnDelete();
            $table->unsignedTinyInteger('slot')->nullable();
            $table->unique(['tree_id', 'slot']);
            $table->unsignedTinyInteger('ornament');
            $table->string('author', 24)->nullable();
            $table->boolean('private');
            $table->mediumText('content')->nullable();
            $table->mediumText('box')->nullable();
            $table->timestamps();
        });
    }
    public function down(): void
    {
        Schema::dropIfExists('wishes');
        Schema::dropIfExists('trees');
    }
};
