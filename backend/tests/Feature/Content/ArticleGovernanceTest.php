<?php

namespace Tests\Feature\Content;

use App\Models\Article;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

// The governance document 2.0 (2026-12-10): "revision required" apart from a final rejection, the writer's AI
// disclosure and the nature of the text, the last update and its corrections, and the "Editorially reviewed"
// badge readers see.
class ArticleGovernanceTest extends TestCase
{
    use RefreshDatabase;

    private function payload(array $override = []): array
    {
        return $override + [
            'title' => 'التعلم بالمشاريع', 'body' => 'نص المقال', 'classification' => 'public', 'authorName' => 'سارة',
        ];
    }

    public function test_only_editors_ask_for_a_revision_and_it_needs_a_reason(): void
    {
        $article = Article::factory()->status('in_review')->compliant()->create();
        $url = "/api/admin/content/articles/{$article->cuid}/revise";

        $this->postJson($url, ['reason' => 'x'])->assertStatus(401);
        $this->signIn('support');
        $this->postJson($url, ['reason' => 'x'])->assertStatus(403);

        $this->signIn('platform_editor');
        $this->postJson($url, [])->assertStatus(422)->assertJsonPath('error.code', 'reason_required');
        $this->postJson($url, ['reason' => 'أضف مصدراً للأرقام'])->assertOk()
            ->assertJsonPath('data.status', 'revision_required')->assertJsonPath('data.reviewNote', 'أضف مصدراً للأرقام');
        $this->postJson($url, ['reason' => 'مرة أخرى'])->assertStatus(409)->assertJsonPath('error.code', 'invalid_article_transition');

        $this->assertDatabaseHas('audit_logs', ['action' => 'article.revision_requested', 'entity_id' => $article->cuid]);
    }

    public function test_an_article_sent_back_is_edited_and_sent_again(): void
    {
        $this->signIn('platform_editor');
        $article = Article::factory()->status('revision_required')->create();
        $base = "/api/admin/content/articles/{$article->cuid}";

        $this->putJson($base, $this->payload(['body' => 'نص بعد التعديل']))->assertOk();
        $this->postJson("$base/submit")->assertOk()->assertJsonPath('data.status', 'in_review');
    }

    public function test_a_rejection_is_final(): void
    {
        $this->signIn('platform_editor');
        $article = Article::factory()->status('in_review')->compliant()->create();
        $base = "/api/admin/content/articles/{$article->cuid}";

        $this->postJson("$base/reject", ['reason' => 'خارج نطاق المجلة'])->assertOk()->assertJsonPath('data.status', 'rejected');
        $this->putJson($base, $this->payload())->assertStatus(409)->assertJsonPath('error.code', 'article_locked');
        $this->postJson("$base/submit")->assertStatus(409)->assertJsonPath('error.code', 'invalid_article_transition');
        $this->postJson("$base/compliance", ['checks' => array_fill_keys(Article::COMPLIANCE_ITEMS, 'pass')])
            ->assertStatus(409)->assertJsonPath('error.code', 'article_locked');

        // It can still be deleted, like a draft.
        $this->delete($base, [], ['Origin' => config('app.frontend_url')])->assertOk();
        $this->assertDatabaseHas('audit_logs', ['action' => 'article.deleted', 'entity_id' => $article->cuid]);
    }

    public function test_the_nature_and_the_ai_disclosure_are_saved_and_checked(): void
    {
        $this->signIn('platform_editor');
        $url = '/api/admin/content/articles';

        $id = $this->postJson($url, $this->payload(['nature' => 'opinion', 'aiUse' => ['translation', 'writing', 'writing']]))
            ->assertCreated()
            ->assertJsonPath('data.nature', 'opinion')
            ->assertJsonPath('data.aiUse', ['writing', 'translation'])
            ->json('data.id');

        // Left out, both stay; an empty list clears the disclosure.
        $this->putJson("$url/$id", $this->payload())->assertOk()->assertJsonPath('data.nature', 'opinion')->assertJsonCount(2, 'data.aiUse');
        $this->putJson("$url/$id", $this->payload(['nature' => null, 'aiUse' => []]))->assertOk()
            ->assertJsonPath('data.nature', null)->assertJsonPath('data.aiUse', []);

        $this->postJson($url, $this->payload(['nature' => 'rumour']))->assertStatus(422)->assertJsonPath('error.code', 'invalid_article_nature');
        $this->postJson($url, $this->payload(['aiUse' => ['ghostwriting']]))->assertStatus(422)->assertJsonPath('error.code', 'invalid_ai_use');
        $this->postJson($url, $this->payload(['aiUse' => 'writing']))->assertStatus(422)->assertJsonPath('error.code', 'invalid_ai_use');
    }

    public function test_a_member_declares_the_nature_and_ai_use_of_a_story(): void
    {
        $this->signIn('member');
        $payload = ['title' => 'قصتي', 'body' => 'فقرة', 'nature' => 'information', 'aiUse' => ['editing']];

        $id = $this->postJson('/api/me/stories', $payload)->assertCreated()
            ->assertJsonPath('data.nature', 'information')->assertJsonPath('data.aiUse', ['editing'])->json('data.id');

        $this->putJson("/api/me/stories/$id", ['aiUse' => ['robots']] + $payload)
            ->assertStatus(422)->assertJsonPath('error.code', 'invalid_ai_use');
    }

    public function test_a_member_edits_a_story_sent_back_but_not_a_rejected_one(): void
    {
        $member = $this->signIn('member');
        $sentBack = Article::factory()->status('revision_required')->create(['author_id' => $member->id]);
        $rejected = Article::factory()->status('rejected')->create(['author_id' => $member->id]);
        $payload = ['title' => 'قصتي', 'body' => 'فقرة معدلة'];

        $this->putJson("/api/me/stories/{$sentBack->cuid}", $payload)->assertOk();
        $this->postJson("/api/me/stories/{$sentBack->cuid}/submit")->assertOk()->assertJsonPath('data.status', 'in_review');

        $this->putJson("/api/me/stories/{$rejected->cuid}", $payload)->assertStatus(409)->assertJsonPath('error.code', 'article_locked');
        $this->postJson("/api/me/stories/{$rejected->cuid}/submit")->assertStatus(409)->assertJsonPath('error.code', 'invalid_article_transition');
        $this->delete("/api/me/stories/{$rejected->cuid}", [], ['Origin' => config('app.frontend_url')])->assertOk();
    }

    public function test_publishing_again_keeps_the_first_date_and_adds_the_update_note(): void
    {
        $editor = $this->signIn('platform_editor');
        $first = now()->subMonth()->startOfSecond();
        $article = Article::factory()->status('approved')->compliant()->create(['published_at' => $first]);
        $url = "/api/admin/content/articles/{$article->cuid}/publish";

        $this->postJson($url, ['note' => str_repeat('x', 1001)])->assertStatus(422)->assertJsonPath('error.code', 'invalid_update_note');
        $this->postJson($url, ['note' => ' صُحّحت نسبة المعلمين. '])->assertOk()
            ->assertJsonPath('data.status', 'published')
            ->assertJsonPath('data.corrections.0.note', 'صُحّحت نسبة المعلمين.');

        $article->refresh();
        $this->assertTrue($article->published_at->equalTo($first));
        $this->assertNotNull($article->revised_at);
        $this->assertSame($editor->id, $article->reviewed_by);
        $this->assertDatabaseHas('audit_logs', ['action' => 'article.published', 'entity_id' => $article->cuid]);

        // Readers see the badge, the first date, the last update and the note.
        $this->getJson("/api/public/articles/{$article->cuid}")->assertOk()
            ->assertJsonPath('data.editoriallyReviewed', true)
            ->assertJsonPath('data.publishedAt', $first->toIso8601String())
            ->assertJsonPath('data.corrections.0.note', 'صُحّحت نسبة المعلمين.')
            ->assertJsonPath('data.revisedAt', $article->revised_at->toIso8601String());
    }

    public function test_a_first_publication_sets_the_date_and_no_update(): void
    {
        $this->signIn('platform_editor');
        $article = Article::factory()->status('approved')->compliant()->create(['published_at' => null]);

        $this->postJson("/api/admin/content/articles/{$article->cuid}/publish", ['note' => 'تجاهل'])->assertOk()
            ->assertJsonPath('data.revisedAt', null)->assertJsonPath('data.corrections', []);
        $this->assertNotNull($article->fresh()->published_at);
    }

    public function test_readers_see_the_disclosure_and_no_badge_without_an_editors_review(): void
    {
        $article = Article::factory()->status('published')->create([
            'published_at' => now(), 'reviewed_by' => null, 'nature' => 'opinion', 'ai_use' => ['media'],
        ]);

        $this->getJson("/api/public/articles/{$article->cuid}")->assertOk()
            ->assertJsonPath('data.editoriallyReviewed', false)
            ->assertJsonPath('data.nature', 'opinion')
            ->assertJsonPath('data.aiUse', ['media']);

        $article->update(['reviewed_by' => User::factory()->role('platform_editor')->create()->id]);
        $this->getJson("/api/public/articles/{$article->cuid}")->assertJsonPath('data.editoriallyReviewed', true);
    }

    public function test_reports_take_the_error_and_plagiarism_reasons(): void
    {
        $this->signIn('platform_editor');
        $article = Article::factory()->status('published')->create(['published_at' => now()]);

        foreach (['error', 'plagiarism'] as $reason) {
            $this->postJson('/api/admin/content/reports', [
                'articleId' => $article->cuid, 'reporterName' => 'قارئ', 'reason' => $reason, 'details' => 'تفاصيل',
            ])->assertCreated()->assertJsonPath('data.reason', $reason);
        }
    }
}
