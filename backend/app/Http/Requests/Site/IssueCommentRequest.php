<?php

namespace App\Http\Requests\Site;

use App\Http\Requests\ApiRequest;

// A signed-in reader's comment on a magazine issue.
class IssueCommentRequest extends ApiRequest
{
    public function rules(): array
    {
        return ['body' => ['required', 'string', 'min:2', 'max:2000']];
    }

    protected function codes(): array
    {
        return ['body' => 'invalid_comment'];
    }
}
