<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Owner's request (2026-12-08): each magazine issue counts its views and its visitors, takes comments, and can
// carry a PDF that signed-in readers download. The PDF is on the private disk, served only through the API.
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('issues', function (Blueprint $table) {
            $table->unsignedInteger('views')->default(0)->after('status');
            $table->unsignedInteger('visitors')->default(0)->after('views');
            $table->unsignedInteger('downloads')->default(0)->after('visitors');
            $table->string('pdf_path')->nullable()->after('cover_path');
            $table->string('pdf_name')->nullable()->after('pdf_path');
            $table->unsignedBigInteger('pdf_size')->nullable()->after('pdf_name');
        });

        // One row per visitor and issue: a signed-in user, else a hash of the address and browser (no raw IP kept).
        Schema::create('issue_visits', function (Blueprint $table) {
            $table->id();
            $table->foreignId('issue_id')->constrained('issues')->cascadeOnDelete();
            $table->string('visitor', 64);
            $table->timestamp('created_at')->nullable();
            $table->unique(['issue_id', 'visitor']);
        });

        // A comment is on an article or on a magazine issue; a signed-in member's comment keeps who wrote it.
        Schema::table('comments', function (Blueprint $table) {
            $table->foreignId('article_id')->nullable()->change();
            $table->foreignId('issue_id')->nullable()->after('article_id')->constrained('issues')->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->after('issue_id')->constrained('users')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('comments', function (Blueprint $table) {
            $table->dropConstrainedForeignId('user_id');
            $table->dropConstrainedForeignId('issue_id');
        });
        Schema::dropIfExists('issue_visits');
        Schema::table('issues', function (Blueprint $table) {
            $table->dropColumn(['views', 'visitors', 'downloads', 'pdf_path', 'pdf_name', 'pdf_size']);
        });
    }
};
