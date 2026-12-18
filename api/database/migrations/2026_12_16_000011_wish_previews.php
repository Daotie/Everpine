<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('wishes', function (Blueprint $table) {
            // Null for old letters: never derive metadata from historical ciphertext.
            $table->unsignedInteger('visible_chars')->nullable();
            $table->unsignedInteger('char_band')->nullable();
            $table->unsignedTinyInteger('author_face')->nullable();
            $table->timestamp('opened_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('wishes', function (Blueprint $table) {
            $table->dropColumn(['visible_chars', 'char_band', 'author_face', 'opened_at']);
        });
    }
};
