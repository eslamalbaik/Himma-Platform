<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// The platform and governance document 2.0 (2026-12-10): the writer's AI disclosure, the nature of the text
// (opinion, news, information, analysis), the date of the last update and the corrections shown to readers.
// "Revision required" is now its own status: until today `rejected` was the one an author fixed and sent
// again, so those rows become `revision_required` and `rejected` is a final decision.
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('articles', function (Blueprint $table) {
            $table->json('ai_use')->nullable()->after('sources');
            $table->string('nature', 20)->nullable()->after('kind');
            $table->timestamp('revised_at')->nullable()->after('published_at');
            $table->json('corrections')->nullable()->after('revised_at');
        });

        DB::table('articles')->where('status', 'rejected')->update(['status' => 'revision_required']);
    }

    public function down(): void
    {
        DB::table('articles')->where('status', 'revision_required')->update(['status' => 'rejected']);

        Schema::table('articles', function (Blueprint $table) {
            $table->dropColumn(['ai_use', 'nature', 'revised_at', 'corrections']);
        });
    }
};
