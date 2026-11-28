<?php

namespace App\Http\Requests\Content;

use App\Http\Requests\ApiRequest;
use Illuminate\Validation\Rule;

// The editor picks who fills the review form of an article.
class ReviewAssignFormRequest extends ApiRequest
{
    public function rules(): array
    {
        return ['reviewerId' => ['required', 'string', Rule::exists('users', 'cuid')]];
    }

    protected function codes(): array
    {
        return ['reviewerId' => 'invalid_reviewer'];
    }
}
