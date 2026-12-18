<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('trees', function (Blueprint $table) {
            $table->string('visibility', 16)->default('public')->after('accepting');
        });

        Schema::table('wishes', function (Blueprint $table) {
            $table->string('paper', 32)->nullable()->after('ornament');
        });

        Schema::create('wish_reports', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('tree_id')->constrained('trees')->cascadeOnDelete();
            $table->uuid('wish_id')->nullable()->index();
            $table->string('category', 32);
            $table->string('note', 500)->nullable();
            $table->boolean('include_plaintext')->default(false);
            $table->mediumText('reported_content')->nullable();
            $table->timestamp('created_at')->useCurrent();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('wish_reports');

        Schema::table('wishes', function (Blueprint $table) {
            $table->dropColumn('paper');
        });

        Schema::table('trees', function (Blueprint $table) {
            $table->dropColumn('visibility');
        });
    }
};
