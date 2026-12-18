<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('trees', function (Blueprint $table) {
            $table->unsignedSmallInteger('year')->default(2026)->after('visibility')->index();
            $table->uuid('inherited_from')->nullable()->after('year');
            $table->boolean('custom_ornaments_enabled')->default(true)->after('wish_quota');
        });

        Schema::table('wishes', function (Blueprint $table) {
            $table->string('wrap', 32)->nullable()->after('paper');
            $table->json('wrap_custom')->nullable()->after('wrap');
            $table->string('format', 16)->default('plain')->after('wrap_custom');
            $table->string('reveal_mode', 16)->default('immediate')->after('author');
            $table->timestamp('reveal_at')->nullable()->after('reveal_mode');
            $table->string('revealed_author', 24)->nullable()->after('reveal_at');
            $table->char('sender_token_hash', 64)->nullable()->after('revealed_author')->index();
            $table->string('reply_public_key', 100)->nullable()->after('sender_token_hash');
            $table->unsignedSmallInteger('year')->default(2026)->after('private')->index();
        });

        Schema::create('wish_attachments', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('tree_id')->nullable()->constrained('trees')->cascadeOnDelete();
            $table->uuid('wish_id')->nullable()->index();
            $table->uuid('capsule_id')->nullable()->index();
            $table->string('kind', 24); // handwriting | image | audio | custom_ornament
            $table->boolean('encrypted')->default(false);
            $table->string('mime', 64);
            $table->unsignedInteger('size_bytes');
            $table->unsignedSmallInteger('duration_sec')->nullable();
            $table->string('storage_path', 255);
            $table->json('meta')->nullable();
            $table->timestamp('created_at')->useCurrent();
        });

        Schema::create('wish_replies', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('wish_id')->constrained('wishes')->cascadeOnDelete();
            $table->foreignUuid('tree_id')->constrained('trees')->cascadeOnDelete();
            $table->string('paper', 32)->nullable();
            $table->boolean('private')->default(false);
            $table->mediumText('content')->nullable();
            $table->mediumText('box')->nullable();
            $table->json('attachments_meta')->nullable();
            $table->timestamp('created_at')->useCurrent();
        });

        Schema::create('capsules', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->char('share', 32)->unique();
            $table->char('owner_hash', 64);
            $table->string('public_key', 100);
            $table->string('kind', 24)->default('new_year_wish'); // new_year_wish | future_self | future_friend
            $table->unsignedSmallInteger('year')->default(2026)->index();
            $table->string('author', 24)->nullable();
            $table->string('recipient_label', 32)->nullable();
            $table->string('paper', 32)->nullable();
            $table->string('wrap', 32)->nullable();
            $table->json('wrap_custom')->nullable();
            $table->boolean('private')->default(false);
            $table->mediumText('content')->nullable();
            $table->mediumText('box')->nullable();
            $table->dateTime('opens_at');
            $table->string('reminder_note', 120)->nullable();
            $table->timestamp('withdrawn_at')->nullable();
            $table->timestamps();
        });

        Schema::create('villages', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('slug', 32)->unique();
            $table->char('invite_code', 32)->unique();
            $table->char('owner_hash', 64);
            $table->string('name', 48);
            $table->string('description', 200)->nullable();
            $table->string('theme', 24)->default('alpine');
            $table->unsignedTinyInteger('backdrop')->default(0);
            $table->string('visibility', 16)->default('public'); // public | unlisted | approval | private
            $table->dateTime('ceremony_at')->nullable();
            $table->unsignedSmallInteger('year')->default(2026)->index();
            $table->timestamps();
        });

        Schema::create('village_members', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('village_id')->constrained('villages')->cascadeOnDelete();
            $table->foreignUuid('tree_id')->constrained('trees')->cascadeOnDelete();
            $table->string('role', 16)->default('member'); // creator | admin | member
            $table->string('status', 16)->default('approved'); // approved | pending
            $table->unsignedInteger('slot')->nullable();
            $table->timestamp('joined_at')->useCurrent();
            $table->unique(['village_id', 'tree_id']);
        });

        Schema::create('tree_notifications', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('tree_id')->constrained('trees')->cascadeOnDelete();
            $table->string('type', 32); // new_wish | unlocked | reply_received | ceremony | village
            $table->string('title', 120);
            $table->string('summary', 200)->nullable();
            $table->boolean('read')->default(false);
            $table->timestamp('created_at')->useCurrent();
            $table->index(['tree_id', 'read', 'created_at']);
        });

        Schema::create('feedback_reports', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('category', 24); // bug | suggestion | ui | compatibility | security
            $table->string('title', 120);
            $table->text('description');
            $table->string('device_info', 255)->nullable();
            $table->string('contact', 120)->nullable();
            $table->string('status', 16)->default('open');
            $table->timestamp('created_at')->useCurrent();
        });

        Schema::create('ops_incidents', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('severity', 16)->default('info'); // info | degraded | outage | maintenance
            $table->string('status', 16)->default('active'); // active | resolved | scheduled
            $table->string('title', 160);
            $table->text('summary')->nullable();
            $table->timestamp('starts_at')->nullable();
            $table->timestamp('resolved_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('ops_incidents');
        Schema::dropIfExists('feedback_reports');
        Schema::dropIfExists('tree_notifications');
        Schema::dropIfExists('village_members');
        Schema::dropIfExists('villages');
        Schema::dropIfExists('capsules');
        Schema::dropIfExists('wish_replies');
        Schema::dropIfExists('wish_attachments');

        Schema::table('wishes', function (Blueprint $table) {
            $table->dropColumn([
                'wrap', 'wrap_custom', 'format',
                'reveal_mode', 'reveal_at', 'revealed_author',
                'sender_token_hash', 'reply_public_key', 'year',
            ]);
        });

        Schema::table('trees', function (Blueprint $table) {
            $table->dropColumn(['year', 'inherited_from', 'custom_ornaments_enabled']);
        });
    }
};
