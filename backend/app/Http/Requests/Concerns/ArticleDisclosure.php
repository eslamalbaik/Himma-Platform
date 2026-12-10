<?php

namespace App\Http\Requests\Concerns;

use App\Models\Article;
use Illuminate\Validation\Rule;

// What the writer declares about the text (governance document 2.0, §6 and §7): its nature (opinion, news,
// information, analysis) and what AI tools were used for. Shared by the dashboard's article form and the
// member's story editor.
trait ArticleDisclosure
{
    protected function disclosureRules(): array
    {
        return [
            'nature' => ['nullable', Rule::in(Article::NATURES)],
            'aiUse' => ['nullable', 'array'],
            'aiUse.*' => [Rule::in(Article::AI_USES)],
        ];
    }

    protected function disclosureCodes(): array
    {
        return [
            'nature' => 'invalid_article_nature',
            'aiUse' => 'invalid_ai_use',
            'aiUse.*' => 'invalid_ai_use',
        ];
    }

    // Left out, each stays as it is.
    protected function disclosureFields(): array
    {
        $fields = [];
        if ($this->has('nature')) {
            $fields['nature'] = $this->input('nature') ?: null;
        }
        if ($this->has('aiUse')) {
            // Kept in the order of Article::AI_USES, so the same answers always read the same way.
            $uses = array_values(array_intersect(Article::AI_USES, $this->input('aiUse') ?? []));
            $fields['ai_use'] = $uses ?: null;
        }

        return $fields;
    }
}
