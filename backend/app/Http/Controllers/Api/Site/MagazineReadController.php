<?php

namespace App\Http\Controllers\Api\Site;

use App\Http\Controllers\Controller;
use App\Http\Requests\Site\IssueCommentRequest;
use App\Models\Article;
use App\Models\Comment;
use App\Models\Issue;
use App\Support\Audit;
use App\Support\Community;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

// The magazine on the public site: the published issues (`/magazine`) and one issue with its articles, which
// the page turns into a flipbook (`/magazine/{number}`). Public stories only, no sign-in needed. Each language
// community has its own issues, numbered separately. Opening an issue counts a view (and a visitor once);
// signed-in readers comment on it (moderated) and download its PDF.
class MagazineReadController extends Controller
{
    public function index(Request $request)
    {
        $issues = Issue::where('status', 'published')->where('community', Community::current($request))
            ->withCount(['articles' => fn ($q) => $q->readable(), 'comments as approved_comments_count' => fn ($q) => $q->where('status', 'approved')])
            ->orderByDesc('number')->get();

        return response()->json(['data' => $issues->map(fn (Issue $issue) => $issue->toReaderArray())->values()]);
    }

    public function show(Request $request, int $number)
    {
        $issue = $this->published($request, $number);

        if (! $issue) {
            return $this->error('not_found', 404);
        }

        $issue->recordVisit($this->visitor($request));
        $issue->loadCount(['comments as approved_comments_count' => fn ($q) => $q->where('status', 'approved')]);

        $articles = Article::readable()->where('issue_id', $issue->id)
            ->with(['section', 'author', 'tenant', 'tags', 'issue'])
            ->orderBy('published_at')->orderBy('id')->get();

        return $this->item($issue->toReaderArray() + [
            'canDownload' => $issue->pdf_path !== null && $request->user() !== null,
            'articles' => $articles->map(fn (Article $article) => $article->toReaderArray() + [
                'excerpt' => $article->excerpt(),
                'pullQuote' => $article->pullQuote(),
            ])->values(),
        ]);
    }

    // The approved comments, newest first.
    public function comments(Request $request, int $number)
    {
        $issue = $this->published($request, $number);

        if (! $issue) {
            return $this->error('not_found', 404);
        }

        return $this->paginated(
            $issue->comments()->with('user')->where('status', 'approved')->orderByDesc('id')->paginate($this->perPage($request)),
            fn (Comment $comment) => $comment->toReaderArray()
        );
    }

    // A signed-in reader's comment waits for moderation (Content → Comments) like a comment on an article.
    public function storeComment(IssueCommentRequest $request, int $number)
    {
        $issue = $this->published($request, $number);

        if (! $issue) {
            return $this->error('not_found', 404);
        }

        $user = $request->user();
        $comment = $issue->comments()->create([
            'user_id' => $user->id,
            'author_name' => ($user->community === 'en' ? $user->name_en : $user->name_ar) ?: ($user->name_ar ?: $user->name_en),
            'author_email' => $user->email,
            'body' => trim($request->input('body')),
            'status' => 'pending',
        ]);

        Audit::log($request, [
            'action' => 'comment.created',
            'actor' => $user,
            'entity_type' => 'comment',
            'entity_id' => $comment->cuid,
            'metadata' => ['issueNumber' => $issue->number, 'community' => $issue->community],
        ]);

        return $this->item(['id' => $comment->cuid, 'status' => $comment->status], 201);
    }

    // The issue's PDF, for signed-in readers only (the `auth.api` guard on the route).
    public function pdf(Request $request, int $number)
    {
        $issue = $this->published($request, $number);

        if (! $issue || ! $issue->pdf_path || ! Storage::disk('local')->exists($issue->pdf_path)) {
            return $this->error('not_found', 404);
        }

        $issue->increment('downloads');

        return Storage::disk('local')->download($issue->pdf_path, $issue->pdf_name ?: "issue-{$issue->number}.pdf", [
            'Content-Type' => 'application/pdf',
            'Cache-Control' => 'private, no-store',
        ]);
    }

    private function published(Request $request, int $number): ?Issue
    {
        return Issue::where('status', 'published')->where('community', Community::current($request))->where('number', $number)->first();
    }

    // A signed-in user is themselves; a guest is a hash of their address and browser, never the raw address.
    private function visitor(Request $request): string
    {
        return $request->user()
            ? 'u:'.$request->user()->id
            : hash('sha256', $request->ip().'|'.$request->userAgent().'|'.config('app.key'));
    }
}
