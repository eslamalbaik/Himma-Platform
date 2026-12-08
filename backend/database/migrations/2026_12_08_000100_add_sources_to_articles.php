<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// The sources and quotations an article was written from, shown under it (owner's request, 2026-12-08).
// A list of {kind, title, author, url, quote}; see Article::SOURCE_KINDS.
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('articles', function (Blueprint $table) {
            $table->json('sources')->nullable()->after('rights_note');
        });
    }

    public function down(): void
    {
        Schema::table('articles', function (Blueprint $table) {
            $table->dropColumn('sources');
        });
    }
};
