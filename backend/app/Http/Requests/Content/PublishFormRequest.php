<?php

namespace App\Http\Requests\Content;

use App\Http\Requests\ApiRequest;

// Publishing an article. When it was published before (withdrawn, corrected and approved again), an optional
// note says readers what changed; it is listed under the article with the date (governance document 2.0, §6).
class PublishFormRequest extends ApiRequest
{
    public function rules(): array
    {
        return ['note' => ['nullable', 'string', 'max:1000']];
    }

    protected function codes(): array
    {
        return ['note' => 'invalid_update_note'];
    }

    public function note(): ?string
    {
        return trim((string) $this->input('note')) ?: null;
    }
}
