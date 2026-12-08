<?php

namespace Tests\Feature\Site;

use App\Models\Article;
use App\Models\Comment;
use App\Models\Issue;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

// The public magazine: published issues and one issue's public articles (the flipbook's data).
class MagazineReadTest extends TestCase
{
    use RefreshDatabase;

    private function issue(int $number, string $status = 'published', array $extra = []): Issue
    {
        return Issue::create($extra + [
            'number' => $number,
            'title_ar' => "العدد $number",
            'title_en' => "Issue $number",
            'status' => $status,
            'published_at' => $status === 'published' ? now() : null,
        ]);
    }

    public function test_the_list_shows_only_published_issues_newest_first_with_their_public_article_count(): void
    {
        $one = $this->issue(1, 'published', ['cover_path' => 'covers/issue-1.jpg']);
        $this->issue(2);
        $this->issue(3, 'draft');
        Article::factory()->status('published')->create(['issue_id' => $one->id, 'classification' => 'public', 'published_at' => now()]);
        Article::factory()->status('published')->create(['issue_id' => $one->id, 'access_level' => 'followers', 'published_at' => now()]);
        Article::factory()->create(['issue_id' => $one->id]);

        $this->getJson('/api/public/issues')->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.number', 2)
            ->assertJsonPath('data.1.number', 1)
            ->assertJsonPath('data.1.articlesCount', 1)
            ->assertJsonPath('data.1.coverUrl', '/storage/covers/issue-1.jpg')
            ->assertJsonMissingPath('data.0.id');
    }

    public function test_an_issue_comes_with_its_public_articles_and_a_plain_text_excerpt(): void
    {
        $issue = $this->issue(4);
        Article::factory()->status('published')->create([
            'issue_id' => $issue->id,
            'classification' => 'public',
            'title' => 'مقال في العدد',
            'cover_path' => 'covers/a.jpg',
            'body' => "فقرة **أولى** مع [رابط](https://example.com).\n\n## عنوان فرعي\n\n> اقتباس\n\nفقرة ثانية.",
            'published_at' => now(),
        ]);
        Article::factory()->status('published')->create(['issue_id' => $issue->id, 'classification' => 'institutional', 'access_level' => 'organization', 'published_at' => now()]);
        Article::factory()->status('draft')->create(['issue_id' => $issue->id]);

        $response = $this->getJson('/api/public/issues/4')->assertOk()
            ->assertJsonPath('data.number', 4)
            ->assertJsonCount(1, 'data.articles')
            ->assertJsonPath('data.articles.0.title', 'مقال في العدد')
            ->assertJsonPath('data.articles.0.coverUrl', '/storage/covers/a.jpg')
            ->assertJsonPath('data.articles.0.issueNumber', 4);

        $excerpt = $response->json('data.articles.0.excerpt');
        $this->assertSame("فقرة أولى مع رابط.\n\nفقرة ثانية.", $excerpt);
    }

    public function test_a_draft_or_unknown_issue_is_not_found(): void
    {
        $this->issue(5, 'draft');

        $this->getJson('/api/public/issues/5')->assertStatus(404)->assertJsonPath('error.code', 'not_found');
        $this->getJson('/api/public/issues/99')->assertStatus(404);
        $this->getJson('/api/public/issues/abc')->assertStatus(404);
    }

    // Each opening is a view; each visitor (an account, else an address and browser) is counted once.
    public function test_opening_an_issue_counts_views_and_visitors(): void
    {
        $issue = $this->issue(7);

        $this->getJson('/api/public/issues/7')->assertOk()->assertJsonPath('data.views', 1)->assertJsonPath('data.visitors', 1);
        $this->getJson('/api/public/issues/7')->assertOk();
        $this->assertSame([2, 1], [$issue->fresh()->views, $issue->fresh()->visitors]);

        $this->signIn('member');
        $this->getJson('/api/public/issues/7')->assertOk()->assertJsonPath('data.views', 3)->assertJsonPath('data.visitors', 2);
        $this->getJson('/api/public/issues')->assertJsonPath('data.0.views', 3);
        $this->getJson('/api/public/issues/99')->assertStatus(404);
    }

    public function test_signed_in_readers_comment_on_an_issue_and_see_approved_comments_only(): void
    {
        $issue = $this->issue(8);
        $this->postJson('/api/public/issues/8/comments', ['body' => 'عدد رائع'])->assertStatus(401);

        $member = $this->signIn('member');
        $this->postJson('/api/public/issues/8/comments', ['body' => ''])->assertStatus(422)->assertJsonPath('error.code', 'invalid_comment');
        $id = $this->postJson('/api/public/issues/8/comments', ['body' => 'عدد رائع'])->assertCreated()
            ->assertJsonPath('data.status', 'pending')->json('data.id');
        $this->assertDatabaseHas('audit_logs', ['action' => 'comment.created', 'actor_id' => $member->id, 'entity_id' => $id]);
        $this->getJson('/api/public/issues/8/comments')->assertOk()->assertJsonPath('meta.total', 0);

        // Moderation is the same queue as for articles.
        $this->signIn('platform_editor');
        $this->getJson('/api/admin/content/comments?on=issues')->assertOk()->assertJsonPath('data.0.issueNumber', 8);
        $this->postJson("/api/admin/content/comments/$id/moderate", ['status' => 'approved'])->assertOk();

        $this->getJson('/api/public/issues/8/comments')->assertOk()->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.authorHandle', $member->handle)->assertJsonMissingPath('data.0.authorEmail');
        $this->getJson('/api/public/issues')->assertJsonPath('data.0.commentsCount', 1);
        $this->assertSame(1, Comment::where('issue_id', $issue->id)->count());
    }

    public function test_staff_upload_an_issue_pdf_that_only_signed_in_readers_download(): void
    {
        Storage::fake('local');
        $issue = $this->issue(9);
        $upload = fn (UploadedFile $file) => $this->call('POST', "/api/admin/magazine/issues/{$issue->cuid}/pdf", [], [], ['file' => $file], [
            'CONTENT_TYPE' => 'multipart/form-data', 'HTTP_ACCEPT' => 'application/json', 'HTTP_ORIGIN' => config('app.frontend_url'),
        ]);

        $this->signIn('finance');
        $upload(UploadedFile::fake()->create('issue.pdf', 100, 'application/pdf'))->assertStatus(403);

        $this->signIn('platform_editor');
        $upload(UploadedFile::fake()->image('cover.png'))->assertStatus(422)->assertJsonPath('error.code', 'invalid_issue_pdf');
        $upload(UploadedFile::fake()->create('issue-9.pdf', 100, 'application/pdf'))->assertOk()->assertJsonPath('data.pdfName', 'issue-9.pdf');
        $path = $issue->fresh()->pdf_path;
        Storage::disk('local')->assertExists($path);
        $this->assertDatabaseHas('audit_logs', ['action' => 'issue.pdf_uploaded', 'entity_id' => $issue->cuid]);

        // Guests see that a PDF exists but cannot download it.
        auth()->guard('web')->logout();
        $this->flushSession();
        $this->getJson('/api/public/issues/9')->assertJsonPath('data.hasPdf', true)->assertJsonPath('data.canDownload', false);
        $this->getJson('/api/public/issues/9/pdf')->assertStatus(401);

        $this->signIn('member');
        $this->getJson('/api/public/issues/9')->assertJsonPath('data.canDownload', true);
        $this->get('/api/public/issues/9/pdf')->assertOk()->assertDownload('issue-9.pdf');
        $this->assertSame(1, $issue->fresh()->downloads);

        $this->signIn('platform_editor');
        $this->deleteJson("/api/admin/magazine/issues/{$issue->cuid}/pdf")->assertOk()->assertJsonPath('data.pdfName', null);
        Storage::disk('local')->assertMissing($path);
    }
}
