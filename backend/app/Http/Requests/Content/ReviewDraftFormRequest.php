<?php

namespace App\Http\Requests\Content;

use App\Http\Requests\ApiRequest;
use App\Models\Article;
use App\Models\ArticleReview;
use Illuminate\Validation\Rule;

// The reviewer's answers saved as a draft: every part is optional, but what is sent must be valid.
class ReviewDraftFormRequest extends ApiRequest
{
    public function rules(): array
    {
        $rules = [
            'badgeCheck' => ['nullable', Rule::in(ArticleReview::BADGE_CHECKS)],
            'classificationCheck' => ['nullable', Rule::in(ArticleReview::CLASSIFICATION_CHECKS)],
            'suggestedClassification' => ['nullable', Rule::in(Article::CLASSIFICATIONS)],
            'criteria' => ['nullable', 'array'],
            'sourceChecks' => ['nullable', 'array'],
            'notes' => ['nullable', 'string', 'max:5000'],
            'decision' => ['nullable', Rule::in(ArticleReview::DECISIONS)],
        ];
        foreach (ArticleReview::CRITERIA as $item) {
            $rules["criteria.$item"] = ['nullable', 'integer', 'between:1,5'];
        }
        foreach (ArticleReview::SOURCE_ITEMS as $item) {
            $rules["sourceChecks.$item"] = ['nullable', Rule::in(ArticleReview::SOURCE_VALUES)];
        }

        return $rules;
    }

    protected function codes(): array
    {
        $codes = [
            'badgeCheck' => 'invalid_review_badge',
            'classificationCheck' => 'invalid_review_classification',
            'suggestedClassification' => 'invalid_review_classification',
            'criteria' => 'invalid_review_criteria',
            'sourceChecks' => 'invalid_review_sources',
            'notes' => 'invalid_review_notes',
            'decision' => 'invalid_review_decision',
        ];
        foreach (ArticleReview::CRITERIA as $item) {
            $codes["criteria.$item"] = 'invalid_review_criteria';
        }
        foreach (ArticleReview::SOURCE_ITEMS as $item) {
            $codes["sourceChecks.$item"] = 'invalid_review_sources';
        }

        return $codes;
    }

    // Only the known items, so nothing else can be stored in the JSON columns.
    public function criteria(): ?array
    {
        return $this->picked('criteria', ArticleReview::CRITERIA, fn ($value) => (int) $value);
    }

    public function sourceChecks(): ?array
    {
        return $this->picked('sourceChecks', ArticleReview::SOURCE_ITEMS, fn ($value) => $value);
    }

    private function picked(string $key, array $items, callable $cast): ?array
    {
        $values = collect($items)
            ->filter(fn ($item) => $this->filled("$key.$item"))
            ->mapWithKeys(fn ($item) => [$item => $cast($this->input("$key.$item"))])
            ->all();

        return $values ?: null;
    }

    public function fields(): array
    {
        return [
            'badge_check' => $this->input('badgeCheck') ?: null,
            'classification_check' => $this->input('classificationCheck') ?: null,
            'suggested_classification' => $this->input('classificationCheck') === 'mismatch' ? ($this->input('suggestedClassification') ?: null) : null,
            'criteria' => $this->criteria(),
            'source_checks' => $this->sourceChecks(),
            'notes' => filled($this->input('notes')) ? trim($this->input('notes')) : null,
            'decision' => $this->input('decision') ?: null,
        ];
    }
}
