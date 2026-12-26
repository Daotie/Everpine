<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('new_year_fireworks', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('tree_id')->constrained('trees')->cascadeOnDelete();
            $table->unsignedSmallInteger('campaign_year')->default(2027)->index();
            $table->json('design');
            $table->string('author', 24)->nullable();
            $table->boolean('private')->default(false);
            $table->string('mode', 16)->default('formal');
            $table->mediumText('content')->nullable();
            $table->mediumText('box')->nullable();
            $table->dateTime('launch_at')->nullable()->index();
            $table->dateTime('message_reveal_at')->nullable();
            $table->timestamp('withdrawn_at')->nullable();
            $table->timestamps();
            $table->index(['tree_id', 'withdrawn_at', 'created_at'], 'new_year_fireworks_feed');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('new_year_fireworks');
    }
};
