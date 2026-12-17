<?php

namespace App\Http\Controllers\Api\Site;

use App\Ai\AiAssistant;
use App\Ai\AiException;
use App\Ai\AiStream;
use App\Http\Controllers\Controller;
use App\Http\Requests\Site\RepositoryAskRequest;
use App\Models\Article;
use App\Models\ArticleBookmark;
use App\Models\MagazineSection;
use App\Support\Ability;
use App\Support\Audit;
use App\Support\Community;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

// The knowledge repository of articles (المستودع المعرفي للمقالات, `/library`, owner's request 2026-12-08): the
// published Arabic and English articles with smart search (every word, weighted by where it is found), advanced
// filters (language, specialty, type, badge, access, author, dates, sources, reliability), saved articles and the
// knowledge assistant, which answers a question from the repository's own articles only (Gemini).
class RepositoryController extends Controller
{
    public const LANGUAGES = ['ar', 'en', 'all'];

    public const SORTS = ['relevance', 'newest', 'oldest', 'reliable'];

    public function index(Request $request)
    {
        $viewer = $request->user();
        $query = $this->filtered($request);
        $terms = $this->terms($request->query('q'));

        $sort = in_array($request->query('sort'), self::SORTS, true) ? $request->query('sort') : ($terms ? 'relevance' : 'newest');
        if ($sort === 'relevance' && $terms) {
            [$sql, $bindings] = $this->relevance($terms);
            $query->orderByRaw("$sql desc", $bindings);
        } elseif ($sort === 'reliable') {
            $query->orderByRaw(Article::reliabilityScoreSql().' desc');
        }
        $sort === 'oldest' ? $query->orderBy('published_at')->orderBy('id') : $query->orderByDesc('published_at')->orderByDesc('id');

        $page = $query->with(['section', 'tenant', 'tags', 'author', 'issue'])->paginate(min($this->perPage($request), 30));
        $saved = $viewer
            ? ArticleBookmark::where('user_id', $viewer->id)->whereIn('article_id', $page->getCollection()->pluck('id'))->pluck('article_id')->all()
            : [];

        return $this->paginated(
            $page,
            fn (Article $article) => $article->toReaderArray() + [
                'excerpt' => $article->summary ?: $article->excerpt(),
                'sourcesCount' => count($article->sources ?? []),
                'isSaved' => in_array($article->id, $saved, true),
            ],
            ['sort' => $sort],
            ['facets' => $this->facets($request)]
        );
    }

    // The question is answered from the articles that best match it (at most eight), and cites them.
    public function ask(RepositoryAskRequest $request)
    {
        $user = $request->user();
        $language = $this->language($request);
        $question = trim($request->input('question'));

        $terms = $this->terms($question);
        $query = Article::listedFor($user)->with(['author', 'tenant']);
        $language === 'all' || $query->where('language', $language);
        if ($terms) {
            [$sql, $bindings] = $this->relevance($terms);
            $query->whereRaw("$sql > 0", $bindings)->orderByRaw("$sql desc", $bindings);
        }
        $candidates = $query->orderByDesc('published_at')->limit(8)->get();

        if ($candidates->isEmpty()) {
            return $this->error('ai_no_articles', 422);
        }

        $community = $language === 'all' ? Community::current($request) : $language;
        $input = [
            'title' => $question,
            'body' => mb_substr($candidates->map(fn (Article $a) => "[{$a->cuid}] {$a->title}\n".($a->summary ?: $a->excerpt(600)))->implode("\n\n"), 0, AiAssistant::MAX_TEXT),
            'language' => Community::current($request),
            'article' => null,
            'community' => $community,
            'source' => Ability::isMemberRole($user->role) ? 'member' : 'admin',
            'candidates' => $candidates,
        ];

        $execute = function (?callable $onText) use ($request, $user, $input) {
            try {
                $answer = AiAssistant::run($user, 'knowledge', $input, $onText, $request->boolean('fresh'));
            } catch (AiException $e) {
                $this->audit($request, 'ai.failed', null, $e->errorCode);
                throw $e;
            }
            $this->audit($request, 'ai.used', $answer['id']);

            return $answer;
        };

        if (AiStream::wanted($request)) {
            return AiStream::response($execute);
        }
        try {
            return $this->item($execute(null));
        } catch (AiException $e) {
            return $this->error($e->errorCode, $e->status);
        }
    }

    // The signed-in reader's saved articles are the repository with `saved=1`; these add and remove one.
    public function save(Request $request, string $cuid)
    {
        $article = Article::listedFor($request->user())->where('cuid', $cuid)->first();
        if (! $article) {
            return $this->error('not_found', 404);
        }

        $bookmark = ArticleBookmark::firstOrCreate(['user_id' => $request->user()->id, 'article_id' => $article->id]);
        if ($bookmark->wasRecentlyCreated) {
            $this->bookmarkAudit($request, 'saved', $cuid);
        }

        return $this->item(['isSaved' => true], 201);
    }

    public function unsave(Request $request, string $cuid)
    {
        $id = Article::where('cuid', $cuid)->value('id');
        if ($id && ArticleBookmark::where('user_id', $request->user()->id)->where('article_id', $id)->delete()) {
            $this->bookmarkAudit($request, 'unsaved', $cuid);
        }

        return $this->item(['isSaved' => false]);
    }

    // Every filter but the specialty, so the specialty counts show what each choice would give.
    private function filtered(Request $request, bool $withSection = true): Builder
    {
        $viewer = $request->user();
        $query = Article::listedFor($viewer);

        $language = $this->language($request);
        $language === 'all' || $query->where('language', $language);

        foreach ($this->terms($request->query('q')) as $term) {
            $pattern = $this->pattern($term);
            $query->where(fn ($q) => $q->where('title', 'regexp', $pattern)->orWhere('summary', 'regexp', $pattern)
                ->orWhere('author_name', 'regexp', $pattern)->orWhere('body', 'regexp', $pattern)
                ->orWhereHas('tags', fn ($t) => $t->where('name_ar', 'regexp', $pattern)->orWhere('name_en', 'regexp', $pattern)));
        }
        if ($author = trim((string) $request->query('author', ''))) {
            $query->where('author_name', 'like', "%{$author}%");
        }
        if ($withSection && ($sectionId = $request->query('sectionId'))) {
            $query->whereHas('section', fn ($q) => $q->where('cuid', $sectionId));
        }
        if (in_array($kind = $request->query('kind'), Article::KINDS, true)) {
            $query->where('kind', $kind);
        }
        if (in_array($badge = $request->query('badge'), Article::EDITORIAL_BADGES, true)) {
            $query->where('editorial_badge', $badge);
        }
        // Access: `open` is for everyone, `registered` for signed-in members (listed only once signed in).
        if (in_array($access = $request->query('access'), ['open', 'registered'], true)) {
            $query->where('access_level', $access);
        }
        if ($from = $this->date($request->query('from'))) {
            $query->where('published_at', '>=', $from);
        }
        if ($to = $this->date($request->query('to'))) {
            $query->where('published_at', '<', $to->addDay());
        }
        if ($request->boolean('hasSources')) {
            $query->whereNotNull('sources')->whereRaw('json_length(sources) > 0');
        }
        if ($request->query('reliability') === 'high') {
            $query->whereRaw(Article::reliabilityScoreSql().' >= 3');
        }
        if ($request->boolean('saved')) {
            $viewer
                ? $query->whereIn('id', ArticleBookmark::where('user_id', $viewer->id)->select('article_id'))
                : $query->whereRaw('1 = 0');
        }

        return $query;
    }

    // Specialties (the magazine's sections) with how many articles match the other filters.
    private function facets(Request $request): array
    {
        $counts = $this->filtered($request, false)->whereNotNull('section_id')
            ->selectRaw('section_id, count(*) as total')->groupBy('section_id')->pluck('total', 'section_id');

        return [
            'sections' => MagazineSection::whereIn('id', $counts->keys())->orderBy('name_ar')->get()
                ->map(fn (MagazineSection $s) => ['id' => $s->cuid, 'nameAr' => $s->name_ar, 'nameEn' => $s->name_en, 'count' => (int) $counts[$s->id]])
                ->sortByDesc('count')->values(),
        ];
    }

    // Arabic short vowels, shadda, sukun and the tatweel: written or not, a word matches either way.
    private const MARKS = 'ًٌٍَُِّْٰـ';

    // Letters readers write either way: the forms of alif, taa marbuta and haa, alif maqsura and yaa, hamza on waw.
    private const LETTERS = [['ا', 'أ', 'إ', 'آ'], ['ه', 'ة'], ['ي', 'ى', 'ئ'], ['و', 'ؤ']];

    // The words searched for: at most six, two letters or more, without their Arabic marks.
    private function terms(?string $q): array
    {
        $text = preg_replace('/['.self::MARKS.']/u', '', (string) $q);
        $words = preg_split('/[\s\p{P}\p{S}]+/u', trim($text), -1, PREG_SPLIT_NO_EMPTY);

        return array_slice(array_values(array_unique(array_filter($words, fn ($w) => mb_strlen($w) >= 2))), 0, 6);
    }

    // A REGEXP that finds the word with or without Arabic marks and whichever form of the letters above is written,
    // e.g. «التعلم» also finds «التعلّم», and «مدرسه» finds «مدرسة».
    private function pattern(string $term): string
    {
        $pattern = '';
        foreach (mb_str_split($term) as $char) {
            $group = collect(self::LETTERS)->first(fn ($letters) => in_array($char, $letters, true));
            $pattern .= ($group ? '['.implode('', $group).']' : preg_quote($char)).'['.self::MARKS.']*';
        }

        return $pattern;
    }

    // A word in the title counts 5, in the summary or the author 3, in the text 1.
    private function relevance(array $terms): array
    {
        $parts = [];
        $bindings = [];
        foreach ($terms as $term) {
            $parts[] = '(case when title regexp ? then 5 else 0 end + case when summary regexp ? then 3 else 0 end'
                .' + case when author_name regexp ? then 3 else 0 end + case when body regexp ? then 1 else 0 end)';
            array_push($bindings, ...array_fill(0, 4, $this->pattern($term)));
        }

        return ['('.implode(' + ', $parts).')', $bindings];
    }

    // The repository opens on the community's own language; `language=all` shows both.
    private function language(Request $request): string
    {
        $language = $request->input('language', $request->query('language'));

        return in_array($language, self::LANGUAGES, true) ? $language : Community::current($request);
    }

    private function date(?string $value): ?Carbon
    {
        return $value && preg_match('/^\d{4}-\d{2}-\d{2}$/', $value) ? Carbon::parse($value)->startOfDay() : null;
    }

    // Like the AI Center's own audit rows: who and which run, never the question.
    private function audit(Request $request, string $action, ?string $usageId, ?string $error = null): void
    {
        Audit::log($request, [
            'action' => $action,
            'actor' => $request->user(),
            'entity_type' => 'ai',
            'entity_id' => $usageId,
            'metadata' => array_filter(['task' => 'knowledge', 'usage' => $usageId, 'error' => $error]),
        ]);
    }

    private function bookmarkAudit(Request $request, string $what, string $cuid): void
    {
        Audit::log($request, [
            'action' => "bookmark.$what",
            'actor' => $request->user(),
            'entity_type' => 'article',
            'entity_id' => $cuid,
        ]);
    }
}
