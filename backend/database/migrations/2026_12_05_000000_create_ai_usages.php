<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Every use of the AI Center (REQUIREMENTS.md AI-P-02): who used it, for which task and article, and what
        // was generated (`result`). The text sent is never kept, only its length. Append-only, like audit_logs.
        Schema::create('ai_usages', function (Blueprint $table) {
            $table->id();
            $table->string('cuid')->unique();
            $table->string('community', 2)->default('ar');
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('article_id')->nullable()->constrained()->nullOnDelete();
            $table->string('task', 30);
            $table->string('source', 10)->default('admin'); // admin (AI Center) | member (the writer's editor)
            $table->string('model', 60);
            $table->string('status', 10); // ok | failed
            $table->string('error_code', 40)->nullable();
            $table->unsignedInteger('input_chars')->default(0);
            $table->unsignedInteger('prompt_tokens')->default(0);
            $table->unsignedInteger('output_tokens')->default(0);
            $table->unsignedInteger('duration_ms')->default(0);
            $table->json('result')->nullable();
            $table->timestamp('created_at')->useCurrent();

            $table->index(['community', 'created_at']);
            $table->index(['user_id', 'created_at']);
            $table->index('task');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('ai_usages');
    }
};
