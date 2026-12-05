<?php

namespace App\Http\Requests\Ai;

use App\Ai\AiAssistant;
use App\Http\Requests\ApiRequest;
use Illuminate\Validation\Rule;

// One AI Center run: the task, and either an article (`articleId`) or a title and a text pasted in. The monthly
// issue draft needs neither. Members (`/api/me/ai/run`) may ask for the writer's tasks only.
class AiRunRequest extends ApiRequest
{
    public function rules(): array
    {
        $tasks = $this->is('api/me/*') ? AiAssistant::WRITER_TASKS : AiAssistant::TASKS;
        $needsText = ! $this->filled('articleId') && $this->input('task') !== 'issue_draft';

        return [
            'task' => ['required', 'string', Rule::in($tasks)],
            'articleId' => ['nullable', 'string', 'max:40'],
            'title' => ['nullable', 'string', 'max:300'],
            'body' => [$needsText ? 'required' : 'nullable', 'string', 'max:'.(AiAssistant::MAX_TEXT * 4)],
        ];
    }

    protected function codes(): array
    {
        return [
            'task' => 'invalid_ai_task',
            'articleId' => 'not_found',
            'title' => 'ai_title_too_long',
            'body.required' => 'ai_text_required',
            'body' => 'ai_text_too_long',
        ];
    }
}
