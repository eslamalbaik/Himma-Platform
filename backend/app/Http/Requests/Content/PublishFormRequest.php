<?php

namespace App\Http\Requests\Content;

// Publishing an article. When it was published before (withdrawn, corrected and approved again), an optional
// note says readers what changed; it is listed under the article with the date (governance document 2.0, §6).
// An article approved before the publishing checklist existed (2026-12-13) has its checklist ticked here.
class PublishFormRequest extends ApproveFormRequest
{
    public function rules(): array
    {
        return ['note' => ['nullable', 'string', 'max:1000']] + parent::rules();
    }

    protected function codes(): array
    {
        return ['note' => 'invalid_update_note'] + parent::codes();
    }

    public function note(): ?string
    {
        return trim((string) $this->input('note')) ?: null;
    }
}
