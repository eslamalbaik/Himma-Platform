<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// The multilingual assistant (owner's request, 2026-12-12): a published article can get one copy in the other
// community, translated by AI and reviewed there like any article. The copy points at the article it came from;
// each article has at most one copy.
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('articles', function (Blueprint $table) {
            $table->foreignId('translation_of_id')->nullable()->unique()->after('language')
                ->constrained('articles')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('articles', function (Blueprint $table) {
            $table->dropConstrainedForeignId('translation_of_id');
        });
    }
};
