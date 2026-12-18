<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        // Keep the mailbox in delivery order even when several wishes arrive in one second.
        Schema::table('wishes', function (Blueprint $table) {
            $table->timestamp('created_at', 6)->nullable()->change();
        });
    }

    public function down(): void
    {
        Schema::table('wishes', function (Blueprint $table) {
            $table->timestamp('created_at')->nullable()->change();
        });
    }
};
