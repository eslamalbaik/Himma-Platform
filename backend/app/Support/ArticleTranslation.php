<?php

namespace App\Support;

use App\Ai\AiAssistant;
use App\Ai\AiException;
use App\Models\Article;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

// The multilingual assistant (owner's request, 2026-12-12): once an article is published in one community, its
// writer (`POST /api/me/stories/{id}/translate`) or an editor (`POST /api/admin/content/articles/{id}/translate`)
// can have AI translate it into the other community's language. The translation is a new draft there, linked to
// the original (`translation_of_id`) and disclosed as AI translation; it goes through that community's review
// like any article. AI only suggests the text: nothing is published without an editor.
final class ArticleTranslation
{
    // Why `$article` cannot be translated: [code, status], or null when it can.
    public static function refusal(Article $article): ?array
    {
        if ($article->status !== 'published') {
            return ['translation_not_published', 409];
        }
        if ($article->counterpart()) {
            return ['translation_exists', 409];
        }

        return null;
    }

    /**
     * Translates `$article` and saves the copy as a draft in the other community. `$source`: `member|admin`.
     *
     * @throws AiException
     */
    public static function create(Request $request, User $user, Article $article, string $source): Article
    {
        if (mb_strlen((string) $article->body) > AiAssistant::MAX_TEXT) {
            throw new AiException('ai_text_too_long', 422);
        }

        $target = $article->language === 'en' ? 'ar' : 'en';
        $answer = AiAssistant::run($user, AiAssistant::TRANSLATE_TASK, [
            'title' => (string) $article->title,
            'summary' => (string) $article->summary,
            'body' => (string) $article->body,
            'language' => $target,
            'article' => $article,
            'community' => $article->language,
            'source' => $source,
        ]);
        $text = $answer['result'];
        if ($text['title'] === '' || $text['body'] === '') {
            throw new AiException('ai_failed', 502);
        }

        $copy = DB::transaction(function () use ($article, $user, $target, $text) {
            $author = $article->author;
            $copy = Article::create([
                'title' => mb_substr($text['title'], 0, 255),
                'summary' => $text['summary'] !== '' ? $text['summary'] : null,
                'body' => $text['body'],
                'language' => $target,
                'translation_of_id' => $article->id,
                'ai_use' => array_values(array_unique([...($article->ai_use ?? []), 'translation'])),
                'status' => 'draft',
                'author_name' => ($author ? ($target === 'en' ? $author->name_en : $author->name_ar) : null) ?: $article->author_name,
            ] + $article->only([
                'cover_path', 'kind', 'nature', 'section_id', 'tenant_id', 'author_id', 'classification', 'access_level',
                'editorial_badge', 'audiences', 'is_sponsored', 'sponsor_name', 'source', 'rights_note', 'sources', 'credits',
                'media_consent', 'involves_minors', 'guardian_consent', 'rights_status',
            ]));
            $copy->tags()->sync($article->tags()->pluck('tags.id'));
            $copy->saveVersion($user);

            return $copy;
        });

        Audit::log($request, [
            'action' => 'ai.used',
            'actor' => $user,
            'entity_type' => 'article',
            'entity_id' => $article->cuid,
            'metadata' => ['task' => AiAssistant::TRANSLATE_TASK, 'usage' => $answer['id']],
        ]);
        Audit::log($request, [
            'action' => 'article.translated',
            'actor' => $user,
            'entity_type' => 'article',
            'entity_id' => $copy->cuid,
            'metadata' => ['from' => $article->cuid, 'language' => $target, 'usage' => $answer['id']] + ($source === 'member' ? ['byAuthor' => true] : []),
        ]);

        return $copy;
    }

    // AI-P-02: a failed translation is on record too, without the text.
    public static function auditFailure(Request $request, User $user, Article $article, string $code): void
    {
        Audit::log($request, [
            'action' => 'ai.failed',
            'actor' => $user,
            'entity_type' => 'article',
            'entity_id' => $article->cuid,
            'metadata' => ['task' => AiAssistant::TRANSLATE_TASK, 'error' => $code],
        ]);
    }
}
