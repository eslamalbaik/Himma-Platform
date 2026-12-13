<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// The editorial and media policy (owner's request, 2026-12-13): who made the text and its pictures (credits), the
// filming and publishing consent of the people shown, children in the content and their guardian's consent, the
// rights to what is copied, the sponsor of paid content, and the editor's publishing checklist (who confirmed it
// and when).
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('articles', function (Blueprint $table) {
            $table->json('credits')->nullable()->after('sources');
            $table->string('media_consent', 20)->nullable()->after('credits');
            $table->boolean('involves_minors')->default(false)->after('media_consent');
            $table->boolean('guardian_consent')->default(false)->after('involves_minors');
            $table->string('rights_status', 20)->nullable()->after('guardian_consent');
            $table->string('sponsor_name')->nullable()->after('is_sponsored');
            $table->json('policy_checks')->nullable()->after('compliance_checked_at');
            $table->foreignId('policy_checked_by')->nullable()->after('policy_checks')->constrained('users')->nullOnDelete();
            $table->timestamp('policy_checked_at')->nullable()->after('policy_checked_by');
        });
    }

    public function down(): void
    {
        Schema::table('articles', function (Blueprint $table) {
            $table->dropConstrainedForeignId('policy_checked_by');
            $table->dropColumn([
                'credits', 'media_consent', 'involves_minors', 'guardian_consent', 'rights_status', 'sponsor_name',
                'policy_checks', 'policy_checked_at',
            ]);
        });
    }
};
