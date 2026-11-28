<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // A membership card: visitor, creator or institution. `code` is the unique digital code printed on the
        // card and in its QR code; the holder is an account (`user_id`), an organization (`tenant_id`, for
        // institution cards) or only a name and an email (a visitor without an account).
        Schema::create('membership_cards', function (Blueprint $table) {
            $table->id();
            $table->string('cuid')->unique();
            $table->string('community', 2)->default('ar');
            $table->string('type', 20); // visitor | creator | institution
            $table->string('code', 20)->unique();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('tenant_id')->nullable()->constrained()->nullOnDelete();
            $table->string('holder_name_ar');
            $table->string('holder_name_en');
            $table->string('holder_email')->nullable();
            $table->string('status', 20)->default('active'); // active | suspended | revoked (expired is computed)
            $table->dateTime('issued_at');
            $table->dateTime('expires_at');
            $table->timestamp('last_renewed_at')->nullable();
            $table->unsignedInteger('renewals_count')->default(0);
            $table->string('suspended_reason', 500)->nullable();
            $table->timestamp('suspended_at')->nullable();
            $table->unsignedInteger('visits_count')->default(0);
            $table->unsignedInteger('interactions_count')->default(0);
            $table->timestamp('last_used_at')->nullable();
            $table->foreignId('issued_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['community', 'type', 'status']);
            $table->index('expires_at');
        });

        // Everything that happened to a card (issued, renewed, suspended, ...) and every use of it
        // (scan, visit, interaction), tied to the event or content it was used for.
        Schema::create('membership_card_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('membership_card_id')->constrained()->cascadeOnDelete();
            $table->string('kind', 20); // issued | renewed | suspended | reactivated | revoked | scan | visit | interaction
            $table->string('target_type', 20)->nullable(); // event | article | library_item
            $table->string('target_cuid', 40)->nullable();
            $table->string('target_title')->nullable();
            $table->foreignId('actor_id')->nullable()->constrained('users')->nullOnDelete();
            $table->json('meta')->nullable();
            $table->timestamp('created_at')->useCurrent();

            $table->index(['membership_card_id', 'created_at']);
            $table->index(['target_type', 'target_cuid']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('membership_card_logs');
        Schema::dropIfExists('membership_cards');
    }
};
