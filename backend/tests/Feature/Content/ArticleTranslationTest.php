<?php

namespace Tests\Feature\Content;

use App\Ai\AiAssistant;
use App\Models\Article;
use App\Models\Setting;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

// The multilingual assistant: a published article translated by AI into a draft of the other community, by its
// writer or by an editor, reviewed there before it is published, and linked to the original. Gemini is faked.
class ArticleTranslationTest extends TestCase
{
    use RefreshDatabase;

    private const ANSWER = ['title' => 'Reading every day', 'summary' => 'A short summary', 'body' => "## Why read\n\nReading builds the mind."];

    protected function setUp(): void
    {
        parent::setUp();
        config(['services.gemini.key' => 'test-key']);
        // A test must never reach the real Gemini.
        Http::preventStrayRequests();
    }

    private function fakeGemini(array $answer = self::ANSWER, int $status = 200): void
    {
        Http::fake(['generativelanguage.googleapis.com/*' => Http::response($status === 200 ? [
            'candidates' => [['content' => ['parts' => [['text' => json_encode($answer, JSON_UNESCAPED_UNICODE)]]]]],
            'usageMetadata' => ['promptTokenCount' => 100, 'candidatesTokenCount' => 50],
        ] : ['error' => ['code' => $status]], $status)]);
    }

    private function published(array $attributes = []): Article
    {
        return Article::factory()->create($attributes + [
            'status' => 'published',
            'published_at' => now(),
            'title' => 'القراءة كل يوم',
            'body' => "## لماذا نقرأ\n\nالقراءة تبني العقل.",
            'kind' => 'story',
            'access_level' => 'open',
            'sources' => [['title' => 'مصدر', 'url' => 'https://example.com']],
        ]);
    }

    public function test_guests_cannot_translate(): void
    {
        $article = $this->published();

        $this->postJson("/api/me/stories/{$article->cuid}/translate")->assertUnauthorized();
        $this->postJson("/api/admin/content/articles/{$article->cuid}/translate")->assertUnauthorized();
    }

    public function test_a_writer_translates_their_published_story_into_an_english_draft(): void
    {
        $this->fakeGemini();
        $member = $this->signIn('member', ['community' => 'ar', 'name_ar' => 'سارة', 'name_en' => 'Sara']);
        $story = $this->published(['author_id' => $member->id, 'author_name' => 'سارة', 'ai_use' => ['editing']]);

        $id = $this->postJson("/api/me/stories/{$story->cuid}/translate")
            ->assertCreated()
            ->assertJsonPath('data.language', 'en')
            ->assertJsonPath('data.status', 'draft')
            ->assertJsonPath('data.title', 'Reading every day')
            ->assertJsonPath('data.body', self::ANSWER['body'])
            ->assertJsonPath('data.kind', 'story')
            ->assertJsonPath('data.aiUse', ['editing', 'translation'])
            ->assertJsonPath('data.translation.id', $story->cuid)
            ->json('data.id');

        $copy = Article::where('cuid', $id)->first();
        $this->assertSame($story->id, $copy->translation_of_id);
        $this->assertSame($member->id, $copy->author_id);
        $this->assertSame('Sara', $copy->author_name);
        $this->assertSame($story->sources, $copy->sources);
        $this->assertDatabaseHas('ai_usages', ['task' => 'translate', 'article_id' => $story->id, 'source' => 'member', 'status' => 'ok', 'community' => 'ar']);
        $this->assertDatabaseHas('audit_logs', ['action' => 'article.translated', 'entity_id' => $id]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'ai.used', 'entity_id' => $story->cuid]);

        // The whole text, with its marks, goes to Gemini, which is asked for English.
        Http::assertSent(fn ($request) => str_contains($request['contents'][0]['parts'][0]['text'], '## لماذا نقرأ')
            && str_contains($request['contents'][0]['parts'][0]['text'], 'Arabic into English')
            && str_contains($request['systemInstruction']['parts'][0]['text'], 'English'));

        // Both copies point at each other in the writer's list.
        $this->getJson('/api/me/stories')->assertOk()->assertJsonFragment(['translation' => ['id' => $id, 'language' => 'en', 'status' => 'draft']]);

        // One copy per article, either way.
        $this->postJson("/api/me/stories/{$story->cuid}/translate")->assertStatus(409)->assertJsonPath('error.code', 'translation_exists');
        $this->postJson("/api/me/stories/{$id}/translate")->assertStatus(409)->assertJsonPath('error.code', 'translation_not_published');
    }

    public function test_the_writer_edits_the_copy_and_it_stays_english(): void
    {
        $this->fakeGemini();
        $member = $this->signIn('member', ['community' => 'ar']);
        $story = $this->published(['author_id' => $member->id]);
        $id = $this->postJson("/api/me/stories/{$story->cuid}/translate")->assertCreated()->json('data.id');

        $this->putJson("/api/me/stories/{$id}", ['title' => 'Reading, every day', 'body' => 'Reading builds the mind.', 'kind' => 'story'])
            ->assertOk()->assertJsonPath('data.language', 'en');
        $this->postJson("/api/me/stories/{$id}/submit")->assertOk()->assertJsonPath('data.status', 'in_review');
    }

    public function test_only_the_writers_own_published_stories_can_be_translated(): void
    {
        $this->fakeGemini();
        $member = $this->signIn('member', ['community' => 'ar']);
        $draft = Article::factory()->create(['author_id' => $member->id]);
        $someoneElse = $this->published();

        $this->postJson("/api/me/stories/{$someoneElse->cuid}/translate")->assertNotFound();
        $this->postJson("/api/me/stories/{$draft->cuid}/translate")->assertStatus(409)->assertJsonPath('error.code', 'translation_not_published');
        $this->assertSame(2, Article::count());
    }

    public function test_a_text_too_long_for_the_ai_is_refused_and_a_failed_run_creates_nothing(): void
    {
        $member = $this->signIn('member', ['community' => 'ar']);
        $long = $this->published(['author_id' => $member->id, 'body' => str_repeat('ا', AiAssistant::MAX_TEXT + 1)]);
        $this->postJson("/api/me/stories/{$long->cuid}/translate")->assertStatus(422)->assertJsonPath('error.code', 'ai_text_too_long');

        $this->fakeGemini([], 500);
        $story = $this->published(['author_id' => $member->id]);
        $this->postJson("/api/me/stories/{$story->cuid}/translate")->assertStatus(503);
        $this->assertSame(0, Article::whereNotNull('translation_of_id')->count());
        $this->assertDatabaseHas('audit_logs', ['action' => 'ai.failed', 'entity_id' => $story->cuid]);

        Setting::putGroup('ai', ['membersEnabled' => false]);
        $this->postJson("/api/me/stories/{$story->cuid}/translate")->assertForbidden()->assertJsonPath('error.code', 'ai_disabled');
    }

    public function test_an_editor_translates_from_the_dashboard_and_readers_get_a_link_once_it_is_published(): void
    {
        $this->fakeGemini();
        $article = $this->published();

        $this->signIn('finance');
        $this->postJson("/api/admin/content/articles/{$article->cuid}/translate")->assertForbidden();

        // Staff limited to one community could not reach the copy.
        $this->signIn('platform_editor', ['community' => 'ar']);
        $this->postJson("/api/admin/content/articles/{$article->cuid}/translate")->assertForbidden()
            ->assertJsonPath('error.code', 'translation_other_community');

        $this->signIn('platform_editor');
        $id = $this->postJson("/api/admin/content/articles/{$article->cuid}/translate")->assertCreated()
            ->assertJsonPath('data.language', 'en')->assertJsonPath('data.status', 'draft')->json('data.id');
        $this->assertDatabaseHas('ai_usages', ['task' => 'translate', 'source' => 'admin']);
        $this->assertDatabaseHas('audit_logs', ['action' => 'article.translated', 'entity_id' => $id]);

        // The copy is in the English community's list, linked to the original.
        $this->withHeader('X-Community', 'en')->getJson('/api/admin/content/articles')->assertOk()
            ->assertJsonPath('data.0.id', $id)->assertJsonPath('data.0.translation.id', $article->cuid);

        // Readers see the link only once the copy is published.
        $this->getJson("/api/public/articles/{$article->cuid}")->assertOk()->assertJsonPath('data.translation', null);
        Article::where('cuid', $id)->update(['status' => 'published', 'published_at' => now()]);
        $this->getJson("/api/public/articles/{$article->cuid}")->assertOk()->assertJsonPath('data.translation', ['id' => $id, 'language' => 'en']);
        $this->getJson("/api/public/articles/{$id}")->assertOk()->assertJsonPath('data.translation', ['id' => $article->cuid, 'language' => 'ar']);
    }
}
