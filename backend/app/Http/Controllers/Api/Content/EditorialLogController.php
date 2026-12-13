<?php

namespace App\Http\Controllers\Api\Content;

use App\Http\Controllers\Controller;
use App\Models\Article;
use App\Models\ArticleReview;
use App\Models\AuditLog;
use App\Support\Community;
use Illuminate\Http\Request;

// The editorial log (editorial and media policy, 2026-12-13): every review, approval, edit, publication and
// withdrawal of the community's articles, from the append-only audit log. Editors (`read,content`) see it without
// the whole audit log, and without addresses or browsers.
class EditorialLogController extends Controller
{
    public function index(Request $request)
    {
        $articles = Community::scope(Article::query(), $request, 'language')->select('cuid');
        $reviews = ArticleReview::whereIn('article_id', Community::scope(Article::query(), $request, 'language')->select('id'))->select('cuid');

        $query = self::editorial(AuditLog::with('actor:id,cuid,name_ar,name_en'), $articles, $reviews);

        $actions = (clone $query)->select('action')->distinct()->orderBy('action')->pluck('action');

        if ($action = $request->query('action')) {
            $query->where('action', $action);
        }
        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(fn ($q) => $q->where('entity_id', 'like', "%{$search}%")
                ->orWhere('actor_email', 'like', "%{$search}%")
                ->orWhere('metadata', 'like', '%'.addcslashes(trim(json_encode($search), '"'), '%_\\').'%'));
        }
        if (($from = $request->query('from')) && strtotime($from) !== false) {
            $query->where('created_at', '>=', $from);
        }
        if (($to = $request->query('to')) && strtotime($to) !== false) {
            // A date alone means the whole of that day.
            $query->where('created_at', '<=', strlen($to) === 10 ? "$to 23:59:59" : $to);
        }

        return $this->paginated(
            $query->orderByDesc('created_at')->orderByDesc('id')->paginate($this->perPage($request)),
            fn (AuditLog $log) => self::row($log),
            extra: ['actions' => $actions]
        );
    }

    // The editorial rows about these articles and review forms: the articles' workflow and edits, their review forms,
    // and AI runs on them (a reader saving an article is not editorial).
    public static function editorial($query, $articleIds, $reviewIds)
    {
        return $query->where(fn ($q) => $q->where('action', 'like', 'article.%')
            ->orWhere('action', 'like', 'article\_review.%')
            ->orWhere('action', 'like', 'ai.%'))
            ->where(fn ($q) => $q->where(fn ($q) => $q->where('entity_type', 'article')->whereIn('entity_id', $articleIds))
                ->orWhere(fn ($q) => $q->where('entity_type', 'article_review')->whereIn('entity_id', $reviewIds)));
    }

    // One row of the log, also used by an article's own history.
    public static function row(AuditLog $log): array
    {
        $metadata = $log->metadata ? json_decode($log->metadata, true) : [];

        return [
            'id' => $log->cuid,
            'action' => $log->action,
            'actorEmail' => $log->actor_email,
            'actorNameAr' => $log->actor?->name_ar,
            'actorNameEn' => $log->actor?->name_en,
            'entityType' => $log->entity_type,
            'articleId' => $log->entity_type === 'article' ? $log->entity_id : ($metadata['article'] ?? null),
            'title' => $metadata['title'] ?? null,
            'metadata' => $metadata,
            'createdAt' => optional($log->created_at)->toIso8601String(),
        ];
    }
}
