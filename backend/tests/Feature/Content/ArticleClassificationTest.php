<?php

namespace Tests\Feature\Content;

use App\Models\Article;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

// The publication data of an article as the owner set it (2026-11-26): content type, editorial badge,
// institutional classification, linked organization and access level.
class ArticleClassificationTest extends TestCase
{
    use RefreshDatabase;

    private function payload(array $override = []): array
    {
        return $override + [
            'title' => 'أثر التعلم النشط', 'summary' => 'ملخص', 'body' => 'نص البحث', 'language' => 'ar',
            'classification' => 'academic', 'authorName' => 'د. سارة', 'audiences' => ['researchers'],
        ];
    }

    private function published(array $attributes = []): Article
    {
        return Article::factory()->status('published')->create($attributes + ['published_at' => now()]);
    }

    public function test_saves_the_content_type_badge_classification_and_access_level(): void
    {
        $this->signIn('platform_editor');

        $id = $this->postJson('/api/admin/content/articles', $this->payload([
            'kind' => 'research', 'editorialBadge' => 'educational', 'accessLevel' => 'registered',
        ]))->assertCreated()
            ->assertJsonPath('data.kind', 'research')
            ->assertJsonPath('data.editorialBadge', 'educational')
            ->assertJsonPath('data.classification', 'academic')
            ->assertJsonPath('data.accessLevel', 'registered')
            ->json('data.id');

        $this->assertDatabaseHas('audit_logs', ['action' => 'article.created', 'entity_id' => $id]);

        // Left out, the type and the access level stay as they are; the badge is cleared when sent empty.
        $this->putJson("/api/admin/content/articles/$id", $this->payload(['editorialBadge' => null]))->assertOk()
            ->assertJsonPath('data.kind', 'research')
            ->assertJsonPath('data.accessLevel', 'registered')
            ->assertJsonPath('data.editorialBadge', null);
    }

    public function test_accepts_every_content_type_classification_and_access_level(): void
    {
        $this->signIn('platform_editor');
        $tenant = Tenant::factory()->create();

        foreach (['article', 'story', 'research', 'report', 'study', 'analysis'] as $kind) {
            $this->postJson('/api/admin/content/articles', $this->payload(['kind' => $kind]))->assertCreated()->assertJsonPath('data.kind', $kind);
        }
        foreach (['public', 'institutional', 'government', 'academic', 'professional', 'restricted'] as $classification) {
            $this->postJson('/api/admin/content/articles', $this->payload(['classification' => $classification, 'tenantId' => $tenant->cuid]))
                ->assertCreated()->assertJsonPath('data.classification', $classification);
        }
        foreach (['open', 'registered', 'organization', 'restricted'] as $level) {
            $this->postJson('/api/admin/content/articles', $this->payload(['accessLevel' => $level, 'tenantId' => $tenant->cuid]))
                ->assertCreated()->assertJsonPath('data.accessLevel', $level);
        }
    }

    public function test_invalid_values_return_their_codes(): void
    {
        $this->signIn('platform_editor');
        $url = '/api/admin/content/articles';

        $this->postJson($url, $this->payload(['kind' => 'novel']))->assertStatus(422)->assertJsonPath('error.code', 'invalid_article_kind');
        $this->postJson($url, $this->payload(['accessLevel' => 'secret']))->assertStatus(422)->assertJsonPath('error.code', 'invalid_access_level');
        $this->postJson($url, $this->payload(['editorialBadge' => 'sport']))->assertStatus(422)->assertJsonPath('error.code', 'invalid_editorial_badge');
        // The old classifications that were really access levels are gone.
        $this->postJson($url, $this->payload(['classification' => 'confidential']))->assertStatus(422)->assertJsonPath('error.code', 'invalid_classification');
    }

    public function test_content_for_an_organizations_members_needs_that_organization(): void
    {
        $this->signIn('platform_editor');
        $url = '/api/admin/content/articles';

        $this->postJson($url, $this->payload(['accessLevel' => 'organization']))
            ->assertStatus(422)->assertJsonPath('error.code', 'tenant_required_for_classification');

        $tenant = Tenant::factory()->create();
        $this->postJson($url, $this->payload(['accessLevel' => 'organization', 'tenantId' => $tenant->cuid]))
            ->assertCreated()->assertJsonPath('data.tenantId', $tenant->cuid);
    }

    public function test_the_dashboard_list_filters_by_type_access_level_and_badge(): void
    {
        $this->signIn('platform_editor');
        $report = Article::factory()->create(['kind' => 'report', 'access_level' => 'registered', 'editorial_badge' => 'technical']);
        Article::factory()->create(['kind' => 'article']);
        Article::factory()->create(['kind' => 'study', 'editorial_badge' => 'cultural']);

        $url = '/api/admin/content/articles';
        $this->getJson("$url?kind=report")->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.id', $report->cuid);
        $this->getJson("$url?accessLevel=registered")->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.id', $report->cuid);
        $this->getJson("$url?editorialBadge=cultural")->assertJsonPath('meta.total', 1);
        $this->getJson("$url?editorialBadge=nope")->assertJsonPath('meta.total', 3);
    }

    public function test_the_public_feed_lists_each_content_type_on_its_own(): void
    {
        $research = $this->published(['kind' => 'research', 'editorial_badge' => 'scientific']);
        $this->published(['kind' => 'analysis']);
        $this->published(['kind' => 'research', 'access_level' => 'restricted']);

        $this->getJson('/api/public/articles?kind=research')->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.id', $research->cuid)
            ->assertJsonPath('data.0.kind', 'research')
            ->assertJsonPath('data.0.editorialBadge', 'scientific')
            ->assertJsonPath('data.0.accessLevel', 'open');
        $this->getJson('/api/public/articles?kind=analysis')->assertJsonPath('meta.total', 1);
        $this->getJson('/api/public/articles')->assertJsonPath('meta.total', 2);
    }

    public function test_registered_articles_are_for_signed_in_readers(): void
    {
        $article = $this->published(['access_level' => 'registered']);

        $this->getJson('/api/public/articles')->assertJsonPath('meta.total', 0);
        $this->getJson("/api/public/articles/{$article->cuid}")->assertStatus(403)->assertJsonPath('error.code', 'login_required');

        $this->signIn('member');
        $this->getJson('/api/public/articles')->assertJsonPath('meta.total', 1);
        $this->getJson("/api/public/articles/{$article->cuid}")->assertOk()->assertJsonPath('data.accessLevel', 'registered');
    }

    public function test_organization_articles_are_for_that_organizations_members(): void
    {
        $tenant = Tenant::factory()->create();
        $article = $this->published(['classification' => 'institutional', 'access_level' => 'organization', 'tenant_id' => $tenant->id]);

        $this->getJson("/api/public/articles/{$article->cuid}")->assertStatus(403)->assertJsonPath('error.code', 'members_only');

        $this->signIn('member');
        $this->getJson("/api/public/articles/{$article->cuid}")->assertStatus(403);

        $this->signIn('tenant_member', ['tenant_id' => $tenant->id]);
        $this->getJson("/api/public/articles/{$article->cuid}")->assertOk();
    }

    public function test_restricted_articles_stay_with_their_author(): void
    {
        $author = User::factory()->role('member')->create();
        $article = $this->published(['access_level' => 'restricted', 'author_id' => $author->id]);

        $this->getJson("/api/public/articles/{$article->cuid}")->assertStatus(404);

        $this->signIn('member');
        $this->getJson("/api/public/articles/{$article->cuid}")->assertStatus(404);

        $this->actingAs($author);
        $this->getJson("/api/public/articles/{$article->cuid}")->assertOk();
    }

    public function test_a_member_picks_the_type_badge_and_audience_of_a_story(): void
    {
        $this->signIn('member');
        $body = ['title' => 'عنوان', 'body' => 'نص', 'language' => 'ar'];

        $id = $this->postJson('/api/me/stories', $body + ['kind' => 'study', 'editorialBadge' => 'social', 'audience' => 'followers'])
            ->assertCreated()
            ->assertJsonPath('data.kind', 'study')
            ->assertJsonPath('data.editorialBadge', 'social')
            ->assertJsonPath('data.audience', 'followers')
            ->json('data.id');

        $article = Article::where('cuid', $id)->firstOrFail();
        $this->assertSame('followers', $article->access_level);
        $this->assertSame('public', $article->classification);

        $this->postJson('/api/me/stories', $body + ['editorialBadge' => 'sport'])->assertStatus(422)->assertJsonPath('error.code', 'invalid_editorial_badge');
    }

    public function test_a_members_organization_audience_is_the_organization_access_level(): void
    {
        $tenant = Tenant::factory()->create();
        $this->signIn('tenant_member', ['tenant_id' => $tenant->id]);

        $id = $this->postJson('/api/me/stories', ['title' => 'عنوان', 'body' => 'نص', 'language' => 'ar', 'audience' => 'institutional'])
            ->assertCreated()->assertJsonPath('data.audience', 'institutional')->json('data.id');

        $article = Article::where('cuid', $id)->firstOrFail();
        $this->assertSame('organization', $article->access_level);
        $this->assertSame('institutional', $article->classification);
    }
}
