<?php

namespace App\Http\Requests\Magazine;

use App\Http\Requests\ApiRequest;

// A magazine issue's PDF, up to 100 MB.
class IssuePdfRequest extends ApiRequest
{
    public function rules(): array
    {
        return ['file' => ['required', 'file', 'mimes:pdf', 'max:102400']];
    }

    protected function codes(): array
    {
        return ['file' => 'invalid_issue_pdf', 'file.max' => 'issue_pdf_too_large'];
    }
}
