<?php

namespace Tests\Feature\Site;

use App\Models\AiUsage;
use App\Models\Article;
use App\Models\ArticleBookmark;
use App\Models\MagazineSection;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

// The knowledge repository of articles (`/library`): smart search, filters, saved articles, reliability and
// the knowledge assistant (Gemini faked).
class RepositoryTest extends TestCase
{
    use RefreshDatabase;

    private function published(array $attributes = []): Article
    {
        return Article::factory()->status('published')->create($attributes + [
            'access_level' => 'open', 'classification' => 'public', 'published_at' => now(),
        ]);
    }

    public function test_smart_search_ranks_title_matches_first_and_filters_combine(): void
    {
        $section = MagazineSection::create(['name_ar' => 'التقنية', 'name_en' => 'Technology', 'axis' => 'knowledge']);
        $inBody = $this->published(['title' => 'مقال عام', 'body' => 'عن الذكاء الاصطناعي في المدارس', 'published_at' => now()->subDay()]);
        $inTitle = $this->published(['title' => 'الذكاء الاصطناعي والتعليم', 'section_id' => $section->id, 'published_at' => now()->subDays(3)]);
        $this->published(['title' => 'الطبخ', 'body' => 'وصفات']);
        $this->published(['title' => 'AI in schools', 'language' => 'en']);
        $this->published(['title' => 'الذكاء الاصطناعي للأعضاء', 'access_level' => 'registered']);

        $this->getJson('/api/public/repository?q=الذكاء الاصطناعي')->assertOk()
            ->assertJsonPath('meta.total', 2)->assertJsonPath('meta.sort', 'relevance')
            ->assertJsonPath('data.0.id', $inTitle->cuid)->assertJsonPath('data.1.id', $inBody->cuid)
            ->assertJsonPath('facets.sections.0.count', 1);

        $this->getJson("/api/public/repository?q=الذكاء&sectionId={$section->cuid}")->assertJsonPath('meta.total', 1);
        $this->getJson('/api/public/repository?language=en')->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.language', 'en');
        $this->getJson('/api/public/repository?language=all')->assertJsonPath('meta.total', 4);
        $this->getJson('/api/public/repository?q=الذكاء&sort=oldest')->assertJsonPath('data.0.id', $inTitle->cuid);

        // Articles for registered members are listed once signed in, and can be filtered by access.
        $this->signIn('member');
        $this->getJson('/api/public/repository?q=الذكاء&access=registered')->assertJsonPath('meta.total', 1);
    }

    // Words match with or without Arabic marks and with either form of alif, taa marbuta or yaa.
    public function test_smart_search_ignores_arabic_marks_and_letter_forms(): void
    {
        $voweled = $this->published(['title' => 'التعلّم الذاتي في المدرسة']);
        $this->published(['title' => 'الرياضة']);

        $this->getJson('/api/public/repository?q=التعلم الذاتى')->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.id', $voweled->cuid);
        $this->getJson('/api/public/repository?q=مدرسه')->assertJsonPath('meta.total', 1);
        $this->getJson('/api/public/repository?q="التعلم"؟')->assertJsonPath('meta.total', 1);
    }

    public function test_reliability_is_shown_and_filters_the_list(): void
    {
        $editor = User::factory()->role('platform_editor')->create();
        $author = User::factory()->role('member')->create(['verified_at' => now()]);
        $strong = $this->published([
            'author_id' => $author->id, 'reviewed_by' => $editor->id, 'compliance_result' => 'compliant',
            'sources' => [['title' => 'مرجع', 'url' => null]],
        ]);
        $this->published(['reviewed_by' => null, 'compliance_result' => null]);

        $this->getJson('/api/public/repository?reliability=high')->assertOk()->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.id', $strong->cuid)->assertJsonPath('data.0.reliability.level', 'high')
            ->assertJsonPath('data.0.reliability.checks.sources', true)->assertJsonPath('data.0.sourcesCount', 1);
        $this->getJson('/api/public/repository?hasSources=1')->assertJsonPath('meta.total', 1);
        $this->getJson('/api/public/repository?sort=reliable')->assertJsonPath('data.0.id', $strong->cuid);
    }

    public function test_signed_in_readers_save_articles(): void
    {
        $article = $this->published();
        $this->postJson("/api/public/repository/{$article->cuid}/save")->assertStatus(401);

        $member = $this->signIn('member');
        $this->postJson("/api/public/repository/{$article->cuid}/save")->assertCreated()->assertJsonPath('data.isSaved', true);
        $this->postJson("/api/public/repository/{$article->cuid}/save")->assertCreated();
        $this->postJson('/api/public/repository/missing/save')->assertStatus(404);
        $this->assertSame(1, ArticleBookmark::where('user_id', $member->id)->count());
        $this->assertDatabaseHas('audit_logs', ['action' => 'bookmark.saved', 'actor_id' => $member->id, 'entity_id' => $article->cuid]);

        $this->getJson('/api/public/repository?saved=1')->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.isSaved', true);

        $this->deleteJson("/api/public/repository/{$article->cuid}/save")->assertOk()->assertJsonPath('data.isSaved', false);
        $this->getJson('/api/public/repository?saved=1')->assertJsonPath('meta.total', 0);
        $this->assertDatabaseHas('audit_logs', ['action' => 'bookmark.unsaved', 'actor_id' => $member->id]);
    }

    public function test_the_knowledge_assistant_answers_from_the_repository_only(): void
    {
        config(['services.gemini.key' => 'test-key']);
        // A test must never reach the real Gemini.
        Http::preventStrayRequests();
        $article = $this->published(['title' => 'القراءة اليومية', 'summary' => 'القراءة كل يوم تبني العقل.']);
        Http::fake(['generativelanguage.googleapis.com/*' => Http::response([
            'candidates' => [['content' => ['parts' => [['text' => json_encode([
                'answer' => 'القراءة اليومية تقوي التركيز.', 'articleIds' => [$article->cuid, 'made-up'], 'followUps' => ['كم دقيقة؟'],
            ], JSON_UNESCAPED_UNICODE)]]]]],
            'usageMetadata' => ['promptTokenCount' => 100, 'candidatesTokenCount' => 20],
        ])]);

        $this->postJson('/api/public/repository/ask', ['question' => 'ما فائدة القراءة؟'])->assertStatus(401);

        $member = $this->signIn('member');
        $this->postJson('/api/public/repository/ask', ['question' => 'x'])->assertStatus(422)->assertJsonPath('error.code', 'invalid_question');
        $this->postJson('/api/public/repository/ask', ['question' => 'ما فائدة القراءة اليومية؟'])->assertOk()
            ->assertJsonPath('data.task', 'knowledge')
            ->assertJsonPath('data.result.answer', 'القراءة اليومية تقوي التركيز.')
            ->assertJsonCount(1, 'data.result.articles')->assertJsonPath('data.result.articles.0.id', $article->cuid);

        $this->assertDatabaseHas('ai_usages', ['user_id' => $member->id, 'task' => 'knowledge', 'status' => 'ok']);
        $this->assertDatabaseHas('audit_logs', ['action' => 'ai.used', 'actor_id' => $member->id]);
        $this->assertSame(1, AiUsage::count());

        $this->postJson('/api/public/repository/ask', ['question' => 'سؤال عن الفضاء البعيد'])->assertStatus(422)
            ->assertJsonPath('error.code', 'ai_no_articles');

        // Streamed: the answer arrives part by part, then the finished answer with only real articles.
        $streamed = $this->postJson('/api/public/repository/ask', ['question' => 'ما فائدة القراءة اليومية؟', 'fresh' => true], ['Accept' => 'text/event-stream'])
            ->assertOk()->streamedContent();
        $events = array_map(fn ($block) => json_decode(substr($block, strlen('data: ')), true), explode("\n\n", trim($streamed)));
        $this->assertSame('text', $events[0]['type']);
        $this->assertSame('done', end($events)['type']);
        $this->assertSame([$article->cuid], array_column(end($events)['data']['result']['articles'], 'id'));
        $this->assertSame(2, AiUsage::where('user_id', $member->id)->where('status', 'ok')->count());
    }
}
