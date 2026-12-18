<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('trees', function (Blueprint $table) {
            $table->boolean('collective_opt_in')->default(false)->after('visibility');
            $table->unsignedInteger('collective_slot')->nullable()->unique()->after('collective_opt_in');
            $table->timestamp('collective_joined_at')->nullable()->after('collective_slot');
            $table->timestamp('collective_updated_at', 6)->nullable()->after('collective_joined_at');
            $table->unsignedInteger('wish_quota')->nullable()->after('collective_updated_at');
            $table->index(['visibility', 'collective_opt_in', 'collective_slot'], 'trees_collective_lookup_idx');
        });

        Schema::create('admins', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('username', 64)->unique();
            $table->string('password_hash', 255);
            $table->string('role', 24)->default('admin');
            $table->text('totp_secret')->nullable();
            $table->boolean('totp_enabled')->default(false);
            $table->unsignedSmallInteger('failed_attempts')->default(0);
            $table->timestamp('locked_until')->nullable();
            $table->timestamp('last_login_at')->nullable();
            $table->string('last_login_ip', 64)->nullable();
            $table->boolean('active')->default(true);
            $table->timestamps();
        });

        Schema::create('admin_sessions', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('admin_id')->constrained('admins')->cascadeOnDelete();
            $table->char('token_hash', 64)->unique();
            $table->string('ip', 64)->nullable();
            $table->string('user_agent', 255)->nullable();
            $table->timestamp('last_used_at')->nullable();
            $table->timestamp('expires_at');
            $table->timestamp('revoked_at')->nullable();
            $table->timestamp('created_at')->useCurrent();
            $table->index(['admin_id', 'revoked_at']);
        });

        Schema::create('admin_audit_logs', function (Blueprint $table) {
            $table->bigIncrements('id');
            $table->uuid('admin_id')->nullable()->index();
            $table->string('admin_username', 64)->nullable();
            $table->string('action', 64)->index();
            $table->string('target_type', 32)->nullable();
            $table->string('target_id', 64)->nullable();
            $table->json('meta')->nullable();
            $table->string('ip', 64)->nullable();
            $table->timestamp('created_at')->useCurrent()->index();
        });

        Schema::create('system_metrics', function (Blueprint $table) {
            $table->bigIncrements('id');
            $table->string('granularity', 16)->default('raw')->index();
            $table->decimal('cpu_percent', 5, 2)->nullable();
            $table->decimal('load_1', 6, 2)->nullable();
            $table->unsignedInteger('mem_total_mb')->nullable();
            $table->unsignedInteger('mem_used_mb')->nullable();
            $table->decimal('mem_percent', 5, 2)->nullable();
            $table->decimal('disk_total_gb', 8, 2)->nullable();
            $table->decimal('disk_used_gb', 8, 2)->nullable();
            $table->decimal('disk_percent', 5, 2)->nullable();
            $table->decimal('net_rx_kbps', 10, 2)->nullable();
            $table->decimal('net_tx_kbps', 10, 2)->nullable();
            $table->unsignedInteger('db_connections')->nullable();
            $table->unsignedInteger('http_requests')->default(0);
            $table->unsignedInteger('http_5xx')->default(0);
            $table->decimal('avg_latency_ms', 8, 2)->nullable();
            $table->json('payload')->nullable();
            $table->timestamp('recorded_at')->useCurrent()->index();
        });

        Schema::create('system_alerts', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('rule_key', 48)->index();
            $table->string('severity', 16)->default('warning');
            $table->string('status', 16)->default('active')->index();
            $table->string('title', 160);
            $table->text('detail')->nullable();
            $table->decimal('metric_value', 10, 2)->nullable();
            $table->decimal('threshold', 10, 2)->nullable();
            $table->unsignedSmallInteger('breach_count')->default(1);
            $table->timestamp('triggered_at')->useCurrent();
            $table->timestamp('resolved_at')->nullable();
            $table->timestamp('updated_at')->useCurrent();
        });

        Schema::create('site_settings', function (Blueprint $table) {
            $table->string('key', 64)->primary();
            $table->text('value')->nullable();
            $table->timestamp('updated_at')->useCurrent();
        });

        Schema::create('security_events', function (Blueprint $table) {
            $table->bigIncrements('id');
            $table->string('type', 32)->index();
            $table->string('ip', 64)->nullable();
            $table->string('path', 128)->nullable();
            $table->string('category', 48)->nullable();
            $table->string('detail', 255)->nullable();
            $table->timestamp('created_at')->useCurrent()->index();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('security_events');
        Schema::dropIfExists('site_settings');
        Schema::dropIfExists('system_alerts');
        Schema::dropIfExists('system_metrics');
        Schema::dropIfExists('admin_audit_logs');
        Schema::dropIfExists('admin_sessions');
        Schema::dropIfExists('admins');

        Schema::table('trees', function (Blueprint $table) {
            $table->dropIndex('trees_collective_lookup_idx');
            $table->dropColumn([
                'collective_opt_in',
                'collective_slot',
                'collective_joined_at',
                'collective_updated_at',
                'wish_quota',
            ]);
        });
    }
};
