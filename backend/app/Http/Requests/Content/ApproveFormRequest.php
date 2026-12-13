<?php

namespace App\Http\Requests\Content;

use App\Http\Requests\ApiRequest;
use App\Models\Article;
use Illuminate\Validation\Rule;

// Approving an article: the editor ticks the publishing checklist of the editorial and media policy (2026-12-13).
// Every item the article needs (Article::requiredPolicyItems) must be ticked; the controller checks that.
class ApproveFormRequest extends ApiRequest
{
    public function rules(): array
    {
        return [
            'policyChecks' => ['nullable', 'array'],
            'policyChecks.*' => [Rule::in(Article::POLICY_ITEMS)],
        ];
    }

    protected function codes(): array
    {
        return [
            'policyChecks' => 'invalid_policy_checks',
            'policyChecks.*' => 'invalid_policy_checks',
        ];
    }

    // Kept in the order of Article::POLICY_ITEMS.
    public function policyChecks(): array
    {
        return array_values(array_intersect(Article::POLICY_ITEMS, $this->input('policyChecks') ?? []));
    }
}
