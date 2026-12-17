<?php

namespace App\Http\Controllers\Api\Ai;

use App\Ai\AiAssistant;
use App\Ai\AiException;
use App\Ai\AiStream;
use App\Http\Controllers\Controller;
use App\Http\Requests\Ai\AiRunRequest;
use App\Models\AiUsage;
use App\Models\Article;
use App\Support\Audit;
use App\Support\Community;
use Illuminate\Http\Request;

// The AI Center (`/admin/ai-agent`) and the writer's assistant in `/write` (`/api/me/ai/*`). Staff work on the
// request's community; a member only on their own community and their own stories (404 for anyone else's).
class AiCenterController extends Controller
{
    public function status()
    {
        return $this->item(AiAssistant::status());
    }

    public function run(AiRunRequest $request)
    {
        $member = $request->is('api/me/*');
        $user = $request->user();
        $community = $member ? Community::ofMember($user) : Community::current($request);
        $task = $request->input('task');

        $article = null;
        if ($request->filled('articleId')) {
            $query = Article::where('cuid', $request->input('articleId'));
            $member ? $query->where('author_id', $user->id) : $query->where('language', $community);
            if (! $article = $query->first()) {
                return $this->error('not_found', 404);
            }
        }

        $input = [
            'title' => (string) ($request->filled('body') ? $request->input('title') : $article?->title),
            'body' => mb_substr(AiAssistant::plain($request->filled('body') ? $request->input('body') : $article?->body), 0, AiAssistant::MAX_TEXT),
            'language' => $article?->language ?? $community,
            'article' => $article,
            'community' => $community,
            'source' => $member ? 'member' : 'admin',
        ];

        if ($task === 'issue_draft') {
            $input['candidates'] = AiAssistant::issueArticles($community);
            if ($input['candidates']->isEmpty()) {
                return $this->error('ai_no_articles', 422);
            }
        } elseif ($input['body'] === '') {
            return $this->error('ai_text_required', 422);
        }

        // `fresh`: ask the model again rather than reuse the answer to the same request.
        $execute = function (?callable $onText) use ($request, $user, $task, $input, $article) {
            try {
                $answer = AiAssistant::run($user, $task, $input, $onText, $request->boolean('fresh'));
            } catch (AiException $e) {
                $this->audit($request, $task, $article, null, $e->errorCode);
                throw $e;
            }
            $this->audit($request, $task, $article, $answer['id']);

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

    // The AI usage report (`/admin/reports/ai`): every run in the request's community, newest first, with figures.
    public function usage(Request $request)
    {
        $query = Community::scope(AiUsage::query(), $request)->with(['user', 'article']);

        foreach (['task', 'status', 'source'] as $filter) {
            if ($value = $request->query($filter)) {
                $query->where($filter, $value);
            }
        }

        $all = Community::scope(AiUsage::query(), $request);
        $figures = [
            'total' => (clone $all)->count(),
            'today' => (clone $all)->where('created_at', '>=', now()->startOfDay())->count(),
            'failed' => (clone $all)->where('status', 'failed')->count(),
            'members' => (clone $all)->where('source', 'member')->count(),
            'tokens' => (int) (clone $all)->selectRaw('COALESCE(SUM(prompt_tokens + output_tokens), 0) AS t')->value('t'),
            'byTask' => (clone $all)->selectRaw('task, COUNT(*) AS n')->groupBy('task')->pluck('n', 'task'),
        ];

        return $this->paginated(
            $query->orderByDesc('id')->paginate($this->perPage($request)),
            fn (AiUsage $usage) => $usage->toApiArray(),
            ['figures' => $figures]
        );
    }

    public function showUsage(Request $request, string $cuid)
    {
        $usage = Community::scope(AiUsage::query(), $request)->with(['user', 'article'])->where('cuid', $cuid)->first();

        return $usage ? $this->item($usage->toApiArray(true)) : $this->error('not_found', 404);
    }

    // AI-P-02: who used AI, for what and on which article. The text and the answer stay out of the audit log
    // (the answer is in ai_usages).
    private function audit(Request $request, string $task, ?Article $article, ?string $usageId, ?string $error = null): void
    {
        Audit::log($request, [
            'action' => $error ? 'ai.failed' : 'ai.used',
            'actor' => $request->user(),
            'entity_type' => $article ? 'article' : 'ai',
            'entity_id' => $article?->cuid ?? $usageId,
            'metadata' => array_filter(['task' => $task, 'usage' => $usageId, 'error' => $error]),
        ]);
    }
}
