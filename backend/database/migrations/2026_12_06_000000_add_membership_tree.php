<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // The membership tree (شجرة العضوية): a card may sit under another card (`parent_id`), at any depth.
        // `root_id` is the primary member's card that heads the main membership (its own id for a primary member),
        // `depth` is 0 for a primary member, 1 for its sub-members and so on, and `relationship` says how a
        // sub-member is related to the card above it.
        Schema::table('membership_cards', function (Blueprint $table) {
            $table->foreignId('parent_id')->nullable()->after('tenant_id')->constrained('membership_cards')->nullOnDelete();
            $table->foreignId('root_id')->nullable()->after('parent_id')->constrained('membership_cards')->nullOnDelete();
            $table->unsignedSmallInteger('depth')->default(0)->after('root_id');
            $table->string('relationship', 20)->nullable()->after('depth');

            $table->index(['root_id', 'depth']);
        });

        DB::table('membership_cards')->whereNull('root_id')->update(['root_id' => DB::raw('id')]);
    }

    public function down(): void
    {
        Schema::table('membership_cards', function (Blueprint $table) {
            $table->dropIndex(['root_id', 'depth']);
            $table->dropConstrainedForeignId('root_id');
            $table->dropConstrainedForeignId('parent_id');
            $table->dropColumn(['depth', 'relationship']);
        });
    }
};
