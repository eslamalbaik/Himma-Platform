<?php

namespace App\Models;

use App\Models\Concerns\HasCuid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

// The review form of one article (قسم 1-7 of نموذج مراجعة المقال). Private: only the editor (`manage,content`) and the
// reviewer it was assigned to can open it. The decision is the reviewer's recommendation; the editor still approves
// or rejects the article itself (ArticleController).
class ArticleReview extends Model
{
    use HasCuid;

    public const STATUSES = ['open', 'submitted'];

    // Section 2: does the author's / client's verification badge and the article's classification fit?
    public const BADGE_CHECKS = ['confirmed', 'mismatch', 'not_applicable'];

    public const CLASSIFICATION_CHECKS = ['confirmed', 'mismatch'];

    // Section 3: editorial criteria, each scored 1 to 5.
    public const CRITERIA = ['originality', 'depth', 'structure', 'language', 'relevance', 'value'];

    // Section 4: sources and references.
    public const SOURCE_ITEMS = ['sources_listed', 'sources_reliable', 'links_working', 'citations_accurate', 'quotes_attributed'];

    public const SOURCE_VALUES = ['pass', 'warn', 'fail', 'na'];

    // Section 6.
    public const DECISIONS = ['approve', 'revise', 'reject'];

    protected $fillable = [
        'article_id', 'reviewer_id', 'assigned_by', 'status', 'badge_check', 'classification_check', 'suggested_classification',
        'criteria', 'source_checks', 'score', 'notes', 'decision', 'submitted_at',
    ];

    protected function casts(): array
    {
        return [
            'criteria' => 'array',
            'source_checks' => 'array',
            'score' => 'float',
            'submitted_at' => 'datetime',
        ];
    }

    public static function scoreFor(array $criteria): float
    {
        return round(array_sum($criteria) / max(count($criteria), 1), 2);
    }

    public function isOpen(): bool
    {
        return $this->status === 'open';
    }

    public function article(): BelongsTo
    {
        return $this->belongsTo(Article::class);
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewer_id');
    }

    public function assigner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_by');
    }

    // One row of a list: who reviews what, and where the form stands.
    public function toListArray(): array
    {
        return [
            'id' => $this->cuid,
            'articleId' => $this->article?->cuid,
            'articleTitle' => $this->article?->title,
            'articleStatus' => $this->article?->status,
            'authorName' => $this->article?->author_name,
            'status' => $this->status,
            'decision' => $this->decision,
            'score' => $this->score,
            'reviewerId' => $this->reviewer?->cuid,
            'reviewerNameAr' => $this->reviewer?->name_ar,
            'reviewerNameEn' => $this->reviewer?->name_en,
            'submittedAt' => optional($this->submitted_at)->toIso8601String(),
            'createdAt' => optional($this->created_at)->toIso8601String(),
        ];
    }

    // The whole form: the reviewer's answers and what the form shows about the article and its author.
    public function toFormArray(): array
    {
        $article = $this->article;

        return $this->toListArray() + [
            'badgeCheck' => $this->badge_check,
            'classificationCheck' => $this->classification_check,
            'suggestedClassification' => $this->suggested_classification,
            'criteria' => $this->criteria,
            'sourceChecks' => $this->source_checks,
            'notes' => $this->notes,
            'assignedByNameAr' => $this->assigner?->name_ar,
            'assignedByNameEn' => $this->assigner?->name_en,
            'article' => $article->toPublicArray(true) + [
                'authorVerified' => (bool) $article->author?->verified_at,
                'authorHasAccount' => $article->author_id !== null,
                'tenantVerified' => (bool) $article->tenant?->verified_at,
                'wordCount' => count(preg_split('/\s+/u', trim(strip_tags((string) $article->body)), -1, PREG_SPLIT_NO_EMPTY)),
            ],
        ];
    }
}
