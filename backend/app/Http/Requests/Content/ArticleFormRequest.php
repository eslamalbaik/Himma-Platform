<?php

namespace App\Http\Requests\Content;

use App\Http\Requests\ApiRequest;
use App\Http\Requests\Concerns\ArticleDisclosure;
use App\Http\Requests\Concerns\ArticleMediaPolicy;
use App\Http\Requests\Concerns\ArticleSources;
use App\Models\Article;
use App\Models\Issue;
use App\Models\MagazineSection;
use App\Models\Tag;
use App\Models\Tenant;
use App\Support\Community;
use Illuminate\Validation\Rule;

// An article's `language` is its language community: a new one is written into the community chosen in the
// dashboard's switcher and keeps it; its client and issue must belong to the same community.
class ArticleFormRequest extends ApiRequest
{
    use ArticleDisclosure, ArticleMediaPolicy, ArticleSources;

    protected function prepareForValidation(): void
    {
        $this->merge(['language' => $this->route('article')?->language ?? Community::current($this)]);
    }

    public function rules(): array
    {
        $community = $this->input('language');

        return [
            'title' => ['required', 'string', 'max:255'],
            'summary' => ['nullable', 'string', 'max:2000'],
            'body' => ['required', 'string', 'max:200000'],
            'language' => ['required', Rule::in(Article::LANGUAGES)],
            'kind' => ['sometimes', Rule::in(Article::KINDS)],
            'classification' => ['required', Rule::in(Article::CLASSIFICATIONS)],
            // Left out, the access level stays as it is (a new article is `open`).
            'accessLevel' => ['sometimes', Rule::in(Article::ACCESS_LEVELS)],
            'editorialBadge' => ['nullable', Rule::in(Article::EDITORIAL_BADGES)],
            // Institutional and government content, and content for an organization's members, must name the
            // client it belongs to (CLS-03).
            'tenantId' => [
                Rule::requiredIf($this->needsTenant()),
                'nullable', 'string', Rule::exists('tenants', 'cuid')->where('community', $community),
            ],
            'sectionId' => ['nullable', 'string', Rule::exists('magazine_sections', 'cuid')],
            'issueId' => ['nullable', 'string', Rule::exists('issues', 'cuid')->where('community', $community)],
            'authorName' => ['required', 'string', 'max:255'],
            'audiences' => ['nullable', 'array'],
            'audiences.*' => [Rule::in(Article::AUDIENCES)],
            'isSponsored' => ['sometimes', 'boolean'],
            // Paid content names who paid for it; readers see it with the "Sponsored" label (media policy).
            'sponsorName' => [Rule::requiredIf($this->boolean('isSponsored')), 'nullable', 'string', 'max:255'],
            'source' => ['nullable', 'string', 'max:500'],
            'tagIds' => ['nullable', 'array'],
            'tagIds.*' => ['string', Rule::exists('tags', 'cuid')],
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
            'classification' => 'invalid_classification',
            'accessLevel' => 'invalid_access_level',
            'editorialBadge' => 'invalid_editorial_badge',
            'tenantId.required' => 'tenant_required_for_classification',
            'tenantId' => 'invalid_tenant',
            'sectionId' => 'invalid_section',
            'issueId' => 'invalid_issue',
            'authorName' => 'invalid_author',
            'audiences' => 'invalid_audience',
            'audiences.*' => 'invalid_audience',
            'sponsorName.required' => 'sponsor_name_required',
            'sponsorName' => 'invalid_sponsor_name',
            'source' => 'invalid_source',
            'tagIds' => 'invalid_tag',
            'tagIds.*' => 'invalid_tag',
        ] + $this->sourceCodes() + $this->disclosureCodes() + $this->mediaPolicyCodes();
    }

    public function fields(): array
    {
        $tenantNeeded = $this->needsTenant();

        // Left out, the kind and the access level stay as they are (a new article is an open `article`).
        return $this->sourceFields() + $this->disclosureFields() + $this->mediaPolicyFields() + ($this->filled('kind') ? ['kind' => $this->input('kind')] : [])
            + ($this->filled('accessLevel') ? ['access_level' => $this->input('accessLevel')] : []) + [
                'title' => trim($this->input('title')),
                'summary' => $this->input('summary'),
                'body' => $this->input('body'),
                'language' => $this->input('language'),
                'classification' => $this->input('classification'),
                'editorial_badge' => $this->input('editorialBadge') ?: null,
                'tenant_id' => $tenantNeeded || $this->filled('tenantId')
                    ? Tenant::where('cuid', $this->input('tenantId'))->value('id')
                    : null,
                'section_id' => $this->filled('sectionId') ? MagazineSection::where('cuid', $this->input('sectionId'))->value('id') : null,
                'issue_id' => $this->filled('issueId') ? Issue::where('cuid', $this->input('issueId'))->value('id') : null,
                'author_name' => trim($this->input('authorName')),
                'audiences' => array_values(array_unique($this->input('audiences', []))),
                'is_sponsored' => $this->boolean('isSponsored'),
                'sponsor_name' => $this->boolean('isSponsored') ? trim((string) $this->input('sponsorName')) : null,
                'source' => $this->input('source'),
            ];
    }

    private function needsTenant(): bool
    {
        return in_array($this->input('classification'), Article::TENANT_CLASSIFICATIONS, true)
            || $this->input('accessLevel') === 'organization';
    }

    public function tagIds(): array
    {
        return Tag::whereIn('cuid', $this->input('tagIds', []))->pluck('id')->all();
    }
}
