<?php

namespace Tests\Feature\Content;

use App\Models\Article;
use App\Models\ArticleReview;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ArticleReviewTest extends TestCase
{
    use RefreshDatabase;

    private function answers(array $override = []): array
    {
        return $override + [
            'badgeCheck' => 'confirmed',
            'classificationCheck' => 'confirmed',
            'criteria' => array_fill_keys(ArticleReview::CRITERIA, 4),
            'sourceChecks' => array_fill_keys(ArticleReview::SOURCE_ITEMS, 'pass'),
            'notes' => 'مقال جيد.',
            'decision' => 'approve',
        ];
    }

    // An open review of an article in review, assigned to a fresh reviewer; the editor is left signed in.
    private function openReview(string $reviewerRole = 'support'): array
    {
        $reviewer = $this->signIn($reviewerRole);
        $editor = $this->signIn('platform_editor');
        $article = Article::factory()->status('in_review')->create();
        $id = $this->postJson("/api/admin/content/articles/{$article->cuid}/reviews", ['reviewerId' => $reviewer->cuid])
            ->assertCreated()->json('data.id');

        return [$id, $article, $reviewer, $editor];
    }

    public function test_requires_sign_in_and_permission(): void
    {
        $article = Article::factory()->status('in_review')->create();
        $this->getJson('/api/admin/content/reviews')->assertStatus(401);
        $this->postJson("/api/admin/content/articles/{$article->cuid}/reviews", [])->assertStatus(401);

        $this->signIn('finance');
        $this->getJson('/api/admin/content/reviews')->assertStatus(403);

        // Reading content lets a reviewer open their forms, but only an editor sends articles for review.
        $this->signIn('support');
        $this->getJson('/api/admin/content/reviews')->assertOk();
        $this->getJson('/api/admin/content/reviewers')->assertStatus(403);
        $this->postJson("/api/admin/content/articles/{$article->cuid}/reviews", ['reviewerId' => 'x'])->assertStatus(403);
    }

    public function test_the_editor_assigns_a_reviewer_and_the_reviewer_is_alerted(): void
    {
        [$id, $article, $reviewer] = $this->openReview();

        $this->assertDatabaseHas('audit_logs', ['action' => 'article_review.assigned', 'entity_id' => $id]);
        $this->assertSame(1, $reviewer->notifications()->count());
        $this->assertSame('review_assigned', $reviewer->notifications()->first()->data['kind']);

        $this->getJson('/api/admin/content/reviewers')->assertOk()
            ->assertJsonFragment(['id' => $reviewer->cuid]);

        $this->postJson("/api/admin/content/articles/{$article->cuid}/reviews", ['reviewerId' => $reviewer->cuid])
            ->assertStatus(409)->assertJsonPath('error.code', 'review_already_open');
    }

    public function test_assigning_needs_an_article_in_review_and_a_valid_reviewer(): void
    {
        $finance = $this->signIn('finance');
        $this->signIn('platform_editor');
        $draft = Article::factory()->create();
        $inReview = Article::factory()->status('in_review')->create();

        $this->postJson("/api/admin/content/articles/{$draft->cuid}/reviews", ['reviewerId' => $finance->cuid])
            ->assertStatus(409)->assertJsonPath('error.code', 'article_not_in_review');
        $this->postJson("/api/admin/content/articles/{$inReview->cuid}/reviews", [])
            ->assertStatus(422)->assertJsonPath('error.code', 'invalid_reviewer');
        // Finance cannot read content, so it cannot review.
        $this->postJson("/api/admin/content/articles/{$inReview->cuid}/reviews", ['reviewerId' => $finance->cuid])
            ->assertStatus(422)->assertJsonPath('error.code', 'invalid_reviewer');
    }

    // The link of a form opens only for the editor and the reviewer it was assigned to.
    public function test_the_form_is_private_to_the_editor_and_the_assigned_reviewer(): void
    {
        [$id, , $reviewer] = $this->openReview();
        $url = "/api/admin/content/reviews/$id";

        $this->getJson($url)->assertOk()->assertJsonPath('data.canFill', false)->assertJsonPath('data.article.title', fn ($title) => $title !== '');

        $this->signIn('auditor');
        $this->getJson($url)->assertStatus(404);
        $this->getJson('/api/admin/content/reviews')->assertOk()->assertJsonCount(0, 'data');
        $this->putJson($url, $this->answers())->assertStatus(404);

        $this->actingAs($reviewer);
        $this->getJson($url)->assertOk()->assertJsonPath('data.canFill', true);
        $this->getJson('/api/admin/content/reviews')->assertOk()->assertJsonCount(1, 'data');
    }

    public function test_only_the_assigned_reviewer_fills_the_form(): void
    {
        [$id, , $reviewer] = $this->openReview();
        $url = "/api/admin/content/reviews/$id";

        // The editor can read the form, not write it.
        $this->putJson($url, $this->answers())->assertStatus(403);
        $this->postJson("$url/submit", $this->answers())->assertStatus(403);

        $this->actingAs($reviewer);
        $this->putJson($url, ['notes' => 'ملاحظة أولى', 'criteria' => ['depth' => 3]])
            ->assertOk()->assertJsonPath('data.notes', 'ملاحظة أولى')->assertJsonPath('data.criteria.depth', 3)
            ->assertJsonPath('data.status', 'open');
        $this->assertDatabaseHas('audit_logs', ['action' => 'article_review.saved', 'entity_id' => $id]);
    }

    public function test_a_draft_rejects_invalid_values_with_codes(): void
    {
        [$id, , $reviewer] = $this->openReview();
        $this->actingAs($reviewer);
        $url = "/api/admin/content/reviews/$id";

        $this->putJson($url, ['badgeCheck' => 'maybe'])->assertStatus(422)->assertJsonPath('error.code', 'invalid_review_badge');
        $this->putJson($url, ['criteria' => ['depth' => 9]])->assertStatus(422)->assertJsonPath('error.code', 'invalid_review_criteria');
        $this->putJson($url, ['sourceChecks' => ['links_working' => 'x']])->assertStatus(422)->assertJsonPath('error.code', 'invalid_review_sources');
        $this->putJson($url, ['decision' => 'publish'])->assertStatus(422)->assertJsonPath('error.code', 'invalid_review_decision');
        $this->putJson($url, ['suggestedClassification' => 'secret'])->assertStatus(422)->assertJsonPath('error.code', 'invalid_review_classification');
    }

    public function test_submitting_needs_every_part(): void
    {
        [$id, , $reviewer] = $this->openReview();
        $this->actingAs($reviewer);
        $url = "/api/admin/content/reviews/$id/submit";

        $this->postJson($url, [])->assertStatus(422)->assertJsonPath('error.code', 'invalid_review_badge');
        $this->postJson($url, $this->answers(['classificationCheck' => null]))->assertJsonPath('error.code', 'invalid_review_classification');
        $this->postJson($url, $this->answers(['criteria' => ['depth' => 4]]))->assertJsonPath('error.code', 'invalid_review_criteria');
        $this->postJson($url, $this->answers(['sourceChecks' => ['links_working' => 'pass']]))->assertJsonPath('error.code', 'invalid_review_sources');
        $this->postJson($url, $this->answers(['decision' => null]))->assertJsonPath('error.code', 'invalid_review_decision');
        // A classification that does not fit names the one that does; revising or rejecting needs the reasons.
        $this->postJson($url, $this->answers(['classificationCheck' => 'mismatch']))->assertJsonPath('error.code', 'invalid_review_classification');
        $this->postJson($url, $this->answers(['decision' => 'revise', 'notes' => '']))->assertJsonPath('error.code', 'review_notes_required');
        $this->postJson($url, $this->answers(['decision' => 'reject', 'notes' => null]))->assertJsonPath('error.code', 'review_notes_required');
    }

    public function test_submitting_locks_the_form_scores_it_and_alerts_the_editors(): void
    {
        [$id, $article, $reviewer, $editor] = $this->openReview();
        $this->actingAs($reviewer);
        $url = "/api/admin/content/reviews/$id";

        $this->postJson("$url/submit", $this->answers([
            'classificationCheck' => 'mismatch', 'suggestedClassification' => 'academic',
            'criteria' => ['originality' => 5, 'depth' => 4, 'structure' => 4, 'language' => 3, 'relevance' => 4, 'value' => 4],
        ]))->assertOk()
            ->assertJsonPath('data.status', 'submitted')
            ->assertJsonPath('data.decision', 'approve')
            ->assertJsonPath('data.score', 4)
            ->assertJsonPath('data.suggestedClassification', 'academic')
            ->assertJsonPath('data.canFill', false);
        $this->assertNotNull(ArticleReview::where('cuid', $id)->value('submitted_at'));
        $this->assertDatabaseHas('audit_logs', ['action' => 'article_review.submitted', 'entity_id' => $id]);
        // The notes are the reviewer's text: the audit trail never holds them.
        $this->assertDatabaseMissing('audit_logs', ['action' => 'article_review.submitted', 'metadata' => 'مقال جيد']);

        $this->assertSame('review_submitted', $editor->notifications()->first()->data['kind']);
        // The review is a recommendation: the article itself is still the editor's to approve.
        $this->assertSame('in_review', $article->fresh()->status);

        $this->putJson($url, ['notes' => 'تعديل'])->assertStatus(409)->assertJsonPath('error.code', 'review_locked');
        $this->postJson("$url/submit", $this->answers())->assertStatus(409)->assertJsonPath('error.code', 'review_locked');
    }

    public function test_an_open_form_can_be_cancelled_and_a_submitted_one_cannot(): void
    {
        [$id, $article, $reviewer, $editor] = $this->openReview();

        $this->actingAs($reviewer);
        $this->deleteJson("/api/admin/content/reviews/$id")->assertStatus(403);

        $this->actingAs($editor);
        $this->deleteJson("/api/admin/content/reviews/$id")->assertOk();
        $this->assertDatabaseHas('audit_logs', ['action' => 'article_review.cancelled', 'entity_id' => $id]);
        $this->getJson("/api/admin/content/reviews/$id")->assertStatus(404);

        // A new form can be opened once the old one is gone, and a submitted form stays on record.
        $second = $this->postJson("/api/admin/content/articles/{$article->cuid}/reviews", ['reviewerId' => $reviewer->cuid])->assertCreated()->json('data.id');
        $this->actingAs($reviewer);
        $this->postJson("/api/admin/content/reviews/$second/submit", $this->answers())->assertOk();
        $this->actingAs($editor);
        $this->deleteJson("/api/admin/content/reviews/$second")->assertStatus(409)->assertJsonPath('error.code', 'review_locked');
    }

    public function test_the_form_cannot_be_submitted_after_the_article_left_review(): void
    {
        [$id, $article, $reviewer] = $this->openReview();
        $article->update(['status' => 'rejected']);

        $this->actingAs($reviewer);
        $this->postJson("/api/admin/content/reviews/$id/submit", $this->answers())
            ->assertStatus(409)->assertJsonPath('error.code', 'article_not_in_review');
    }

    public function test_staff_limited_to_one_community_cannot_open_the_other_ones_form(): void
    {
        [$id] = $this->openReview();

        $this->signIn('platform_editor', ['community' => 'en']);
        $this->getJson("/api/admin/content/reviews/$id")->assertStatus(404);
    }
}
