<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('contact_challenges', function (Blueprint $t) {
            $t->char('id', 64)->primary();
            $t->string('purpose', 16);
            $t->char('context', 64)->nullable();
            $t->foreignId('subscription_id')->nullable()->constrained('alert_subscriptions')->cascadeOnDelete();
            $t->foreignId('event_id')->nullable()->unique()->constrained('alert_events')->cascadeOnDelete();
            $t->char('nonce_hash', 64)->nullable()->unique();
            $t->text('candidate')->nullable();
            $t->unsignedInteger('retry_at')->default(0);
            $t->char('digest', 64)->nullable();
            $t->unsignedTinyInteger('checks')->default(0);
            $t->unsignedInteger('expires')->index();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('contact_challenges');
    }
};
