<?php

namespace Tests\Feature\Ai;

use App\Models\AiUsage;
use App\Models\Article;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

// The owner's additions of 2026-12-12 to the AI Center: the content reviewer, the rights reviewer (with the text
// similarity measured on the server) and the educational assistant's worksheet. Gemini is faked.
class AiAdditionsTest extends TestCase
{
    use RefreshDatabase;

    private const TEXT = 'القراءة اليومية تبني عقل الطفل وتوسع خياله وتعلمه الصبر والتركيز في عالم سريع مليء بالشاشات والإشعارات';

    protected function setUp(): void
    {
        parent::setUp();
        config(['services.gemini.key' => 'test-key']);
        // A test must never reach the real Gemini.
        Http::preventStrayRequests();
    }

    private function fakeGemini(array $answer): void
    {
        Http::fake(['generativelanguage.googleapis.com/*' => Http::response([
            'candidates' => [['content' => ['parts' => [['text' => json_encode($answer, JSON_UNESCAPED_UNICODE)]]]]],
            'usageMetadata' => ['promptTokenCount' => 100, 'candidatesTokenCount' => 50],
        ])]);
    }

    public function test_the_new_tasks_need_a_signed_in_user_with_the_ai_center(): void
    {
        $this->postJson('/api/admin/ai/run', ['task' => 'review', 'body' => 'نص'])->assertUnauthorized();
        $this->postJson('/api/me/ai/run', ['task' => 'worksheet', 'body' => 'نص'])->assertUnauthorized();

        $this->signIn('finance');
        $this->postJson('/api/admin/ai/run', ['task' => 'rights', 'body' => 'نص'])->assertForbidden();

        $this->signIn('platform_editor');
        $this->postJson('/api/admin/ai/run', ['task' => 'rights'])->assertStatus(422)->assertJsonPath('error.code', 'ai_text_required');
    }

    public function test_the_content_reviewer_keeps_known_findings_only(): void
    {
        $this->fakeGemini(['findings' => [
            ['type' => 'contradiction', 'excerpt' => 'بدأ عام 2010 … بدأ عام 2015', 'explanation' => 'تاريخان مختلفان', 'suggestion' => 'وحّد التاريخ'],
            ['type' => 'style', 'excerpt' => 'x', 'explanation' => 'ذوق', 'suggestion' => ''],
        ], 'result' => 'major', 'summary' => 'تناقض في التاريخ']);
        $this->signIn('platform_editor');

        $id = $this->postJson('/api/admin/ai/run', ['task' => 'review', 'title' => 'قصة', 'body' => 'بدأ المشروع عام 2010. ثم بدأ عام 2015.'])
            ->assertOk()
            ->assertJsonCount(1, 'data.result.findings')
            ->assertJsonPath('data.result.findings.0.type', 'contradiction')
            ->assertJsonPath('data.result.result', 'major')
            ->json('data.id');
        $this->assertDatabaseHas('ai_usages', ['cuid' => $id, 'task' => 'review', 'status' => 'ok']);
        $this->assertDatabaseHas('audit_logs', ['action' => 'ai.used', 'entity_id' => $id]);
    }

    public function test_the_rights_reviewer_measures_similarity_with_published_articles(): void
    {
        $this->fakeGemini(['quotes' => [['quote' => 'العلم نور', 'attributed' => false, 'source' => '', 'note' => 'بلا مصدر']],
            'unattributed' => [], 'result' => 'pass', 'summary' => 'لا مشكلة']);
        $editor = $this->signIn('platform_editor');

        // The same words with diacritics and another alef still match; restricted and draft articles are not compared.
        $open = Article::factory()->create(['status' => 'published', 'published_at' => now(), 'access_level' => 'open',
            'title' => 'عن القراءة', 'body' => 'مقدمة. القراءةُ اليومية تبني عقل الطفل وتوسع خياله وتعلمه الصبر والتركيز في عالم سريع مليء بالشاشات والإشعارات']);
        Article::factory()->create(['status' => 'published', 'published_at' => now(), 'access_level' => 'restricted', 'body' => self::TEXT]);
        Article::factory()->create(['status' => 'draft', 'body' => self::TEXT]);
        Article::factory()->create(['status' => 'published', 'published_at' => now(), 'access_level' => 'open', 'language' => 'en', 'body' => self::TEXT]);

        $this->postJson('/api/admin/ai/run', ['task' => 'rights', 'title' => 'نص', 'body' => self::TEXT])
            ->assertOk()
            ->assertJsonCount(1, 'data.result.matches')
            ->assertJsonPath('data.result.matches.0.id', $open->cuid)
            ->assertJsonPath('data.result.matches.0.percent', 100)
            // The model said pass, but the measured similarity makes it a fail.
            ->assertJsonPath('data.result.result', 'fail')
            ->assertJsonPath('data.result.quotes.0.attributed', false);

        // An article is never compared with itself.
        $this->postJson('/api/admin/ai/run', ['task' => 'rights', 'articleId' => $open->cuid])
            ->assertOk()->assertJsonCount(0, 'data.result.matches')->assertJsonPath('data.result.result', 'pass');

        // The writer's listed sources go to the model with the text.
        $open->update(['sources' => [['title' => 'كتاب القراءة', 'url' => 'https://example.com/book']]]);
        $this->postJson('/api/admin/ai/run', ['task' => 'rights', 'articleId' => $open->cuid])->assertOk();
        Http::assertSent(fn ($request) => str_contains($request['contents'][0]['parts'][0]['text'], 'كتاب القراءة https://example.com/book'));
        $this->assertSame(3, AiUsage::where('user_id', $editor->id)->where('task', 'rights')->count());

        // The articles' fingerprints are cached, but an edited article is read again: its new text no longer matches.
        $open->update(['body' => 'نص آخر مختلف كليا عن الأول لا يشترك معه في أي جملة من الجمل السابقة أبدا']);
        $this->postJson('/api/admin/ai/run', ['task' => 'rights', 'title' => 'نص', 'body' => self::TEXT])
            ->assertOk()->assertJsonCount(0, 'data.result.matches');
    }

    public function test_members_build_a_worksheet_from_their_story(): void
    {
        $this->fakeGemini([
            'level' => 'الصف الخامس',
            'objectives' => ['أن يعرف الطالب فوائد القراءة'],
            'activities' => [['title' => 'نقاش', 'steps' => ['اقرأ', 'ناقش'], 'minutes' => 15, 'materials' => 'المقال']],
            'questions' => [
                ['type' => 'true_false', 'question' => 'القراءة تبني العقل.', 'answer' => 'صح'],
                ['type' => 'essay', 'question' => 'اكتب مقالاً', 'answer' => '-'],
            ],
        ]);
        $member = $this->signIn('member', ['community' => 'ar']);
        $story = Article::factory()->create(['author_id' => $member->id, 'body' => self::TEXT]);

        $this->postJson('/api/me/ai/run', ['task' => 'worksheet', 'articleId' => $story->cuid, 'title' => $story->title, 'body' => $story->body])
            ->assertOk()
            ->assertJsonPath('data.result.level', 'الصف الخامس')
            ->assertJsonPath('data.result.activities.0.minutes', 15)
            ->assertJsonCount(1, 'data.result.questions');
        $this->assertDatabaseHas('ai_usages', ['task' => 'worksheet', 'source' => 'member', 'article_id' => $story->id]);
    }
}
