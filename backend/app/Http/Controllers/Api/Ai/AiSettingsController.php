<?php

namespace App\Http\Controllers\Api\Ai;

use App\Ai\AiAssistant;
use App\Ai\Gemini;
use App\Http\Controllers\Controller;
use App\Http\Requests\Ai\AiSettingsFormRequest;
use App\Models\Setting;
use App\Support\Audit;

// Settings → AI (`/admin/settings/ai`). The API key itself is set in backend/.env and never shown.
class AiSettingsController extends Controller
{
    public function show()
    {
        return $this->item($this->data());
    }

    public function update(AiSettingsFormRequest $request)
    {
        Setting::putGroup('ai', $request->fields());

        Audit::log($request, [
            'action' => 'settings.ai_updated',
            'actor' => $request->user(),
            'entity_type' => 'settings',
            'entity_id' => 'ai',
            'metadata' => $request->fields(),
        ]);

        return $this->item($this->data());
    }

    private function data(): array
    {
        return AiAssistant::settings() + [
            'configured' => Gemini::configured(),
            'models' => AiAssistant::MODELS,
            'allTasks' => AiAssistant::TASKS,
            'writerTasks' => AiAssistant::WRITER_TASKS,
        ];
    }
}
