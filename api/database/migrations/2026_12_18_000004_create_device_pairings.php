<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('device_pairings', function (Blueprint $t) {
            // Neither the tree nor its owner appears in the relay.
            $t->char('room', 64)->primary();
            $t->char('reader', 64);
            $t->char('writer', 64)->nullable();
            $t->string('offer', 160)->nullable();
            $t->char('confirmation', 64)->nullable();
            $t->string('packet', 1024)->nullable();
            $t->unsignedBigInteger('expires')->index();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('device_pairings');
    }
};
