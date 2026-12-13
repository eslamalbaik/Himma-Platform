<?php

namespace App\Http\Requests\Concerns;

use App\Models\Article;
use Illuminate\Validation\Rule;

// What the writer declares under the editorial and media policy (2026-12-13): the credits (writer, photographer,
// illustrator, ...), the filming and publishing consent of the people shown, whether children appear and their
// guardian agreed, and the rights to what is copied. Shared by the dashboard's article form and the member's
// story editor. Left out, each stays as it is.
trait ArticleMediaPolicy
{
    protected function mediaPolicyRules(): array
    {
        return [
            'credits' => ['nullable', 'array', 'max:'.Article::MAX_CREDITS],
            'credits.*' => ['array'],
            'credits.*.role' => ['required', Rule::in(Article::CREDIT_ROLES)],
            'credits.*.name' => ['required', 'string', 'max:255'],
            'mediaConsent' => ['nullable', Rule::in(Article::MEDIA_CONSENTS)],
            'involvesMinors' => ['sometimes', 'boolean'],
            'guardianConsent' => ['sometimes', 'boolean'],
            'rightsStatus' => ['nullable', Rule::in(Article::RIGHTS_STATUSES)],
            'rightsNote' => ['nullable', 'string', 'max:2000'],
        ];
    }

    protected function mediaPolicyCodes(): array
    {
        return [
            'credits' => 'invalid_credits',
            'credits.*' => 'invalid_credits',
            'credits.*.role' => 'invalid_credit_role',
            'credits.*.name' => 'invalid_credit_name',
            'mediaConsent' => 'invalid_media_consent',
            'involvesMinors' => 'invalid_minors',
            'guardianConsent' => 'invalid_minors',
            'rightsStatus' => 'invalid_rights_status',
            'rightsNote' => 'invalid_rights_note',
        ];
    }

    protected function mediaPolicyFields(): array
    {
        $fields = [];
        if ($this->has('credits')) {
            $credits = array_map(fn (array $credit) => [
                'role' => $credit['role'],
                'name' => trim($credit['name']),
            ], $this->input('credits') ?? []);
            $fields['credits'] = $credits ?: null;
        }
        if ($this->has('mediaConsent')) {
            $fields['media_consent'] = $this->input('mediaConsent') ?: null;
        }
        if ($this->has('involvesMinors')) {
            $fields['involves_minors'] = $this->boolean('involvesMinors');
        }
        if ($this->has('guardianConsent')) {
            $fields['guardian_consent'] = $this->boolean('guardianConsent');
        }
        if ($this->has('rightsStatus')) {
            $fields['rights_status'] = $this->input('rightsStatus') ?: null;
        }
        if ($this->has('rightsNote')) {
            $fields['rights_note'] = trim((string) $this->input('rightsNote')) ?: null;
        }

        return $fields;
    }
}
