<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('alert_preferences', function (Blueprint $t) {
            $t->foreignUuid('tree_id')->primary()->constrained('trees')->cascadeOnDelete();
            $t->json('options');
        });
        Schema::create('alert_subscriptions', function (Blueprint $t) {
            $t->id();
            $t->foreignUuid('tree_id')->constrained('trees')->cascadeOnDelete();
            $t->string('channel', 12);
            $t->string('status', 16);
            $t->text('destination')->nullable();
            $t->char('fingerprint', 64)->nullable();
            $t->char('challenge',64)->nullable();
            $t->unsignedInteger('expires')->nullable();
            $t->unsignedTinyInteger('checks')->default(0);
            $t->timestamps();
            $t->unique(['tree_id','channel']);
            $t->unique(['channel','fingerprint']);
        });
        Schema::create('alert_events', function (Blueprint $t) {
            $t->id();
            $t->foreignUuid('tree_id')->constrained('trees')->cascadeOnDelete();
            $t->char('dedup',64)->unique();
            $t->string('kind',32);
            $t->unsignedInteger('occurred')->index();
            $t->index(['tree_id','id']);
        });
        Schema::create('alert_jobs', function (Blueprint $t) {
            $t->id();
            $t->foreignId('event_id')->constrained('alert_events')->cascadeOnDelete();
            $t->foreignId('subscription_id')->constrained('alert_subscriptions')->cascadeOnDelete();
            $t->string('channel',12);
            $t->string('status',16)->default('pending');
            $t->unsignedInteger('due');
            $t->unsignedTinyInteger('priority')->default(5);
            $t->unsignedTinyInteger('attempts')->default(0);
            $t->string('error',48)->nullable();
            $t->string('provider_id',190)->nullable()->index();
            $t->text('payload')->nullable();
            $t->timestamps();
            $t->index(['status','due']);
            $t->unique(['event_id','subscription_id']);
        });
        Schema::create('alert_limits', function (Blueprint $t) {
            $t->string('channel',12)->primary();
            $t->boolean('paused')->default(false);
            $t->unsignedInteger('daily');
            $t->unsignedInteger('minute');
            $t->unsignedInteger('day_key')->default(0);
            $t->unsignedInteger('min_key')->default(0);
            $t->unsignedInteger('day_used')->default(0);
            $t->unsignedInteger('min_used')->default(0);
            $t->unsignedInteger('unit_cost')->default(0);
            $t->unsignedInteger('budget')->default(0);
            $t->unsignedInteger('spent')->default(0);
        });
        foreach (['mail'=>[100,5],'push'=>[5000,100],'wechat'=>[200,5]] as $ch=>[$day,$minute]) {
            \Illuminate\Support\Facades\DB::table('alert_limits')->insert([
                'channel'=>$ch,'daily'=>config("alerts.$ch.daily",$day),'minute'=>config("alerts.$ch.minute",$minute),
            ]);
        }
        Schema::create('alert_links', function (Blueprint $t) {
            $t->id();
            $t->foreignUuid('tree_id')->constrained('trees')->cascadeOnDelete();
            $t->foreignUuid('wish_id')->nullable()->unique()->constrained('wishes')->cascadeOnDelete();
            $t->foreignUuid('capsule_id')->nullable()->unique()->constrained('capsules')->cascadeOnDelete();
        });
        Schema::table('trees',fn (Blueprint $t) => $t->index('opens_at','trees_opening_alerts'));
        Schema::table('capsules',fn (Blueprint $t) => $t->index('opens_at','capsules_opening_alerts'));
    }

    public function down(): void
    {
        Schema::table('trees',fn (Blueprint $t) => $t->dropIndex('trees_opening_alerts'));
        Schema::table('capsules',fn (Blueprint $t) => $t->dropIndex('capsules_opening_alerts'));
        foreach (['alert_links','alert_jobs','alert_events','alert_limits','alert_subscriptions','alert_preferences'] as $name) {
            Schema::dropIfExists($name);
        }
    }
};
