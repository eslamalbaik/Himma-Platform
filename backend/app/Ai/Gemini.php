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

    // Tried in turn when a model is overloaded (Gemini answers 500/503 "high demand", seen on 2026-12-06).
    public const FALLBACK_MODELS = ['gemini-3.5-flash-lite', 'gemini-flash-latest'];

    // The whole run, every model included, stays under nginx's 120 s `fastcgi_read_timeout`.
    private const BUDGET_SECONDS = 100;

    /**
     * Asks $model for one JSON object that follows $schema (Gemini's OpenAPI subset: OBJECT, ARRAY, STRING, ...).
     * When the model is overloaded or times out, the next of FALLBACK_MODELS is asked.
     *
     * @return array{data: array, promptTokens: int, outputTokens: int, model: string}
     *
     * @throws AiException
     */
    public static function json(string $model, string $system, string $prompt, array $schema): array
    {
        if (! self::configured()) {
            throw new AiException('ai_not_configured', 503);
        }

        @set_time_limit(self::BUDGET_SECONDS + 20);
        $deadline = microtime(true) + self::BUDGET_SECONDS;
        $error = new AiException('ai_failed', 502);

        foreach (array_values(array_unique([$model, ...self::FALLBACK_MODELS])) as $candidate) {
            $left = (int) floor($deadline - microtime(true));
            if ($left < 10) {
                break;
            }
            try {
                return self::ask($candidate, $system, $prompt, $schema, min($left, (int) config('services.gemini.timeout', 90)));
            } catch (AiException $e) {
                // Only a busy or unreachable model is worth trying another one for.
                if (! in_array($e->errorCode, ['ai_busy', 'ai_timeout'], true)) {
                    throw $e;
                }
                $error = $e;
            }
        }

        throw new AiException($error->errorCode === 'ai_timeout' ? 'ai_failed' : $error->errorCode, $error->status);
    }

    private static function ask(string $model, string $system, string $prompt, array $schema, int $timeout): array
    {
        $url = rtrim(config('services.gemini.url'), '/')."/models/{$model}:generateContent";

        try {
            $response = Http::withHeaders(['x-goog-api-key' => config('services.gemini.key')])
                ->timeout($timeout)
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
            throw new AiException('ai_timeout', 504);
        }

        if ($response->status() === 429) {
            throw new AiException('ai_quota_exceeded', 429);
        }
        if ($response->failed()) {
            report(new \RuntimeException("Gemini {$model} ".$response->status().': '.substr($response->body(), 0, 500)));
            throw in_array($response->status(), [500, 502, 503, 504], true)
                ? new AiException('ai_busy', 503)
                : new AiException('ai_failed', 502);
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
            'model' => $model,
            'data' => $data,
            'promptTokens' => (int) $response->json('usageMetadata.promptTokenCount', 0),
            'outputTokens' => (int) $response->json('usageMetadata.candidatesTokenCount', 0)
                + (int) $response->json('usageMetadata.thoughtsTokenCount', 0),
        ];
    }
}
