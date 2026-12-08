<?php

namespace App\Http\Requests\Site;

use App\Http\Controllers\Api\Site\RepositoryController;
use App\Http\Requests\ApiRequest;
use Illuminate\Validation\Rule;

// A question to the knowledge assistant, answered from the repository's articles in `language` (or both).
class RepositoryAskRequest extends ApiRequest
{
    public function rules(): array
    {
        return [
            'question' => ['required', 'string', 'min:3', 'max:500'],
            'language' => ['nullable', Rule::in(RepositoryController::LANGUAGES)],
        ];
    }

    protected function codes(): array
    {
        return ['question' => 'invalid_question', 'language' => 'invalid_language'];
    }
}
