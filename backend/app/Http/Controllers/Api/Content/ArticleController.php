<?php

namespace App\Http\Controllers\Api\Content;

use App\Ai\AiException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Content\ApproveFormRequest;
use App\Http\Requests\Content\ArticleFormRequest;
use App\Http\Requests\Content\ComplianceFormRequest;
use App\Http\Requests\Content\PublishFormRequest;
use App\Http\Requests\Content\ReasonFormRequest;
use App\Models\Article;
use App\Models\ArticleVersion;
use App\Models\AuditLog;
use App\Models\MagazineSection;
use App\Notifications\ReviewAlert;
use App\Support\ArticleTranslation;
use App\Support\Audit;
use App\Support\Community;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ArticleController extends Controller
{
    private const AUDIT_NAMES = [
        'submit' => 'submitted',
        'approve' => 'approved',
        'revise' => 'revision_requested',
        'reject' => 'rejected',
        'publish' => 'published',
        'withdraw' => 'withdrawn',
        'restore' => 'restored',
    ];

    public function index(Request $request)
    {
        $query = Article::with(['section', 'issue', 'tenant', 'tags', 'reviewer', 'policyChecker', 'translatedFrom', 'translation'])
            ->withCount(['reports as open_reports_count' => fn ($q) => $q->where('status', 'open')]);
        Community::scope($query, $request, 'language');

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(fn ($q) => $q->where('title', 'like', "%{$search}%")->orWhere('author_name', 'like', "%{$search}%"));
        }

        $statuses = array_intersect(explode(',', (string) $request->query('status', '')), Article::STATUSES);
        if ($statuses) {
            $query->whereIn('status', $statuses);
        }
        if (in_array($kind = $request->query('kind'), Article::KINDS, true)) {
            $query->where('kind', $kind);
        }
        if (in_array($classification = $request->query('classification'), Article::CLASSIFICATIONS, true)) {
            $query->where('classification', $classification);
        }
        if (in_array($accessLevel = $request->query('accessLevel'), Article::ACCESS_LEVELS, true)) {
            $query->where('access_level', $accessLevel);
        }
        if (in_array($badge = $request->query('editorialBadge'), Article::EDITORIAL_BADGES, true)) {
            $query->where('editorial_badge', $badge);
        }
        if ($sectionId = $request->query('sectionId')) {
            $query->whereHas('section', fn ($q) => $q->where('cuid', $sectionId));
        }
        if (in_array($axis = $request->query('axis'), MagazineSection::AXES, true)) {
            $query->whereHas('section', fn ($q) => $q->where('axis', $axis));
        }
        if ($issueId = $request->query('issueId')) {
            $query->whereHas('issue', fn ($q) => $q->where('cuid', $issueId));
        }

        return $this->paginated(
            $query->orderByDesc('updated_at')->paginate($this->perPage($request)),
            fn (Article $article) => $article->toPublicArray()
        );
    }

    public function show(Article $article)
    {
        $article->load(['section', 'issue', 'tenant', 'tags', 'reviewer', 'policyChecker', 'versions.editor']);

        return $this->item($article->toPublicArray(true) + [
            'versions' => $article->versions->map(fn (ArticleVersion $version) => $version->toPublicArray())->values(),
        ]);
    }

    public function store(ArticleFormRequest $request)
    {
        $article = DB::transaction(function () use ($request) {
            $article = Article::create($request->fields() + ['status' => 'draft', 'author_id' => null]);
            $article->tags()->sync($request->tagIds());
            $article->saveVersion($request->user());

            return $article;
        });

        $this->audit($request, 'created', $article, [
            'kind' => $article->kind,
            'classification' => $article->classification,
            'accessLevel' => $article->access_level,
        ]);

        return $this->item($article->fresh(['section', 'issue', 'tenant', 'tags'])->toPublicArray(true), 201);
    }

    // Any edit to the title or body is saved as a new version (PUB-06).
    public function update(ArticleFormRequest $request, Article $article)
    {
        if (! $article->isEditable()) {
            return $this->error('article_locked', 409);
        }

        $policyChanged = DB::transaction(function () use ($request, $article) {
            $article->fill($request->fields());
            $textChanged = $article->isDirty(['title', 'body']);
            // A changed text needs a fresh compliance check before it can be approved again.
            if ($textChanged) {
                $article->fill(['compliance_result' => null, 'compliance_checks' => null, 'compliance_checked_at' => null]);
                if ($article->status === 'approved') {
                    $article->status = 'in_review';
                }
            }
            $policyChanged = $article->resetPolicyIfChanged();
            $article->save();
            $article->tags()->sync($request->tagIds());
            if ($textChanged) {
                $article->saveVersion($request->user());
            }

            return $policyChanged;
        });

        $this->audit($request, 'updated', $article, array_filter(['status' => $article->status, 'policyChanged' => $policyChanged]));

        return $this->item($article->fresh(['section', 'issue', 'tenant', 'tags'])->toPublicArray(true));
    }

    // Only drafts and articles sent back or rejected can be deleted; anything that went further stays on record.
    public function destroy(Request $request, Article $article)
    {
        if (! $article->isDeletable()) {
            return $this->error('article_locked', 409);
        }

        $article->delete();
        $this->audit($request, 'deleted', $article);

        return $this->ok();
    }

    // Records the result of the ten compliance items (§4). The checks are the evidence record (CMP-05).
    public function compliance(ComplianceFormRequest $request, Article $article)
    {
        if (! $article->isEditable()) {
            return $this->error('article_locked', 409);
        }

        $checks = $request->checks();
        $result = Article::complianceResultFor($checks);
        $updates = ['compliance_checks' => $checks, 'compliance_result' => $result, 'compliance_checked_at' => now()];

        // A warning sends the article to human review (CMP-04); an approved article that no longer
        // passes goes back to review so it cannot be published (CMP-03).
        if ($result !== 'compliant' && in_array($article->status, ['draft', 'revision_required', 'approved'], true)) {
            $updates['status'] = 'in_review';
        }

        $article->update($updates);
        $this->audit($request, 'compliance_checked', $article, ['result' => $result, 'checks' => $checks]);

        return $this->item($article->fresh(['section', 'issue', 'tenant', 'tags'])->toPublicArray());
    }

    // The other editors are told in the dashboard bell.
    public function submit(Request $request, Article $article)
    {
        $response = $this->transition($request, $article, 'submit');
        if ($response->isSuccessful()) {
            ReviewAlert::toEditors('article_submitted', ['title' => $article->title, 'articleId' => $article->cuid], $article->language, $request->user());
        }

        return $response;
    }

    // Approval needs a compliance check that did not fail, if one was run (CMP-03; running it is optional since
    // 2026-12-16), declarations that allow publishing (no pending consent, children only with their guardian's
    // consent, permission for licensed material, a named sponsor) and the editor's confirmation of every checklist
    // item the article needs (editorial and media policy, 2026-12-13).
    public function approve(ApproveFormRequest $request, Article $article)
    {
        $checks = $request->policyChecks();
        if ($article->canDo('approve')) {
            if ($article->compliance_result === 'non_compliant') {
                return $this->error('compliance_failed', 409);
            }
            if ($blocker = $article->policyBlocker()) {
                return $this->error($blocker, 409);
            }
            if (array_diff($article->requiredPolicyItems(), $checks)) {
                return $this->error('policy_checklist_incomplete', 422);
            }
        }

        $confirmed = array_values(array_intersect($checks, $article->requiredPolicyItems()));

        return $this->transition($request, $article, 'approve', [
            'review_note' => null,
            'policy_checks' => $confirmed,
            'policy_checked_by' => $request->user()->id,
            'policy_checked_at' => now(),
        ], ['policyChecks' => $confirmed]);
    }

    // Sends the article back to its author with what to change; they edit it and submit it again.
    public function revise(ReasonFormRequest $request, Article $article)
    {
        return $this->transition($request, $article, 'revise', ['review_note' => $request->reason()]);
    }

    // A final decision: the article stays on record as it is and cannot be sent again.
    public function reject(ReasonFormRequest $request, Article $article)
    {
        return $this->transition($request, $article, 'reject', ['review_note' => $request->reason()]);
    }

    // The first publication date stays; publishing again after a withdrawal sets the last update date and
    // adds the editor's note, if any, to the corrections readers see.
    // An article published straight from review, or approved before the checklist existed, is confirmed here,
    // with the same checks as an approval.
    public function publish(PublishFormRequest $request, Article $article)
    {
        $policy = $article->status === 'in_review' ? ['review_note' => null] : [];
        if ($article->canDo('publish')) {
            if ($article->compliance_result === 'non_compliant') {
                return $this->error('compliance_failed', 409);
            }
            if ($blocker = $article->policyBlocker()) {
                return $this->error($blocker, 409);
            }
            if (! $article->policyConfirmed()) {
                if (array_diff($article->requiredPolicyItems(), $request->policyChecks())) {
                    return $this->error('policy_checklist_incomplete', 422);
                }
                $policy += [
                    'policy_checks' => array_values(array_intersect($request->policyChecks(), $article->requiredPolicyItems())),
                    'policy_checked_by' => $request->user()->id,
                    'policy_checked_at' => now(),
                ];
            }
        }
        $policyAudit = isset($policy['policy_checks']) ? ['policyChecks' => $policy['policy_checks']] : [];

        if (! $article->published_at) {
            return $this->transition($request, $article, 'publish', ['published_at' => now()] + $policy, $policyAudit);
        }

        $corrections = $article->corrections ?? [];
        if ($note = $request->note()) {
            $corrections = array_slice([...$corrections, ['note' => $note, 'at' => now()->toIso8601String()]], -Article::MAX_CORRECTIONS);
        }

        return $this->transition($request, $article, 'publish', ['revised_at' => now(), 'corrections' => $corrections ?: null] + $policy, ['updateNote' => $note] + $policyAudit);
    }

    // The multilingual assistant: a draft of this published article in the other community, translated by AI, for
    // that community's editors to review (App\Support\ArticleTranslation). Staff limited to one community cannot
    // reach the copy, so they cannot make one.
    public function translate(Request $request, Article $article)
    {
        if ($request->user()->community !== null) {
            return $this->error('translation_other_community', 403);
        }
        if ($refusal = ArticleTranslation::refusal($article)) {
            return $this->error(...$refusal);
        }

        try {
            $copy = ArticleTranslation::create($request, $request->user(), $article, 'admin');
        } catch (AiException $e) {
            ArticleTranslation::auditFailure($request, $request->user(), $article, $e->errorCode);

            return $this->error($e->errorCode, $e->status);
        }

        return $this->item($copy->fresh(['section', 'issue', 'tenant', 'tags', 'translatedFrom'])->toPublicArray(true), 201);
    }

    // Withdrawal after publication (GOV-02) keeps the article and its reason on record.
    public function withdraw(ReasonFormRequest $request, Article $article)
    {
        return $this->transition($request, $article, 'withdraw', [
            'withdrawn_at' => now(),
            'withdrawal_reason' => $request->reason(),
        ]);
    }

    // A restored article goes back through review rather than straight to publication (PUB-01).
    public function restore(Request $request, Article $article)
    {
        return $this->transition($request, $article, 'restore', [
            'withdrawn_at' => null,
            'compliance_result' => null,
            'compliance_checks' => null,
            'compliance_checked_at' => null,
            'policy_checks' => null,
            'policy_checked_by' => null,
            'policy_checked_at' => null,
        ]);
    }

    // The editorial record of one article (who wrote, edited, checked, reviewed, approved and published it, and
    // when): its audit rows and those of its review forms, newest first. Read-only, like the audit log itself.
    public function history(Request $request, Article $article)
    {
        $reviewIds = $article->reviews()->pluck('cuid');
        $query = EditorialLogController::editorial(AuditLog::with('actor:id,cuid,name_ar,name_en'), [$article->cuid], $reviewIds)
            ->orderByDesc('created_at')->orderByDesc('id');

        return $this->paginated($query->paginate($this->perPage($request)), fn (AuditLog $log) => EditorialLogController::row($log));
    }

    private function transition(Request $request, Article $article, string $action, array $extra = [], array $audit = [])
    {
        if (! $article->canDo($action)) {
            return $this->error('invalid_article_transition', 409);
        }

        $from = $article->status;
        $reviewer = $action === 'submit' ? [] : ['reviewed_by' => $request->user()->id];
        $article->update(['status' => Article::TRANSITIONS[$action][1]] + $reviewer + $extra);

        $this->audit($request, self::AUDIT_NAMES[$action], $article, array_filter([
            'from' => $from,
            'to' => $article->status,
            'reason' => $extra['review_note'] ?? $extra['withdrawal_reason'] ?? null,
        ] + $audit));

        return $this->item($article->fresh(['section', 'issue', 'tenant', 'tags', 'reviewer'])->toPublicArray());
    }

    private function audit(Request $request, string $what, Article $article, array $metadata = []): void
    {
        Audit::log($request, [
            'action' => "article.$what",
            'actor' => $request->user(),
            'entity_type' => 'article',
            'entity_id' => $article->cuid,
            'metadata' => ['title' => $article->title] + $metadata,
        ]);
    }
}
