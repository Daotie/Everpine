<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Query-shape indexes for idle-friendly notification and expiry workers.
 * These indexes preserve every row and feature. They only reduce scanned pages
 * for existing bounded scheduler batches and status checks. Existing unique
 * keys are deliberately reused instead of adding a duplicate subscription
 * index.
 */
return new class extends Migration {
    public function up(): void
    {
        Schema::table('pushplus_bindings', function (Blueprint $table): void {
            // reconcile() and the retry worker both order by retry_at. Put the
            // equality/range driver first so an idle tick can stop at its batch.
            $table->index(['retry_at', 'expires_at'], 'pushplus_binding_worker_lookup');
        });
        Schema::table('contact_challenges', function (Blueprint $table): void {
            $table->index(['purpose', 'retry_at', 'expires'], 'contact_challenge_worker_lookup');
        });
        Schema::table('alert_events', function (Blueprint $table): void {
            $table->index(['tree_id', 'occurred'], 'alert_events_tree_time_lookup');
        });
    }

    public function down(): void
    {
        Schema::table('alert_events', fn (Blueprint $table) => $table->dropIndex('alert_events_tree_time_lookup'));
        Schema::table('contact_challenges', fn (Blueprint $table) => $table->dropIndex('contact_challenge_worker_lookup'));
        Schema::table('pushplus_bindings', fn (Blueprint $table) => $table->dropIndex('pushplus_binding_worker_lookup'));
    }
};
