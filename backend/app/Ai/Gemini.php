<?php

namespace App\Ai;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;

// A thin client for Google Gemini's generateContent with structured (JSON) output. The key comes from
// `services.gemini.key` (GEMINI_API_KEY in backend/.env) and never leaves the server.
class Gemini
{
    public static function configured(): bool
    {
        return filled(config('services.gemini.key'));
    }

    /**
     * Asks the model for one JSON object that follows $schema (Gemini's OpenAPI subset: OBJECT, ARRAY, STRING, ...).
     *
     * @return array{data: array, promptTokens: int, outputTokens: int}
     *
     * @throws AiException
     */
    public static function json(string $model, string $system, string $prompt, array $schema): array
    {
        if (! self::configured()) {
            throw new AiException('ai_not_configured', 503);
        }

        $url = rtrim(config('services.gemini.url'), '/')."/models/{$model}:generateContent";

        try {
            $response = Http::withHeaders(['x-goog-api-key' => config('services.gemini.key')])
                ->timeout(config('services.gemini.timeout', 90))
                ->acceptJson()
                ->post($url, [
                    'systemInstruction' => ['parts' => [['text' => $system]]],
                    'contents' => [['role' => 'user', 'parts' => [['text' => $prompt]]]],
                    'generationConfig' => [
                        'temperature' => 0.4,
                        'responseMimeType' => 'application/json',
                        'responseSchema' => $schema,
                    ],
                ]);
        } catch (ConnectionException) {
            throw new AiException('ai_failed', 502);
        }

        if ($response->status() === 429) {
            throw new AiException('ai_quota_exceeded', 429);
        }
        if ($response->failed()) {
            report(new \RuntimeException('Gemini '.$response->status().': '.substr($response->body(), 0, 500)));
            throw new AiException('ai_failed', 502);
        }

        // Thinking models send their thoughts as parts marked `thought`; only the answer is kept.
        $text = collect($response->json('candidates.0.content.parts', []))
            ->reject(fn ($part) => $part['thought'] ?? false)
            ->pluck('text')->implode('');
        $data = json_decode($text, true);

        if (! is_array($data)) {
            throw new AiException('ai_failed', 502);
        }

        return [
            'data' => $data,
            'promptTokens' => (int) $response->json('usageMetadata.promptTokenCount', 0),
            'outputTokens' => (int) $response->json('usageMetadata.candidatesTokenCount', 0)
                + (int) $response->json('usageMetadata.thoughtsTokenCount', 0),
        ];
    }
}
