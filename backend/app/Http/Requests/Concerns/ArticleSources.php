<?php

namespace App\Http\Requests\Concerns;

use App\Models\Article;

// The sources an article was written from (`articles.sources`), shared by the dashboard's article form and the
// member's story editor. Each one is a title and an optional link (owner's request, 2026-12-09: nothing more).
trait ArticleSources
{
    protected function sourceRules(): array
    {
        return [
            'sources' => ['nullable', 'array', 'max:'.Article::MAX_SOURCES],
            'sources.*' => ['array'],
            'sources.*.title' => ['required', 'string', 'max:300'],
            'sources.*.url' => ['nullable', 'url:http,https', 'max:1000'],
        ];
    }

    protected function sourceCodes(): array
    {
        return [
            'sources' => 'invalid_sources',
            'sources.*' => 'invalid_sources',
            'sources.*.title' => 'invalid_source_title',
            'sources.*.url' => 'invalid_source_url',
        ];
    }

    // Left out, the sources stay as they are.
    protected function sourceFields(): array
    {
        if (! $this->has('sources')) {
            return [];
        }

        $sources = array_map(fn (array $source) => [
            'title' => trim($source['title']),
            'url' => filled($source['url'] ?? null) ? trim($source['url']) : null,
        ], $this->input('sources') ?? []);

        return ['sources' => $sources ?: null];
    }
}
