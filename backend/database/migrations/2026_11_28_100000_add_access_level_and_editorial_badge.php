<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// The article's publication data as the owner set it (2026-11-26): the content type (`kind`, now also research,
// report, study, analysis), the editorial badge, the institutional classification, the linked organization and
// the access level. Until now `classification` mixed two things, the kind of organization and who may read; the
// second one moves to its own column, `access_level`, and `classification` keeps the organization's kind.
return new class extends Migration
{
    // old classification => [new classification, access level], keeping exactly who could read each article.
    private const MAP = [
        'public' => ['public', 'open'],
        'followers' => ['public', 'followers'],
        'members' => ['public', 'registered'],
        'institutional' => ['institutional', 'organization'],
        'government' => ['government', 'restricted'],
        'academic' => ['academic', 'restricted'],
        'confidential' => ['restricted', 'restricted'],
    ];

    public function up(): void
    {
        Schema::table('articles', function (Blueprint $table) {
            $table->string('access_level', 15)->default('open')->after('classification');
            $table->string('editorial_badge', 20)->nullable()->after('access_level');
            $table->index(['language', 'access_level', 'status']);
        });

        foreach (self::MAP as $old => [$classification, $access]) {
            DB::table('articles')->where('classification', $old)->update(['classification' => $classification, 'access_level' => $access]);
        }
    }

    public function down(): void
    {
        // Back to a single column: the access level wins where it narrows who may read.
        DB::table('articles')->where('access_level', 'followers')->update(['classification' => 'followers']);
        DB::table('articles')->where('access_level', 'registered')->update(['classification' => 'members']);
        DB::table('articles')->where('access_level', 'organization')->update(['classification' => 'institutional']);
        DB::table('articles')->where('classification', 'restricted')->update(['classification' => 'confidential']);
        DB::table('articles')->where('classification', 'professional')->update(['classification' => 'academic']);

        Schema::table('articles', function (Blueprint $table) {
            $table->dropIndex(['language', 'access_level', 'status']);
            $table->dropColumn(['access_level', 'editorial_badge']);
        });
    }
};
