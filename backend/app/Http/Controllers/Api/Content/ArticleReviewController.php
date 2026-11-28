<?php

namespace App\Http\Controllers\Api\Content;

use App\Http\Controllers\Controller;
use App\Http\Requests\Content\ReviewAssignFormRequest;
use App\Http\Requests\Content\ReviewDraftFormRequest;
use App\Http\Requests\Content\ReviewSubmitFormRequest;
use App\Models\Article;
use App\Models\ArticleReview;
use App\Models\User;
use App\Notifications\ReviewAlert;
use App\Support\Ability;
use App\Support\Audit;
use App\Support\Community;
use Illuminate\Http\Request;

// The article review form. Each form has its own private link (its `cuid`): only the editor (`manage,content`)
// and the reviewer it was assigned to can open it, anyone else gets 404. Only the assigned reviewer fills it in.
class ArticleReviewController extends Controller
{
    private function isEditor(User $user): bool
    {
        return Ability::can($user->role, 'manage', 'content');
    }

    private function canOpen(Request $request, ArticleReview $review): bool
    {
        $user = $request->user();

        return $this->isEditor($user) || $review->reviewer_id === $user->id;
    }

    // Staff who can read content, in the request's community (or of both): who the editor can ask to review.
    private function reviewers(Request $request)
    {
        $community = Community::current($request);

        return User::whereNull('tenant_id')->where('status', 'active')
            ->where(fn ($q) => $q->whereNull('community')->orWhere('community', $community))
            ->orderBy('name_ar')->get()
            ->filter(fn (User $user) => Community::isStaff($user) && Ability::can($user->role, 'read', 'content'));
    }

    public function index(Request $request)
    {
        $user = $request->user();
        $query = ArticleReview::with(['article', 'reviewer'])
            ->whereHas('article', fn ($q) => $q->where('language', Community::current($request)));

        // The editor sees every form; a reviewer only the ones sent to them.
        if (! $this->isEditor($user)) {
            $query->where('reviewer_id', $user->id);
        }
        if (in_array($status = $request->query('status'), ArticleReview::STATUSES, true)) {
            $query->where('status', $status);
        }
        if ($articleId = $request->query('articleId')) {
            $query->whereHas('article', fn ($q) => $q->where('cuid', $articleId));
        }
        if ($search = trim((string) $request->query('search', ''))) {
            $query->whereHas('article', fn ($q) => $q->where('title', 'like', "%{$search}%")->orWhere('author_name', 'like', "%{$search}%"));
        }

        return $this->paginated(
            $query->orderByRaw("status = 'open' desc")->orderByDesc('created_at')->paginate($this->perPage($request)),
            fn (ArticleReview $review) => $review->toListArray()
        );
    }

    public function reviewerOptions(Request $request)
    {
        return response()->json(['data' => $this->reviewers($request)->map(fn (User $user) => [
            'id' => $user->cuid,
            'nameAr' => $user->name_ar,
            'nameEn' => $user->name_en,
            'role' => $user->role,
        ])->values()])->header('Cache-Control', 'no-store');
    }

    public function show(Request $request, ArticleReview $review)
    {
        if (! $this->canOpen($request, $review)) {
            return $this->error('not_found', 404);
        }
        $review->load(['article.section', 'article.issue', 'article.tenant', 'article.tags', 'article.author', 'reviewer', 'assigner']);

        return $this->item($review->toFormArray() + ['canFill' => $review->isOpen() && $review->reviewer_id === $request->user()->id]);
    }

    // The editor sends an article that is in review to a reviewer; the form and its link are created.
    public function store(ReviewAssignFormRequest $request, Article $article)
    {
        if ($article->status !== 'in_review') {
            return $this->error('article_not_in_review', 409);
        }
        if ($article->reviews()->where('status', 'open')->exists()) {
            return $this->error('review_already_open', 409);
        }
        $reviewer = $this->reviewers($request)->firstWhere('cuid', $request->input('reviewerId'));
        if (! $reviewer) {
            return $this->error('invalid_reviewer', 422);
        }

        $review = $article->reviews()->create(['reviewer_id' => $reviewer->id, 'assigned_by' => $request->user()->id, 'status' => 'open']);
        $this->audit($request, 'assigned', $review, ['reviewer' => $reviewer->cuid]);

        if ($reviewer->id !== $request->user()->id) {
            $reviewer->notify(new ReviewAlert('review_assigned', ['title' => $article->title, 'reviewId' => $review->cuid]));
        }

        return $this->item($review->load(['article', 'reviewer'])->toListArray(), 201);
    }

    // Saves the answers so far; nothing is required until the form is submitted.
    public function update(ReviewDraftFormRequest $request, ArticleReview $review)
    {
        if ($denied = $this->denyFilling($request, $review)) {
            return $denied;
        }

        $review->update($request->fields());
        $this->audit($request, 'saved', $review);

        return $this->item($this->fresh($review)->toFormArray() + ['canFill' => true]);
    }

    // The completed form: it is locked and the editors are told.
    public function submit(ReviewSubmitFormRequest $request, ArticleReview $review)
    {
        if ($denied = $this->denyFilling($request, $review)) {
            return $denied;
        }
        if ($review->article->status !== 'in_review') {
            return $this->error('article_not_in_review', 409);
        }

        $fields = $request->fields();
        $review->update($fields + [
            'status' => 'submitted',
            'score' => ArticleReview::scoreFor($fields['criteria']),
            'submitted_at' => now(),
        ]);
        $this->audit($request, 'submitted', $review, ['decision' => $review->decision, 'score' => $review->score]);

        $alert = new ReviewAlert('review_submitted', ['title' => $review->article->title, 'reviewId' => $review->cuid, 'decision' => $review->decision]);
        User::whereNull('tenant_id')->where('status', 'active')->whereKeyNot($request->user()->id)->get()
            ->filter(fn (User $user) => Ability::can($user->role, 'manage', 'content') && Community::canMeet($user, $review->article->language))
            ->each(fn (User $user) => $user->notify($alert));

        return $this->item($this->fresh($review)->toFormArray() + ['canFill' => false]);
    }

    // An open form can be taken back (to ask someone else); a submitted one stays on record.
    public function destroy(Request $request, ArticleReview $review)
    {
        if (! $review->isOpen()) {
            return $this->error('review_locked', 409);
        }

        $review->delete();
        $this->audit($request, 'cancelled', $review);

        return $this->ok();
    }

    // Only the assigned reviewer writes, and only while the form is open. The editor can read it (404 for others).
    private function denyFilling(Request $request, ArticleReview $review)
    {
        if (! $this->canOpen($request, $review)) {
            return $this->error('not_found', 404);
        }
        if ($review->reviewer_id !== $request->user()->id) {
            return $this->error('forbidden', 403);
        }
        if (! $review->isOpen()) {
            return $this->error('review_locked', 409);
        }

        return null;
    }

    private function fresh(ArticleReview $review): ArticleReview
    {
        return $review->fresh(['article.section', 'article.issue', 'article.tenant', 'article.tags', 'article.author', 'reviewer', 'assigner']);
    }

    // The audit rows name the form and the article, never the reviewer's notes.
    private function audit(Request $request, string $what, ArticleReview $review, array $metadata = []): void
    {
        Audit::log($request, [
            'action' => "article_review.$what",
            'actor' => $request->user(),
            'entity_type' => 'article_review',
            'entity_id' => $review->cuid,
            'metadata' => ['article' => $review->article?->cuid, 'title' => $review->article?->title] + $metadata,
        ]);
    }
}
