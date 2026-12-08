<?php

namespace App\Http\Requests\Concerns;

use App\Models\Article;
use Illuminate\Validation\Rule;

// The sources and quotations an article was written from (`articles.sources`), shared by the dashboard's
// article form and the member's story editor. Each one: its kind, title, author, link and the quoted words.
trait ArticleSources
{
    protected function sourceRules(): array
    {
        return [
            'sources' => ['nullable', 'array', 'max:'.Article::MAX_SOURCES],
            'sources.*' => ['array'],
            'sources.*.kind' => ['required', Rule::in(Article::SOURCE_KINDS)],
            'sources.*.title' => ['required', 'string', 'max:300'],
            'sources.*.author' => ['nullable', 'string', 'max:200'],
            'sources.*.url' => ['nullable', 'url:http,https', 'max:1000'],
            'sources.*.quote' => ['nullable', 'string', 'max:2000'],
        ];
    }

    protected function sourceCodes(): array
    {
        return [
            'sources' => 'invalid_sources',
            'sources.*' => 'invalid_sources',
            'sources.*.kind' => 'invalid_sources',
            'sources.*.title' => 'invalid_source_title',
            'sources.*.author' => 'invalid_sources',
            'sources.*.url' => 'invalid_source_url',
            'sources.*.quote' => 'invalid_source_quote',
        ];
    }

    // Left out, the sources stay as they are.
    protected function sourceFields(): array
    {
        if (! $this->has('sources')) {
            return [];
        }

        $sources = array_map(fn (array $source) => [
            'kind' => $source['kind'],
            'title' => trim($source['title']),
            'author' => filled($source['author'] ?? null) ? trim($source['author']) : null,
            'url' => filled($source['url'] ?? null) ? trim($source['url']) : null,
            'quote' => filled($source['quote'] ?? null) ? trim($source['quote']) : null,
        ], $this->input('sources') ?? []);

        return ['sources' => $sources ?: null];
    }
}
