<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('wishes', function (Blueprint $table) {
            $table->unsignedInteger('slot')->nullable()->change();
        });
    }

    public function down(): void
    {
        if (DB::table('wishes')->where('slot', '>', 20)->exists()) {
            throw new RuntimeException('Multiple wish pages are in use. Refusing to remove them.');
        }
        Schema::table('wishes', function (Blueprint $table) {
            $table->unsignedTinyInteger('slot')->nullable()->change();
        });
    }
};
