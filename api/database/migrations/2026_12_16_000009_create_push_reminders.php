<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('push_reminders', function (Blueprint $table) {
            $table->id();
            $table->char('subscription', 64)->index();
            $table->char('cancel_hash', 64)->unique();
            $table->text('destination');
            $table->unsignedBigInteger('due');
            $table->unsignedBigInteger('attempt_at')->index();
            $table->unsignedTinyInteger('attempts')->default(0);
            $table->unique(['subscription', 'due']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('push_reminders');
    }
};
