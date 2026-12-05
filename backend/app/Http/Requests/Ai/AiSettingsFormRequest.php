<?php

namespace App\Http\Requests\Ai;

use App\Ai\AiAssistant;
use App\Http\Requests\ApiRequest;
use Illuminate\Validation\Rule;

// Settings → AI: on or off, the Gemini model, whether members may use the assistant in their editor,
// how many runs one person may make a day (0 = no limit) and which tasks are offered.
class AiSettingsFormRequest extends ApiRequest
{
    public function rules(): array
    {
        return [
            'enabled' => ['required', 'boolean'],
            'membersEnabled' => ['required', 'boolean'],
            'model' => ['required', 'string', Rule::in(AiAssistant::MODELS)],
            'dailyLimit' => ['required', 'integer', 'min:0', 'max:1000'],
            'tasks' => ['present', 'array'],
            'tasks.*' => ['string', Rule::in(AiAssistant::TASKS), 'distinct'],
        ];
    }

    protected function codes(): array
    {
        return [
            'model' => 'invalid_ai_model',
            'dailyLimit' => 'invalid_ai_daily_limit',
            'tasks' => 'invalid_ai_task',
            'tasks.*' => 'invalid_ai_task',
            'enabled' => 'invalid_ai_setting',
            'membersEnabled' => 'invalid_ai_setting',
        ];
    }

    public function fields(): array
    {
        return [
            'enabled' => $this->boolean('enabled'),
            'membersEnabled' => $this->boolean('membersEnabled'),
            'model' => $this->input('model'),
            'dailyLimit' => (int) $this->input('dailyLimit'),
            'tasks' => array_values(array_intersect(AiAssistant::TASKS, $this->input('tasks', []))),
        ];
    }
}
