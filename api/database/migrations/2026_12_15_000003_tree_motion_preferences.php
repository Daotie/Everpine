<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('trees', function (Blueprint $table) {
            $table->string('growth', 8)->default('off');
            $table->boolean('sway')->default(true);
            $table->boolean('snow')->default(true);
        });
    }

    public function down(): void
    {
        Schema::table('trees', function (Blueprint $table) {
            $table->dropColumn(['growth','sway','snow']);
        });
    }
};
