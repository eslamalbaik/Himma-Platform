<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// Every person of an organization has its own membership number there (owner's request, 2026-12-08):
// 1, 2, 3 … in the order they joined, never reused inside that organization. People with no organization have none.
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->unsignedInteger('member_number')->nullable()->after('tenant_id');
            $table->unique(['tenant_id', 'member_number']);
        });

        $tenants = DB::table('users')->whereNotNull('tenant_id')->distinct()->pluck('tenant_id');
        foreach ($tenants as $tenantId) {
            $ids = DB::table('users')->where('tenant_id', $tenantId)->orderBy('created_at')->orderBy('id')->pluck('id');
            foreach ($ids as $index => $id) {
                DB::table('users')->where('id', $id)->update(['member_number' => $index + 1]);
            }
        }
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropUnique(['tenant_id', 'member_number']);
            $table->dropColumn('member_number');
        });
    }
};
