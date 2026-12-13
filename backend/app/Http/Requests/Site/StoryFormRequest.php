<?php

namespace App\Http\Requests\Site;

use App\Http\Requests\ApiRequest;
use App\Http\Requests\Concerns\ArticleDisclosure;
use App\Http\Requests\Concerns\ArticleMediaPolicy;
use App\Http\Requests\Concerns\ArticleSources;
use App\Models\Article;
use App\Models\MagazineSection;
use App\Support\Community;
use Illuminate\Validation\Rule;

// A member's own story. Who wrote it, who can read it (public) and where it lives are set by the server.
// Its language is the writer's language community.
class StoryFormRequest extends ApiRequest
{
    use ArticleDisclosure, ArticleMediaPolicy, ArticleSources;

    protected function prepareForValidation(): void
    {
        $this->merge(['language' => Community::ofMember($this->user())]);
    }

    // `institutional` is the audience that means "members of the author's organization only" (access level
    // `organization`, see Article::AUDIENCE_ACCESS).
    public const AUDIENCES = ['public', 'followers', 'institutional'];

    public function rules(): array
    {
        return [
            'title' => ['required', 'string', 'max:255'],
            'summary' => ['nullable', 'string', 'max:2000'],
            'body' => ['required', 'string', 'max:200000'],
            'language' => ['required', Rule::in(Article::LANGUAGES)],
            'kind' => ['sometimes', Rule::in(Article::KINDS)],
            'editorialBadge' => ['nullable', Rule::in(Article::EDITORIAL_BADGES)],
            'sectionId' => ['nullable', 'string', Rule::exists('magazine_sections', 'cuid')->where('is_active', true)],
            // Who may read it once published: everyone, the writer's followers, or their organization's members.
            'audience' => ['sometimes', Rule::in($this->user()->tenant_id ? self::AUDIENCES : ['public', 'followers'])],
        ] + $this->sourceRules() + $this->disclosureRules() + $this->mediaPolicyRules();
    }

    protected function codes(): array
    {
        return [
            'title' => 'invalid_article_title',
            'summary' => 'invalid_article_summary',
            'body' => 'invalid_article_body',
            'language' => 'invalid_language',
            'kind' => 'invalid_article_kind',
            'editorialBadge' => 'invalid_editorial_badge',
            'sectionId' => 'invalid_section',
            'audience' => 'invalid_audience',
        ] + $this->sourceCodes() + $this->disclosureCodes() + $this->mediaPolicyCodes();
    }

    public function fields(): array
    {
        $audience = $this->input('audience');

        return $this->sourceFields() + $this->disclosureFields() + $this->mediaPolicyFields() + ($this->filled('audience') ? [
            'access_level' => Article::AUDIENCE_ACCESS[$audience],
            'classification' => $audience === 'institutional' ? 'institutional' : 'public',
        ] : [])
            + ($this->has('editorialBadge') ? ['editorial_badge' => $this->input('editorialBadge') ?: null] : [])
            + ($this->filled('kind') ? ['kind' => $this->input('kind')] : []) + [
                'title' => trim($this->input('title')),
                'summary' => $this->input('summary'),
                'body' => $this->input('body'),
                'language' => $this->input('language'),
                'section_id' => $this->filled('sectionId') ? MagazineSection::where('cuid', $this->input('sectionId'))->value('id') : null,
            ];
    }
}
