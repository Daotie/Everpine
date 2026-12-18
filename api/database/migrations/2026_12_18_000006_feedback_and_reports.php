<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasColumn('feedback_reports', 'screenshot')) {
            Schema::table('feedback_reports', fn (Blueprint $t) => $t->mediumText('screenshot')->nullable());
        }
        if (!Schema::hasColumn('wish_reports', 'status')) {
            Schema::table('wish_reports', fn (Blueprint $t) => $t->string('status', 16)->default('open'));
        }
    }

    public function down(): void
    {
        // Fail closed on non-empty additions. Roll back the app first and retain evidence.
        if (\Illuminate\Support\Facades\DB::table('feedback_reports')->whereNotNull('screenshot')->exists()
            || \Illuminate\Support\Facades\DB::table('wish_reports')->where('status', '!=', 'open')->exists()) {
            throw new RuntimeException('已有截图或处理进度，请保留兼容列并回退应用。');
        }
        Schema::table('wish_reports', fn (Blueprint $t) => $t->dropColumn('status'));
        Schema::table('feedback_reports', fn (Blueprint $t) => $t->dropColumn('screenshot'));
    }
};
