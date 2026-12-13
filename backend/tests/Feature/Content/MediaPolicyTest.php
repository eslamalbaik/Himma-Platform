<?php

namespace Tests\Feature\Content;

use App\Models\Article;
use App\Models\ArticleReview;
use App\Models\AuditLog;
use App\Support\Audit;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Tests\TestCase;

// The editorial and media policy (2026-12-13): credits, consent, minors, rights and sponsors declared on an article,
// the editor's publishing checklist before approval, and the editorial log.
class MediaPolicyTest extends TestCase
{
    use RefreshDatabase;

    private function payload(array $override = []): array
    {
        return $override + [
            'title' => 'مدرسة في الصحراء', 'body' => 'نص المقال', 'classification' => 'public', 'authorName' => 'سارة',
        ];
    }

    private function inReview(array $attributes = []): Article
    {
        return Article::factory()->status('in_review')->compliant()->create($attributes);
    }

    public function test_the_article_form_saves_the_declarations_and_checks_them(): void
    {
        $this->signIn('platform_editor');
        $url = '/api/admin/content/articles';

        $this->postJson($url, $this->payload(['isSponsored' => true]))
            ->assertStatus(422)->assertJsonPath('error.code', 'sponsor_name_required');
        $this->postJson($url, $this->payload(['credits' => [['role' => 'chef', 'name' => 'ليلى']]]))
            ->assertStatus(422)->assertJsonPath('error.code', 'invalid_credit_role');
        $this->postJson($url, $this->payload(['credits' => [['role' => 'photographer', 'name' => '']]]))
            ->assertStatus(422)->assertJsonPath('error.code', 'invalid_credit_name');
        $this->postJson($url, $this->payload(['mediaConsent' => 'maybe']))
            ->assertStatus(422)->assertJsonPath('error.code', 'invalid_media_consent');
        $this->postJson($url, $this->payload(['rightsStatus' => 'copied']))
            ->assertStatus(422)->assertJsonPath('error.code', 'invalid_rights_status');

        $this->postJson($url, $this->payload([
            'credits' => [['role' => 'photographer', 'name' => ' ليلى أحمد ']],
            'mediaConsent' => 'obtained',
            'involvesMinors' => true,
            'guardianConsent' => true,
            'rightsStatus' => 'permission',
            'rightsNote' => 'إذن مكتوب من المصورة',
            'isSponsored' => true,
            'sponsorName' => 'هيئة المعرفة',
        ]))->assertCreated()
            ->assertJsonPath('data.credits.0', ['role' => 'photographer', 'name' => 'ليلى أحمد'])
            ->assertJsonPath('data.mediaConsent', 'obtained')
            ->assertJsonPath('data.involvesMinors', true)
            ->assertJsonPath('data.sponsorName', 'هيئة المعرفة')
            ->assertJsonPath('data.requiredPolicyItems', ['sources', 'rights', 'consent', 'minors', 'advertising'])
            ->assertJsonPath('data.policyBlocker', null);
    }

    public function test_declarations_that_forbid_publishing_block_approval(): void
    {
        $this->signIn('platform_editor');
        $all = ['policyChecks' => Article::POLICY_ITEMS];

        foreach ([
            [['media_consent' => 'pending'], 'media_consent_pending'],
            [['involves_minors' => true, 'guardian_consent' => false], 'guardian_consent_missing'],
            [['rights_status' => 'licensed', 'rights_note' => null], 'rights_permission_missing'],
            [['is_sponsored' => true, 'sponsor_name' => null], 'sponsor_name_required'],
        ] as [$attributes, $code]) {
            $article = $this->inReview($attributes);
            $this->postJson("/api/admin/content/articles/{$article->cuid}/approve", $all)
                ->assertStatus(409)->assertJsonPath('error.code', $code);
            $this->assertSame('in_review', $article->fresh()->status);
        }
    }

    public function test_approval_needs_every_checklist_item_that_applies_and_records_who_confirmed(): void
    {
        $editor = $this->signIn('platform_editor');
        $article = $this->inReview([
            'involves_minors' => true, 'guardian_consent' => true, 'ai_use' => ['writing'],
            'is_sponsored' => true, 'sponsor_name' => 'هيئة المعرفة',
        ]);
        $url = "/api/admin/content/articles/{$article->cuid}/approve";

        $this->postJson($url, ['policyChecks' => ['sources', 'rights', 'consent', 'minors', 'advertising']])
            ->assertStatus(422)->assertJsonPath('error.code', 'policy_checklist_incomplete');
        $this->postJson($url, ['policyChecks' => ['nonsense']])
            ->assertStatus(422)->assertJsonPath('error.code', 'invalid_policy_checks');

        $this->postJson($url, ['policyChecks' => Article::POLICY_ITEMS])->assertOk()
            ->assertJsonPath('data.status', 'approved')
            ->assertJsonPath('data.policyChecks', ['sources', 'rights', 'consent', 'minors', 'advertising', 'ai_review']);

        $article->refresh();
        $this->assertSame($editor->id, $article->policy_checked_by);
        $this->assertNotNull($article->policy_checked_at);
        $this->assertTrue($article->aiHumanReviewed());

        $log = AuditLog::where('action', 'article.approved')->where('entity_id', $article->cuid)->firstOrFail();
        $this->assertSame(Article::POLICY_ITEMS, json_decode($log->metadata, true)['policyChecks']);
    }

    public function test_changing_a_declaration_after_approval_sends_the_article_back_to_review(): void
    {
        $this->signIn('platform_editor');
        $article = Article::factory()->status('approved')->compliant()->create(['media_consent' => 'obtained']);

        $this->putJson("/api/admin/content/articles/{$article->cuid}", $this->payload([
            'title' => $article->title, 'body' => $article->body, 'mediaConsent' => 'pending',
        ]))->assertOk()->assertJsonPath('data.status', 'in_review')->assertJsonPath('data.policyChecks', []);

        $log = AuditLog::where('action', 'article.updated')->where('entity_id', $article->cuid)->firstOrFail();
        $this->assertContains('media_consent', json_decode($log->metadata, true)['policyChanged']);
    }

    public function test_an_article_approved_before_the_checklist_is_confirmed_when_published(): void
    {
        $this->signIn('platform_editor');
        $article = Article::factory()->compliant()->create(['status' => 'approved']);
        $url = "/api/admin/content/articles/{$article->cuid}/publish";

        $this->postJson($url)->assertStatus(422)->assertJsonPath('error.code', 'policy_checklist_incomplete');
        $this->postJson($url, ['policyChecks' => ['sources', 'rights', 'consent']])->assertOk()
            ->assertJsonPath('data.status', 'published');
        $this->assertSame(['sources', 'rights', 'consent'], $article->fresh()->policy_checks);
    }

    public function test_readers_see_credits_the_sponsor_and_the_human_review_but_not_the_consent_details(): void
    {
        $article = Article::factory()->status('published')->create([
            'access_level' => 'open',
            'credits' => [['role' => 'photographer', 'name' => 'ليلى']],
            'is_sponsored' => true, 'sponsor_name' => 'هيئة المعرفة',
            'ai_use' => ['editing'], 'policy_checks' => ['sources', 'rights', 'consent', 'advertising', 'ai_review'],
            'media_consent' => 'obtained', 'involves_minors' => true, 'guardian_consent' => true,
        ]);

        $this->getJson("/api/public/articles/{$article->cuid}")->assertOk()
            ->assertJsonPath('data.credits.0.name', 'ليلى')
            ->assertJsonPath('data.isSponsored', true)
            ->assertJsonPath('data.sponsorName', 'هيئة المعرفة')
            ->assertJsonPath('data.aiHumanReviewed', true)
            ->assertJsonMissingPath('data.mediaConsent')
            ->assertJsonMissingPath('data.involvesMinors');
    }

    public function test_a_writer_declares_credits_consent_and_rights_on_their_story(): void
    {
        $this->signIn('member');

        $id = $this->postJson('/api/me/stories', [
            'title' => 'رحلة', 'body' => 'نص', 'credits' => [['role' => 'writer', 'name' => 'منى']],
            'mediaConsent' => 'not_applicable', 'rightsStatus' => 'original',
        ])->assertCreated()
            ->assertJsonPath('data.credits.0.role', 'writer')
            ->assertJsonPath('data.mediaConsent', 'not_applicable')
            ->assertJsonPath('data.rightsStatus', 'original')
            ->json('data.id');

        $this->putJson("/api/me/stories/$id", ['title' => 'رحلة', 'body' => 'نص', 'involvesMinors' => 'yes'])
            ->assertStatus(422)->assertJsonPath('error.code', 'invalid_minors');
    }

    public function test_an_articles_history_lists_its_editorial_rows_only(): void
    {
        $article = $this->inReview();
        $this->getJson("/api/admin/content/articles/{$article->cuid}/history")->assertStatus(401);

        $this->signIn('finance');
        $this->getJson("/api/admin/content/articles/{$article->cuid}/history")->assertStatus(403);

        $editor = $this->signIn('platform_editor');
        $review = ArticleReview::create(['article_id' => $article->id, 'reviewer_id' => $editor->id, 'assigned_by' => $editor->id, 'status' => 'open']);
        $request = Request::create('/');
        Audit::log($request, ['action' => 'article_review.assigned', 'actor' => $editor, 'entity_type' => 'article_review', 'entity_id' => $review->cuid, 'metadata' => ['article' => $article->cuid]]);
        Audit::log($request, ['action' => 'bookmark.saved', 'actor' => $editor, 'entity_type' => 'article', 'entity_id' => $article->cuid]);
        $this->postJson("/api/admin/content/articles/{$article->cuid}/approve", ['policyChecks' => ['sources', 'rights', 'consent']])->assertOk();

        $this->getJson("/api/admin/content/articles/{$article->cuid}/history")->assertOk()
            ->assertJsonPath('meta.total', 2)
            ->assertJsonPath('data.0.action', 'article.approved')
            ->assertJsonPath('data.0.metadata.policyChecks', ['sources', 'rights', 'consent'])
            ->assertJsonPath('data.1.action', 'article_review.assigned')
            ->assertJsonPath('data.1.articleId', $article->cuid);
    }

    public function test_the_editorial_log_shows_its_own_community_only(): void
    {
        $this->signIn('platform_editor');
        $arabic = $this->inReview(['title' => 'مقال عربي']);
        $english = $this->inReview(['language' => 'en', 'title' => 'English piece']);
        $this->postJson("/api/admin/content/articles/{$arabic->cuid}/approve", ['policyChecks' => ['sources', 'rights', 'consent']])->assertOk();
        $this->withHeader('X-Community', 'en')
            ->postJson("/api/admin/content/articles/{$english->cuid}/revise", ['reason' => 'Needs sources'])->assertOk();

        $this->withHeader('X-Community', 'ar')->getJson('/api/admin/content/editorial-log')->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.title', 'مقال عربي')
            ->assertJsonPath('actions', ['article.approved']);

        $this->withHeader('X-Community', 'en')->getJson('/api/admin/content/editorial-log?action=article.revision_requested')->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.metadata.reason', 'Needs sources');

        $this->withHeader('X-Community', 'ar')->getJson('/api/admin/content/editorial-log?search=عربي')->assertOk()
            ->assertJsonPath('meta.total', 1);
    }
}
