<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// The Arabic name is now هينه (owner's request, 2026-12-08). The default platform name and the seeded plan and
// landing texts that still say هنّة follow; a name the owner already changed in Settings is left alone.
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('platform_settings', function (Blueprint $table) {
            $table->string('platform_name_ar')->default('هينه')->change();
        });

        DB::table('platform_settings')->where('platform_name_ar', 'هنّة')->update(['platform_name_ar' => 'هينه']);

        foreach (['description_ar', 'features_ar', 'feature_groups'] as $column) {
            DB::table('plans')->update([$column => DB::raw("REPLACE($column, 'هنّة', 'هينه')")]);
        }
        DB::table('settings')->update(['value' => DB::raw("REPLACE(value, 'هنّة', 'هينه')")]);
    }

    public function down(): void
    {
        Schema::table('platform_settings', function (Blueprint $table) {
            $table->string('platform_name_ar')->default('هنّة')->change();
        });
    }
};
