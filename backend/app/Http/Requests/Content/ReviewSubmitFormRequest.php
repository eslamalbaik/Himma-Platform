<?php

namespace App\Http\Requests\Content;

use App\Models\Article;
use App\Models\ArticleReview;
use Illuminate\Validation\Rule;

// The completed form: every part is answered. A decision to revise or reject needs the reviewer's notes, and a
// classification that does not fit needs the one the reviewer suggests.
class ReviewSubmitFormRequest extends ReviewDraftFormRequest
{
    public function rules(): array
    {
        $rules = parent::rules();
        $rules['badgeCheck'] = ['required', Rule::in(ArticleReview::BADGE_CHECKS)];
        $rules['classificationCheck'] = ['required', Rule::in(ArticleReview::CLASSIFICATION_CHECKS)];
        $rules['suggestedClassification'] = [
            Rule::requiredIf(fn () => $this->input('classificationCheck') === 'mismatch'),
            'nullable',
            Rule::in(Article::CLASSIFICATIONS),
        ];
        $rules['criteria'] = ['required', 'array'];
        $rules['sourceChecks'] = ['required', 'array'];
        foreach (ArticleReview::CRITERIA as $item) {
            $rules["criteria.$item"] = ['required', 'integer', 'between:1,5'];
        }
        foreach (ArticleReview::SOURCE_ITEMS as $item) {
            $rules["sourceChecks.$item"] = ['required', Rule::in(ArticleReview::SOURCE_VALUES)];
        }
        $rules['notes'] = [
            Rule::requiredIf(fn () => in_array($this->input('decision'), ['revise', 'reject'], true)),
            'nullable', 'string', 'max:5000',
        ];
        $rules['decision'] = ['required', Rule::in(ArticleReview::DECISIONS)];

        return $rules;
    }

    protected function codes(): array
    {
        return parent::codes() + ['notes.required_if' => 'review_notes_required', 'notes.required' => 'review_notes_required'];
    }
}
