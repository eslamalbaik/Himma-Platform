<?php

namespace App\Models;

use App\Models\Concerns\HasCuid;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Support\Str;

// A governed article (REQUIREMENTS.md §1-6). Nothing is published directly:
// draft → in_review → approved (editorially reviewed) → published. From review an editor may ask for a revision
// (revision_required, the author fixes it and sends it again) or reject it (final); a published article can be
// withdrawn (suspended) and restored to review. Governance document 2.0, §5.
class Article extends Model
{
    use HasCuid, HasFactory;

    public const LANGUAGES = ['ar', 'en'];

    // The content type (نوع المحتوى): an article, a literary story (القصص), or one of the magazine's suggested
    // classifications: research, report, study, analysis. The magazine lists each on its own tab.
    public const KINDS = ['article', 'story', 'research', 'report', 'study', 'analysis'];

    // The editorial badge (الوسام التحريري): what the article is about. Not the same as the classification
    // (the kind of organization the content belongs to) or the access level (who may read it).
    public const EDITORIAL_BADGES = ['educational', 'cultural', 'technical', 'scientific', 'social', 'economic'];

    // How many sources (`sources`: a title and a link each, owner's request 2026-12-08/09) an article may list.
    public const MAX_SOURCES = 30;

    public const STATUSES = ['draft', 'in_review', 'revision_required', 'approved', 'published', 'rejected', 'withdrawn'];

    // The statuses in which the text can still change, and those in which it can be deleted.
    public const EDITABLE_STATUSES = ['draft', 'in_review', 'revision_required', 'approved'];

    public const DELETABLE_STATUSES = ['draft', 'revision_required', 'rejected'];

    // The nature of the text (§6 of the governance document): personal opinion is told apart from news,
    // information and analysis. Not the content type (`kind`).
    public const NATURES = ['opinion', 'news', 'information', 'analysis'];

    // What the writer used AI tools for, when the use was substantial (§7): writing, rewording, translating, or
    // producing the article's media. Empty or null means no substantial use.
    public const AI_USES = ['writing', 'editing', 'translation', 'media'];

    // How many update notes (corrections) an article keeps for readers.
    public const MAX_CORRECTIONS = 50;

    // The institutional classification (التصنيف المؤسسي): which kind of organization the content belongs to.
    // Institutional and government content must name its client.
    public const CLASSIFICATIONS = ['public', 'institutional', 'government', 'academic', 'professional', 'restricted'];

    public const TENANT_CLASSIFICATIONS = ['institutional', 'government'];

    // Who may read it (مستوى الإتاحة): everyone, signed-in members, the members of the linked organization, or
    // authorized users only. `followers` is for members' own stories: the writer's followers.
    public const ACCESS_LEVELS = ['open', 'registered', 'followers', 'organization', 'restricted'];

    // What a member picks when writing a story (`audience`) and the access level it becomes.
    public const AUDIENCE_ACCESS = ['public' => 'open', 'followers' => 'followers', 'institutional' => 'organization'];

    public const AUDIENCES = ['teachers', 'researchers', 'school_leaders', 'students', 'parents', 'decision_makers'];

    // The ten pre-publication compliance items, in the order they are checked (§4).
    public const COMPLIANCE_ITEMS = [
        'rights', 'source', 'accuracy', 'language', 'advertising',
        'privacy', 'sensitive', 'national_identity', 'conflict_of_interest', 'approvals',
    ];

    public const COMPLIANCE_VALUES = ['pass', 'warn', 'fail'];

    // The editorial and media policy (owner's request, 2026-12-13). Credits name who made the text and its media.
    public const CREDIT_ROLES = ['writer', 'photographer', 'illustrator', 'videographer', 'translator', 'source'];

    public const MAX_CREDITS = 20;

    // The filming and publishing consent of the people the article shows. `pending` stops it being approved or
    // published.
    public const MEDIA_CONSENTS = ['not_applicable', 'obtained', 'pending'];

    // Where the text and its media come from. Licensed material and material used by permission must say how
    // (`rights_note`); copied material with neither cannot be approved.
    public const RIGHTS_STATUSES = ['original', 'licensed', 'permission', 'public_domain'];

    public const RIGHTS_NEEDING_NOTE = ['licensed', 'permission'];

    // What the editor confirms before approving (the publishing checklist). The first three always apply; the
    // others only when the article involves children, is paid content, or was written with AI tools.
    public const POLICY_ITEMS = ['sources', 'rights', 'consent', 'minors', 'advertising', 'ai_review'];

    // The fields the checklist vouches for: changing one after approval sends the article back to review.
    public const POLICY_FIELDS = [
        'credits', 'media_consent', 'involves_minors', 'guardian_consent', 'rights_status', 'rights_note',
        'is_sponsored', 'sponsor_name', 'ai_use', 'sources',
    ];

    // Which status each workflow action starts from, and where it leads. An editor publishes straight from review
    // (one step, like other publishing platforms, owner's request 2026-12-16); approving first stays possible.
    public const TRANSITIONS = [
        'submit' => [['draft', 'revision_required'], 'in_review'],
        'approve' => [['in_review'], 'approved'],
        'revise' => [['in_review'], 'revision_required'],
        'reject' => [['in_review'], 'rejected'],
        'publish' => [['in_review', 'approved'], 'published'],
        'withdraw' => [['published'], 'withdrawn'],
        'restore' => [['withdrawn'], 'in_review'],
    ];

    protected $fillable = [
        'title', 'summary', 'cover_path', 'body', 'language', 'translation_of_id', 'kind', 'nature', 'ai_use', 'section_id', 'issue_id', 'tenant_id', 'author_name', 'author_id',
        'classification', 'access_level', 'editorial_badge', 'audiences', 'is_sponsored', 'sponsor_name', 'source', 'rights_note', 'sources',
        'credits', 'media_consent', 'involves_minors', 'guardian_consent', 'rights_status', 'status',
        'compliance_checks', 'compliance_result', 'compliance_checked_at', 'policy_checks', 'policy_checked_by', 'policy_checked_at',
        'review_note', 'reviewed_by',
        'published_at', 'revised_at', 'corrections', 'withdrawn_at', 'withdrawal_reason',
    ];

    protected function casts(): array
    {
        return [
            'audiences' => 'array',
            'sources' => 'array',
            'ai_use' => 'array',
            'corrections' => 'array',
            'is_sponsored' => 'boolean',
            'credits' => 'array',
            'involves_minors' => 'boolean',
            'guardian_consent' => 'boolean',
            'policy_checks' => 'array',
            'policy_checked_at' => 'datetime',
            'compliance_checks' => 'array',
            'compliance_checked_at' => 'datetime',
            'published_at' => 'datetime',
            'revised_at' => 'datetime',
            'withdrawn_at' => 'datetime',
        ];
    }

    // Any failed item blocks publishing; any warning sends the article to human review (CMP-03, CMP-04).
    public static function complianceResultFor(array $checks): string
    {
        if (in_array('fail', $checks, true)) {
            return 'non_compliant';
        }
        if (in_array('warn', $checks, true)) {
            return 'needs_review';
        }

        return 'compliant';
    }

    // The checklist items this article needs confirmed before it is approved.
    public function requiredPolicyItems(): array
    {
        return array_values(array_filter(self::POLICY_ITEMS, fn (string $item) => match ($item) {
            'minors' => (bool) $this->involves_minors,
            'advertising' => (bool) $this->is_sponsored,
            'ai_review' => ! empty($this->ai_use),
            default => true,
        }));
    }

    // What the declarations themselves forbid, whatever the editor confirms: the error code of the first problem.
    public function policyBlocker(): ?string
    {
        return match (true) {
            $this->media_consent === 'pending' => 'media_consent_pending',
            $this->involves_minors && ! $this->guardian_consent => 'guardian_consent_missing',
            in_array($this->rights_status, self::RIGHTS_NEEDING_NOTE, true) && blank($this->rights_note) => 'rights_permission_missing',
            $this->is_sponsored && blank($this->sponsor_name) => 'sponsor_name_required',
            default => null,
        };
    }

    // Whether the editor's confirmations still cover everything the article needs.
    public function policyConfirmed(): bool
    {
        return $this->policy_checked_at !== null
            && array_diff($this->requiredPolicyItems(), $this->policy_checks ?? []) === [];
    }

    // Before saving an edit: a new text, or a change to anything the checklist vouched for (a declaration, the
    // sources, the AI disclosure), cancels the editor's confirmations, and an approved article goes back to review.
    // Returns the policy fields that changed, for the audit row.
    public function resetPolicyIfChanged(): array
    {
        $changed = array_keys(array_intersect_key($this->getDirty(), array_flip(self::POLICY_FIELDS)));
        if ($changed || $this->isDirty(['title', 'body'])) {
            $this->fill(['policy_checks' => null, 'policy_checked_by' => null, 'policy_checked_at' => null]);
            if ($this->status === 'approved') {
                $this->status = 'in_review';
            }
        }

        return $changed;
    }

    // An AI-assisted article whose editor confirmed the human review: readers see "Reviewed by a human editor".
    public function aiHumanReviewed(): bool
    {
        return ! empty($this->ai_use) && in_array('ai_review', $this->policy_checks ?? [], true);
    }

    public function policyChecker(): BelongsTo
    {
        return $this->belongsTo(User::class, 'policy_checked_by');
    }

    // The writer's declarations under the media policy, as the dashboard and the writer's editor show them.
    public function mediaPolicyArray(): array
    {
        return [
            'credits' => $this->credits ?? [],
            'mediaConsent' => $this->media_consent,
            'involvesMinors' => (bool) $this->involves_minors,
            'guardianConsent' => (bool) $this->guardian_consent,
            'rightsStatus' => $this->rights_status,
            'rightsNote' => $this->rights_note,
        ];
    }

    public function canDo(string $action): bool
    {
        return in_array($this->status, self::TRANSITIONS[$action][0] ?? [], true);
    }

    // Edits are allowed until the article is published; a published article is changed by withdrawing it.
    // A rejected article is a final decision and stays as it was.
    public function isEditable(): bool
    {
        return in_array($this->status, self::EDITABLE_STATUSES, true);
    }

    public function isDeletable(): bool
    {
        return in_array($this->status, self::DELETABLE_STATUSES, true);
    }

    // The "Editorially reviewed" badge (§2, §6 of the governance document): a published article that passed the
    // editors' review. It says nothing about academic peer review or the writer's verification.
    public function isEditoriallyReviewed(): bool
    {
        return $this->status === 'published' && $this->reviewed_by !== null;
    }

    // What readers see about how the text was written and changed: its nature, the AI disclosure, the last
    // update and its notes.
    public function disclosureArray(): array
    {
        return [
            'nature' => $this->nature,
            'aiUse' => $this->ai_use ?? [],
            'revisedAt' => optional($this->revised_at)->toIso8601String(),
            'corrections' => $this->corrections ?? [],
        ];
    }

    public function section(): BelongsTo
    {
        return $this->belongsTo(MagazineSection::class, 'section_id');
    }

    public function issue(): BelongsTo
    {
        return $this->belongsTo(Issue::class);
    }

    public function tenant(): BelongsTo
    {
        return $this->belongsTo(Tenant::class);
    }

    // The multilingual assistant: the article this one was translated from, and its own translated copy (one at
    // most, in the other community).
    public function translatedFrom(): BelongsTo
    {
        return $this->belongsTo(self::class, 'translation_of_id');
    }

    public function translation(): HasOne
    {
        return $this->hasOne(self::class, 'translation_of_id');
    }

    // The same article in the other language, whichever way it was translated.
    public function counterpart(): ?self
    {
        return $this->translatedFrom ?? $this->translation;
    }

    public function counterpartArray(): ?array
    {
        $other = $this->counterpart();

        return $other ? ['id' => $other->cuid, 'language' => $other->language, 'status' => $other->status] : null;
    }

    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'author_id');
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }

    public function tags(): BelongsToMany
    {
        return $this->belongsToMany(Tag::class);
    }

    public function versions(): HasMany
    {
        return $this->hasMany(ArticleVersion::class)->orderByDesc('version');
    }

    public function reviews(): HasMany
    {
        return $this->hasMany(ArticleReview::class);
    }

    public function reports(): HasMany
    {
        return $this->hasMany(ContentReport::class);
    }

    public function comments(): HasMany
    {
        return $this->hasMany(Comment::class);
    }

    public function saveVersion(?User $editor): void
    {
        $this->versions()->create([
            'version' => (int) $this->versions()->max('version') + 1,
            'title' => $this->title,
            'body' => $this->body,
            'edited_by' => $editor?->id,
            'created_at' => now(),
        ]);
    }

    // Published articles anyone may read on the public site (no sign-in needed).
    public function scopeReadable($query)
    {
        return $query->where('status', 'published')->where('access_level', 'open');
    }

    // What the public feeds list for `$viewer` (or a guest): open articles, and those for registered members
    // once someone is signed in.
    public function scopeListedFor($query, ?User $viewer)
    {
        return $query->where('status', 'published')
            ->whereIn('access_level', $viewer ? ['open', 'registered'] : ['open']);
    }

    // What `$viewer` (or a guest) may read: open stories, those for registered members, the followers-only
    // stories of someone they follow (or of an organization they follow), and an organization's own
    // organization-only stories. Restricted ones stay with their author.
    public function scopeVisibleTo($query, ?User $viewer)
    {
        $query->where('status', 'published');

        if (! $viewer) {
            return $query->where('access_level', 'open');
        }

        return $query->where(function ($q) use ($viewer) {
            $q->whereIn('access_level', ['open', 'registered'])
                ->orWhere('author_id', $viewer->id)
                ->orWhere(function ($q) use ($viewer) {
                    $q->where('access_level', 'followers')->where(function ($q) use ($viewer) {
                        $q->whereIn('author_id', Follow::where('follower_id', $viewer->id)->where('followable_type', 'user')->select('followable_id'))
                            ->orWhereIn('tenant_id', Follow::where('follower_id', $viewer->id)->where('followable_type', 'tenant')->select('followable_id'))
                            ->orWhere(fn ($q) => $viewer->tenant_id ? $q->where('tenant_id', $viewer->tenant_id) : $q->whereRaw('1 = 0'));
                    });
                })
                ->orWhere(fn ($q) => $viewer->tenant_id
                    ? $q->where('access_level', 'organization')->where('tenant_id', $viewer->tenant_id)
                    : $q->whereRaw('1 = 0'));
        });
    }

    // The first lines of the text without headings, quotes, pictures and videos: what a magazine page shows.
    public function excerpt(int $limit = 420): string
    {
        $body = (string) $this->body;
        // An older body written as HTML: its paragraphs become blank-line blocks and its tags go.
        if (preg_match('#<(p|br|div|h[1-6]|ul|ol|li)\b[^>]*>#i', $body)) {
            $body = strip_tags(preg_replace('#</(p|div|h[1-6]|li)>|<br\s*/?>#i', "\n\n", $body));
        }
        $lines = preg_split('/\n+/u', $body, -1, PREG_SPLIT_NO_EMPTY);
        $text = collect($lines)
            ->map(fn ($line) => trim($line))
            ->reject(fn ($line) => $line === '' || preg_match('/^(#|>|!\[|@\[video\])/u', $line))
            ->implode("\n\n");
        $text = preg_replace('/\*\*?|\[([^\]]*)\]\([^)]*\)/u', '$1', $text);

        return Str::limit($text, $limit, '…');
    }

    // The first quote of the text ("> " block) as plain text: the magazine page sets it as a pull quote in its margin.
    public function pullQuote(int $limit = 200): ?string
    {
        foreach (preg_split('/\n\s*\n/u', str_replace("\r\n", "\n", (string) $this->body)) as $block) {
            $block = trim($block);
            if (str_starts_with($block, '>')) {
                $text = trim(preg_replace('/^>\s?/mu', '', $block));
                $text = preg_replace('/\*\*?|\[([^\]]*)\]\([^)]*\)/u', '$1', $text);

                return $text === '' ? null : Str::limit(preg_replace('/\s+/u', ' ', $text), $limit, '…');
            }
        }

        return null;
    }

    // The next article of the same issue that everyone may read, in the issue's order (the closing card's link).
    public function nextInIssue(): ?self
    {
        if (! $this->issue_id || ! $this->published_at) {
            return null;
        }

        return self::readable()->where('issue_id', $this->issue_id)
            ->where(fn ($q) => $q->where('published_at', '>', $this->published_at)
                ->orWhere(fn ($q) => $q->where('published_at', $this->published_at)->where('id', '>', $this->id)))
            ->orderBy('published_at')->orderBy('id')->first();
    }

    // How much readers can rely on a published article (knowledge repository, owner's request 2026-12-08): one
    // point for each check it passes. high = 3 or more, medium = 2, basic = fewer. Computed, never stored.
    public const RELIABILITY_CHECKS = ['reviewed', 'sources', 'verifiedAuthor', 'compliant'];

    public function reliability(): array
    {
        $checks = [
            'reviewed' => $this->reviewed_by !== null,
            'sources' => count($this->sources ?? []) > 0,
            'verifiedAuthor' => (bool) ($this->author?->verified_at || $this->tenant?->verified_at),
            'compliant' => $this->compliance_result === 'compliant',
        ];
        $score = count(array_filter($checks));

        return ['level' => $score >= 3 ? 'high' : ($score === 2 ? 'medium' : 'basic'), 'score' => $score, 'checks' => $checks];
    }

    // The same rule in SQL, for the repository's "reliable" filter and order: the number of checks passed.
    public static function reliabilityScoreSql(): string
    {
        return '((articles.reviewed_by is not null)'
            .' + (articles.sources is not null and json_length(articles.sources) > 0)'
            .' + (exists(select 1 from users where users.id = articles.author_id and users.verified_at is not null)'
            .' or exists(select 1 from tenants where tenants.id = articles.tenant_id and tenants.verified_at is not null))'
            ." + (articles.compliance_result = 'compliant'))";
    }

    // What the public site shows: no review, compliance or reporting details.
    public function toReaderArray(bool $withBody = false): array
    {
        return [
            'id' => $this->cuid,
            'title' => $this->title,
            'summary' => $this->summary,
            'language' => $this->language,
            'kind' => $this->kind ?? 'article',
            'sectionId' => $this->section?->cuid,
            'sectionNameAr' => $this->section?->name_ar,
            'sectionNameEn' => $this->section?->name_en,
            'tenantNameAr' => $this->tenant?->name_ar,
            'tenantNameEn' => $this->tenant?->name_en,
            'authorName' => $this->author_name,
            'authorHandle' => $this->author?->handle,
            'authorVerified' => (bool) $this->author?->verified_at,
            'coverUrl' => $this->cover_path ? '/storage/'.$this->cover_path : null,
            'issueNumber' => $this->issue?->number,
            'authorAvatarUrl' => $this->author?->avatarUrl(),
            'tenantLogoUrl' => $this->tenant?->logoUrl(),
            'tenantSlug' => $this->tenant?->slug,
            'tenantVerified' => (bool) $this->tenant?->verified_at,
            'classification' => $this->classification,
            'accessLevel' => $this->access_level,
            'editorialBadge' => $this->editorial_badge,
            'sources' => $this->sources ?? [],
            'tags' => $this->tags->map(fn (Tag $tag) => $tag->toPublicArray())->values(),
            'reliability' => $this->reliability(),
            'editoriallyReviewed' => $this->isEditoriallyReviewed(),
            'credits' => $this->credits ?? [],
            'isSponsored' => (bool) $this->is_sponsored,
            'sponsorName' => $this->is_sponsored ? $this->sponsor_name : null,
            'aiHumanReviewed' => $this->aiHumanReviewed(),
            'wordCount' => count(preg_split('/\s+/u', trim(strip_tags((string) $this->body)), -1, PREG_SPLIT_NO_EMPTY)),
            'publishedAt' => optional($this->published_at)->toIso8601String(),
        ] + $this->disclosureArray() + ($withBody ? ['body' => $this->body] : []);
    }

    // A member's own story as they see it while writing: its review status and the editor's note.
    public function toStoryArray(bool $withBody = false): array
    {
        return [
            'id' => $this->cuid,
            'title' => $this->title,
            'summary' => $this->summary,
            'language' => $this->language,
            'kind' => $this->kind ?? 'article',
            'sectionId' => $this->section?->cuid,
            'audience' => array_search($this->access_level, self::AUDIENCE_ACCESS, true) ?: $this->access_level,
            'editorialBadge' => $this->editorial_badge,
            'sources' => $this->sources ?? [],
            'status' => $this->status,
            'reviewNote' => $this->review_note,
            'translation' => $this->counterpartArray(),
            'publishedAt' => optional($this->published_at)->toIso8601String(),
            'createdAt' => optional($this->created_at)->toIso8601String(),
            'updatedAt' => optional($this->updated_at)->toIso8601String(),
        ] + $this->mediaPolicyArray() + $this->disclosureArray() + ($withBody ? ['body' => $this->body] : []);
    }

    public function toPublicArray(bool $withBody = false): array
    {
        return [
            'id' => $this->cuid,
            'title' => $this->title,
            'summary' => $this->summary,
            'language' => $this->language,
            'kind' => $this->kind ?? 'article',
            'sectionId' => $this->section?->cuid,
            'sectionNameAr' => $this->section?->name_ar,
            'sectionNameEn' => $this->section?->name_en,
            'axis' => $this->section?->axis,
            'issueId' => $this->issue?->cuid,
            'issueNumber' => $this->issue?->number,
            'tenantId' => $this->tenant?->cuid,
            'tenantNameAr' => $this->tenant?->name_ar,
            'tenantNameEn' => $this->tenant?->name_en,
            'authorName' => $this->author_name,
            'classification' => $this->classification,
            'accessLevel' => $this->access_level,
            'editorialBadge' => $this->editorial_badge,
            'sources' => $this->sources ?? [],
            'audiences' => $this->audiences ?? [],
            'isSponsored' => $this->is_sponsored,
            'sponsorName' => $this->sponsor_name,
            'source' => $this->source,
            'tags' => $this->tags->map(fn (Tag $tag) => $tag->toPublicArray())->values(),
            'status' => $this->status,
            'complianceChecks' => $this->compliance_checks,
            'complianceResult' => $this->compliance_result,
            'complianceCheckedAt' => optional($this->compliance_checked_at)->toIso8601String(),
            'requiredPolicyItems' => $this->requiredPolicyItems(),
            'policyBlocker' => $this->policyBlocker(),
            'policyChecks' => $this->policy_checks ?? [],
            'policyCheckedAt' => optional($this->policy_checked_at)->toIso8601String(),
            'policyCheckerNameAr' => $this->policyChecker?->name_ar,
            'policyCheckerNameEn' => $this->policyChecker?->name_en,
            'reviewNote' => $this->review_note,
            'reviewerNameAr' => $this->reviewer?->name_ar,
            'reviewerNameEn' => $this->reviewer?->name_en,
            'publishedAt' => optional($this->published_at)->toIso8601String(),
            'withdrawnAt' => optional($this->withdrawn_at)->toIso8601String(),
            'withdrawalReason' => $this->withdrawal_reason,
            'openReportsCount' => $this->open_reports_count ?? null,
            'translation' => $this->counterpartArray(),
            'createdAt' => optional($this->created_at)->toIso8601String(),
            'updatedAt' => optional($this->updated_at)->toIso8601String(),
        ] + $this->mediaPolicyArray() + $this->disclosureArray() + ($withBody ? ['body' => $this->body] : []);
    }
}
