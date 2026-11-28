<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// The article review form (نموذج مراجعة المقال الإلكتروني): one form per review round of an article, filled by the
// reviewer the editor chose. Its `cuid` is the private link of the form.
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('article_reviews', function (Blueprint $table) {
            $table->id();
            $table->string('cuid')->unique();
            $table->foreignId('article_id')->constrained()->cascadeOnDelete();
            $table->foreignId('reviewer_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('assigned_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('status', 12)->default('open');
            $table->string('badge_check', 20)->nullable();
            $table->string('classification_check', 20)->nullable();
            $table->string('suggested_classification', 20)->nullable();
            $table->json('criteria')->nullable();
            $table->json('source_checks')->nullable();
            $table->decimal('score', 3, 2)->nullable();
            $table->text('notes')->nullable();
            $table->string('decision', 12)->nullable();
            $table->timestamp('submitted_at')->nullable();
            $table->timestamps();

            $table->index(['article_id', 'status']);
            $table->index(['reviewer_id', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('article_reviews');
    }
};
