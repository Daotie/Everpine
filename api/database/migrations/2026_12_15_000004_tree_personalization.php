<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('trees', function (Blueprint $table) {
            $table->boolean('accepting')->default(true);
            $table->unsignedTinyInteger('topper')->nullable();
            $table->unsignedTinyInteger('foreground')->default(0);
            $table->string('track', 24)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('trees', function (Blueprint $table) {
            $table->dropColumn(['accepting', 'topper', 'foreground', 'track']);
        });
    }
};
