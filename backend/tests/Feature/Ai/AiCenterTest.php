<?php

namespace Tests\Feature\Ai;

use App\Models\AiUsage;
use App\Models\Article;
use App\Models\MagazineSection;
use App\Models\Setting;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

// The AI Center on Google Gemini (REQUIREMENTS.md §8): Gemini is faked, nothing leaves the test.
class AiCenterTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['services.gemini.key' => 'test-key']);
        // A test must never reach the real Gemini.
        Http::preventStrayRequests();
    }

    // Gemini answers $answers in turn, one per request.
    private function fakeGemini(array $answer, int $status = 200, array ...$more): void
    {
        $sequence = Http::sequence();
        foreach ([$answer, ...$more] as $data) {
            $sequence->push($status === 200 ? [
                'candidates' => [['content' => ['parts' => [
                    ['text' => 'thinking...', 'thought' => true],
                    ['text' => json_encode($data, JSON_UNESCAPED_UNICODE)],
                ]]]],
                'usageMetadata' => ['promptTokenCount' => 120, 'candidatesTokenCount' => 30, 'thoughtsTokenCount' => 10],
            ] : ['error' => ['code' => $status]], $status);
        }
        Http::fake(['generativelanguage.googleapis.com/*' => $sequence->dontFailWhenEmpty()]);
    }

    public function test_guests_and_roles_without_the_ai_center_are_refused(): void
    {
        $this->postJson('/api/admin/ai/run', ['task' => 'summary', 'body' => 'نص'])->assertUnauthorized();

        $this->signIn('finance');
        $this->postJson('/api/admin/ai/run', ['task' => 'summary', 'body' => 'نص'])->assertForbidden();
        $this->getJson('/api/admin/ai/status')->assertForbidden();

        // The auditor reads the AI Center but cannot run it.
        $this->signIn('auditor');
        $this->getJson('/api/admin/ai/status')->assertOk();
        $this->postJson('/api/admin/ai/run', ['task' => 'summary', 'body' => 'نص'])->assertForbidden();
    }

    public function test_an_editor_summarizes_a_pasted_text_and_the_use_is_logged(): void
    {
        $this->fakeGemini(['summary' => 'ملخص قصير', 'keyPoints' => ['نقطة أولى', 'نقطة ثانية']]);
        $editor = $this->signIn('platform_editor');

        $id = $this->postJson('/api/admin/ai/run', ['task' => 'summary', 'title' => 'القراءة', 'body' => '<p>القراءة كل يوم تبني العقل.</p>'])
            ->assertOk()
            ->assertJsonPath('data.result.summary', 'ملخص قصير')
            ->assertJsonPath('data.language', 'ar')
            ->assertJsonPath('data.readingMinutes', 1)
            ->json('data.id');

        $this->assertDatabaseHas('ai_usages', [
            'cuid' => $id, 'user_id' => $editor->id, 'task' => 'summary', 'status' => 'ok', 'community' => 'ar',
            'prompt_tokens' => 120, 'output_tokens' => 40, 'source' => 'admin',
        ]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'ai.used', 'entity_type' => 'ai', 'entity_id' => $id]);

        // The text goes to Gemini as plain text with the community's language in the instruction.
        Http::assertSent(fn ($request) => str_contains($request->url(), 'gemini-3.1-flash-lite:streamGenerateContent')
            && $request->header('x-goog-api-key')[0] === 'test-key'
            && str_contains($request['contents'][0]['parts'][0]['text'], 'القراءة كل يوم تبني العقل.')
            && ! str_contains($request['contents'][0]['parts'][0]['text'], '<p>')
            && str_contains($request['systemInstruction']['parts'][0]['text'], 'Arabic'));
    }

    public function test_an_article_of_the_other_community_answers_404(): void
    {
        $this->fakeGemini(['summary' => 'x', 'keyPoints' => []]);
        $this->signIn('platform_editor');
        $english = Article::factory()->create(['language' => 'en', 'body' => 'Reading every day.']);

        $this->postJson('/api/admin/ai/run', ['task' => 'summary', 'articleId' => $english->cuid])->assertNotFound();
        $this->withHeader('X-Community', 'en')->postJson('/api/admin/ai/run', ['task' => 'summary', 'articleId' => $english->cuid])
            ->assertOk()->assertJsonPath('data.language', 'en');
        $this->assertDatabaseHas('audit_logs', ['action' => 'ai.used', 'entity_type' => 'article', 'entity_id' => $english->cuid]);
    }

    public function test_input_errors_return_their_codes(): void
    {
        $this->signIn('platform_editor');

        $this->postJson('/api/admin/ai/run', ['task' => 'poem', 'body' => 'نص'])->assertStatus(422)->assertJsonPath('error.code', 'invalid_ai_task');
        $this->postJson('/api/admin/ai/run', ['task' => 'summary'])->assertStatus(422)->assertJsonPath('error.code', 'ai_text_required');
        $this->postJson('/api/admin/ai/run', ['task' => 'summary', 'body' => str_repeat('a', 120001)])
            ->assertStatus(422)->assertJsonPath('error.code', 'ai_text_too_long');
        $this->postJson('/api/admin/ai/run', ['task' => 'issue_draft'])->assertStatus(422)->assertJsonPath('error.code', 'ai_no_articles');
    }

    public function test_without_a_key_or_when_turned_off_nothing_is_sent(): void
    {
        Http::fake();
        $this->signIn('platform_editor');

        config(['services.gemini.key' => null]);
        $this->postJson('/api/admin/ai/run', ['task' => 'summary', 'body' => 'نص'])->assertStatus(503)->assertJsonPath('error.code', 'ai_not_configured');

        config(['services.gemini.key' => 'test-key']);
        Setting::putGroup('ai', ['enabled' => false]);
        $this->postJson('/api/admin/ai/run', ['task' => 'summary', 'body' => 'نص'])->assertForbidden()->assertJsonPath('error.code', 'ai_disabled');

        Setting::putGroup('ai', ['enabled' => true, 'tasks' => ['titles']]);
        $this->postJson('/api/admin/ai/run', ['task' => 'summary', 'body' => 'نص'])->assertForbidden()->assertJsonPath('error.code', 'ai_task_disabled');

        Http::assertNothingSent();
    }

    public function test_the_daily_limit_and_gemini_failures_are_reported(): void
    {
        $this->fakeGemini([], 429);
        $this->signIn('platform_editor');
        Setting::putGroup('ai', ['dailyLimit' => 1]);

        $this->postJson('/api/admin/ai/run', ['task' => 'summary', 'body' => 'نص'])->assertStatus(429)->assertJsonPath('error.code', 'ai_quota_exceeded');
        $this->assertDatabaseHas('ai_usages', ['status' => 'failed', 'error_code' => 'ai_quota_exceeded']);
        $this->assertDatabaseHas('audit_logs', ['action' => 'ai.failed']);

        $this->postJson('/api/admin/ai/run', ['task' => 'summary', 'body' => 'نص'])->assertStatus(429)->assertJsonPath('error.code', 'ai_limit_reached');
    }

    public function test_a_busy_model_hands_over_to_the_next_one(): void
    {
        $answer = ['candidates' => [['content' => ['parts' => [['text' => json_encode(['summary' => 'ملخص', 'keyPoints' => []])]]]]]];
        Http::fake([
            '*/models/gemini-3.1-flash-lite:*' => Http::response(['error' => ['code' => 503, 'message' => 'high demand']], 503),
            '*/models/gemini-3.5-flash-lite:*' => Http::response($answer),
        ]);
        $this->signIn('platform_editor');

        $id = $this->postJson('/api/admin/ai/run', ['task' => 'summary', 'body' => 'نص'])->assertOk()
            ->assertJsonPath('data.model', 'gemini-3.5-flash-lite')
            ->json('data.id');
        $this->assertDatabaseHas('ai_usages', ['cuid' => $id, 'status' => 'ok', 'model' => 'gemini-3.5-flash-lite']);
    }

    // The browser asks for `text/event-stream` and gets the answer part by part, then the finished answer.
    private function events($response): array
    {
        return collect(explode("\n\n", trim($response->streamedContent())))
            ->map(fn ($block) => json_decode(substr($block, strlen('data: ')), true))->all();
    }

    public function test_the_answer_is_streamed_while_the_model_writes_it(): void
    {
        $json = json_encode(['summary' => 'ملخص سريع', 'keyPoints' => ['نقطة']], JSON_UNESCAPED_UNICODE);
        $part = fn ($text, $usage = []) => 'data: '.json_encode(['candidates' => [['content' => ['parts' => [['text' => $text]]]]]] + $usage)."\r\n\r\n";
        Http::fake(['generativelanguage.googleapis.com/*' => Http::response(
            $part(mb_substr($json, 0, 12)).$part(mb_substr($json, 12), ['usageMetadata' => ['promptTokenCount' => 50, 'candidatesTokenCount' => 20]]),
            200, ['Content-Type' => 'text/event-stream']
        )]);
        $editor = $this->signIn('platform_editor');

        $response = $this->postJson('/api/admin/ai/run', ['task' => 'summary', 'body' => 'نص للتلخيص'], ['Accept' => 'text/event-stream']);
        $response->assertOk()->assertHeader('X-Accel-Buffering', 'no');
        $this->assertStringStartsWith('text/event-stream', $response->headers->get('Content-Type'));

        $events = $this->events($response);
        $this->assertSame(['text', 'text', 'done'], array_column($events, 'type'));
        $this->assertSame($json, $events[0]['text'].$events[1]['text']);
        $done = end($events)['data'];
        $this->assertSame('ملخص سريع', $done['result']['summary']);
        $this->assertFalse($done['cached']);

        // Each streamed run is still logged, with its tokens, and audited without the text.
        $this->assertDatabaseHas('ai_usages', ['cuid' => $done['id'], 'user_id' => $editor->id, 'status' => 'ok', 'prompt_tokens' => 50, 'output_tokens' => 20]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'ai.used', 'entity_id' => $done['id']]);
        Http::assertSent(fn ($request) => str_contains($request->url(), ':streamGenerateContent?alt=sse')
            && $request['generationConfig']['thinkingConfig']['thinkingLevel'] === 'minimal');
    }

    public function test_a_streamed_run_that_fails_sends_the_error_code_and_is_audited(): void
    {
        Http::fake(['*' => Http::response(['error' => ['code' => 503]], 503)]);
        $this->signIn('platform_editor');

        $response = $this->postJson('/api/admin/ai/run', ['task' => 'summary', 'body' => 'نص'], ['Accept' => 'text/event-stream'])->assertOk();
        $this->assertSame([['type' => 'error', 'code' => 'ai_busy']], $this->events($response));
        $this->assertDatabaseHas('ai_usages', ['task' => 'summary', 'status' => 'failed', 'error_code' => 'ai_busy']);
        $this->assertDatabaseHas('audit_logs', ['action' => 'ai.failed']);

        // Checks before the run still answer with their own status.
        $this->postJson('/api/admin/ai/run', ['task' => 'summary', 'body' => ''], ['Accept' => 'text/event-stream'])
            ->assertStatus(422);
    }

    public function test_the_same_request_is_answered_from_the_cache_unless_a_fresh_answer_is_asked(): void
    {
        $this->fakeGemini(['summary' => 'الأول', 'keyPoints' => []], 200, ['summary' => 'الثاني', 'keyPoints' => []]);
        $editor = $this->signIn('platform_editor');
        $request = ['task' => 'summary', 'title' => 'عنوان', 'body' => 'نص واحد'];

        $this->postJson('/api/admin/ai/run', $request)->assertOk()->assertJsonPath('data.cached', false);
        $again = $this->postJson('/api/admin/ai/run', $request)->assertOk()
            ->assertJsonPath('data.cached', true)->assertJsonPath('data.result.summary', 'الأول');
        Http::assertSentCount(1);

        // A cached answer is still a logged and audited use (no tokens), and counts toward the daily limit.
        $this->assertDatabaseHas('ai_usages', ['cuid' => $again->json('data.id'), 'status' => 'ok', 'prompt_tokens' => 0, 'output_tokens' => 0]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'ai.used', 'entity_id' => $again->json('data.id')]);
        $this->assertSame(2, AiUsage::where('user_id', $editor->id)->count());

        $this->postJson('/api/admin/ai/run', $request + ['fresh' => true])->assertOk()
            ->assertJsonPath('data.cached', false)->assertJsonPath('data.result.summary', 'الثاني');
        Http::assertSentCount(2);
    }

    public function test_when_every_model_is_busy_the_writer_is_told_so(): void
    {
        Http::fake(['*' => Http::response(['error' => ['code' => 503]], 503)]);
        $this->signIn('platform_editor');

        $this->postJson('/api/admin/ai/run', ['task' => 'summary', 'body' => 'نص'])->assertStatus(503)->assertJsonPath('error.code', 'ai_busy');
    }

    public function test_tags_keep_only_real_sections_and_the_precheck_keeps_known_items(): void
    {
        $section = MagazineSection::create(['name_ar' => 'التقنية', 'name_en' => 'Technology', 'axis' => 'knowledge', 'is_active' => true, 'sort_order' => 1]);
        $this->signIn('platform_editor');

        $this->fakeGemini(['sections' => ['التقنية', 'باب مختلق'], 'tags' => ['ذكاء', ' تعليم ']], 200, ['result' => 'maybe', 'summary' => 's', 'items' => [
            ['item' => 'privacy', 'status' => 'warn', 'note' => 'n'], ['item' => 'source', 'status' => 'pass', 'note' => 'n'], ['item' => 'weather', 'status' => 'pass', 'note' => 'n'],
        ]]);
        $this->postJson('/api/admin/ai/run', ['task' => 'tags', 'body' => 'نص'])->assertOk()
            ->assertJsonPath('data.result.sections', [['id' => $section->cuid, 'name' => 'التقنية']])
            ->assertJsonPath('data.result.tags', ['ذكاء', 'تعليم']);

        $this->postJson('/api/admin/ai/run', ['task' => 'precheck', 'body' => 'نص'])->assertOk()
            ->assertJsonPath('data.result.result', 'human_review')
            ->assertJsonPath('data.result.items.0.item', 'source')
            ->assertJsonCount(2, 'data.result.items');
    }

    public function test_the_issue_draft_names_only_articles_it_was_given(): void
    {
        $article = Article::factory()->status('published')->create(['language' => 'ar', 'published_at' => now()->subDays(3)]);
        Article::factory()->status('published')->create(['language' => 'en', 'published_at' => now()->subDays(3)]);
        $this->fakeGemini(['title' => 'عدد ديسمبر', 'theme' => 'القراءة', 'intro' => 'مقدمة', 'nominations' => [
            ['category' => 'best_article', 'articleId' => $article->cuid, 'reason' => 'r'],
            ['category' => 'best_writer', 'articleId' => 'made-up', 'reason' => 'r'],
        ], 'articles' => [['articleId' => $article->cuid, 'reason' => 'r']]]);
        $this->signIn('platform_editor');

        $this->postJson('/api/admin/ai/run', ['task' => 'issue_draft'])->assertOk()
            ->assertJsonCount(1, 'data.result.nominations')
            ->assertJsonPath('data.result.nominations.0.article.id', $article->cuid)
            ->assertJsonPath('data.result.articles.0.article.title', $article->title);

        Http::assertSent(fn ($request) => str_contains($request['contents'][0]['parts'][0]['text'], $article->cuid));
    }

    public function test_the_issue_draft_never_sends_articles_that_are_not_open_to_everyone(): void
    {
        $open = Article::factory()->status('published')->create(['language' => 'ar', 'published_at' => now()->subDays(2)]);
        $closed = collect(['registered', 'followers', 'organization', 'restricted'])->map(fn ($level) => Article::factory()
            ->status('published')->create(['language' => 'ar', 'published_at' => now()->subDays(2), 'access_level' => $level]));
        $this->fakeGemini(['title' => 't', 'theme' => 't', 'intro' => 'i', 'nominations' => [], 'articles' => [
            ['articleId' => $open->cuid, 'reason' => 'r'], ['articleId' => $closed[3]->cuid, 'reason' => 'r'],
        ]]);
        $this->signIn('platform_editor');

        $this->postJson('/api/admin/ai/run', ['task' => 'issue_draft'])->assertOk()
            ->assertJsonCount(1, 'data.result.articles')
            ->assertJsonPath('data.result.articles.0.article.id', $open->cuid);

        Http::assertSent(fn ($request) => str_contains($text = $request['contents'][0]['parts'][0]['text'], $open->cuid)
            && $closed->every(fn ($article) => ! str_contains($text, $article->cuid)));

        // With nothing open, there is nothing to draft from.
        $open->update(['access_level' => 'registered']);
        $this->postJson('/api/admin/ai/run', ['task' => 'issue_draft'])->assertStatus(422)->assertJsonPath('error.code', 'ai_no_articles');
    }

    public function test_members_use_the_writer_tasks_on_their_own_stories_only(): void
    {
        $this->fakeGemini(['questions' => ['سؤال؟']]);
        $member = $this->signIn('member', ['community' => 'ar']);
        $own = Article::factory()->create(['author_id' => $member->id, 'language' => 'ar']);
        $other = Article::factory()->create(['language' => 'ar']);

        $this->getJson('/api/me/ai/status')->assertOk()->assertJsonPath('data.configured', true);
        $this->postJson('/api/me/ai/run', ['task' => 'questions', 'articleId' => $own->cuid])->assertOk()->assertJsonPath('data.result.questions.0', 'سؤال؟');
        $this->assertDatabaseHas('ai_usages', ['source' => 'member', 'article_id' => $own->id]);

        $this->postJson('/api/me/ai/run', ['task' => 'questions', 'articleId' => $other->cuid])->assertNotFound();
        $this->postJson('/api/me/ai/run', ['task' => 'editor_report', 'body' => 'نص'])->assertStatus(422)->assertJsonPath('error.code', 'invalid_ai_task');

        Setting::putGroup('ai', ['membersEnabled' => false]);
        $this->postJson('/api/me/ai/run', ['task' => 'questions', 'body' => 'نص'])->assertForbidden()->assertJsonPath('error.code', 'ai_disabled');
    }

    public function test_the_usage_report_lists_the_communitys_runs_with_figures(): void
    {
        $user = $this->signIn('platform_editor');
        AiUsage::create(['community' => 'ar', 'user_id' => $user->id, 'task' => 'summary', 'model' => 'm', 'status' => 'ok', 'prompt_tokens' => 10, 'output_tokens' => 5, 'result' => ['summary' => 's']]);
        AiUsage::create(['community' => 'en', 'user_id' => $user->id, 'task' => 'titles', 'model' => 'm', 'status' => 'failed']);

        $id = $this->getJson('/api/admin/ai/usage')->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('meta.figures.total', 1)
            ->assertJsonPath('meta.figures.tokens', 15)
            ->assertJsonPath('data.0.task', 'summary')
            ->assertJsonMissingPath('data.0.result')
            ->json('data.0.id');
        $this->getJson("/api/admin/ai/usage/$id")->assertOk()->assertJsonPath('data.result.summary', 's');

        $this->signIn('broadcast_moderator');
        $this->getJson('/api/admin/ai/usage')->assertForbidden();
    }

    public function test_settings_are_saved_audited_and_checked(): void
    {
        $this->signIn('support');
        $this->getJson('/api/admin/settings/ai')->assertForbidden();

        $this->signIn();
        $this->getJson('/api/admin/settings/ai')->assertOk()
            ->assertJsonPath('data.configured', true)
            ->assertJsonPath('data.model', 'gemini-3.1-flash-lite')
            ->assertJsonMissingPath('data.key');

        $payload = ['enabled' => true, 'membersEnabled' => false, 'model' => 'gemini-3.5-flash-lite', 'dailyLimit' => 10, 'tasks' => ['titles', 'summary']];
        $this->putJson('/api/admin/settings/ai', $payload)->assertOk()
            ->assertJsonPath('data.model', 'gemini-3.5-flash-lite')
            ->assertJsonPath('data.tasks', ['titles', 'summary']);
        $this->assertDatabaseHas('audit_logs', ['action' => 'settings.ai_updated', 'entity_id' => 'ai']);
        $this->getJson('/api/admin/ai/status')->assertJsonPath('data.membersEnabled', false);

        $this->putJson('/api/admin/settings/ai', ['model' => 'gpt-4'] + $payload)->assertStatus(422)->assertJsonPath('error.code', 'invalid_ai_model');
        $this->putJson('/api/admin/settings/ai', ['dailyLimit' => -1] + $payload)->assertStatus(422)->assertJsonPath('error.code', 'invalid_ai_daily_limit');
        $this->putJson('/api/admin/settings/ai', ['tasks' => ['poem']] + $payload)->assertStatus(422)->assertJsonPath('error.code', 'invalid_ai_task');
    }
}
