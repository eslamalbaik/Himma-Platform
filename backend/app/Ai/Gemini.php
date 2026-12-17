<?php

namespace App\Ai;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

// A thin client for Google Gemini's streamGenerateContent with structured (JSON) output. The key comes from
// `services.gemini.key` (GEMINI_API_KEY in backend/.env) and never leaves the server.
//
// Speed (owner's request, 2026-12-17: "answers in a fraction of a second"): the answer is streamed, so the browser
// can show it while it is written and a model that has not started answering within FIRST_CHUNK_SECONDS hands over
// to the next one; thinking is kept to the least each model allows; and an identical request (same model, prompt
// and schema) is answered from the cache for CACHE_HOURS.
class Gemini
{
    public static function configured(): bool
    {
        return filled(config('services.gemini.key'));
    }

    // Tried in turn when a model is overloaded (Gemini answers 500/503 "high demand", seen on 2026-12-06) or slow
    // to start, then the first of them once more. Only fast models (measured 2026-12-17): `gemini-flash-latest`,
    // once the last one, did not answer within 120 s.
    public const FALLBACK_MODELS = ['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite'];

    // The least thinking each model accepts (`gemini-flash-latest` refuses `minimal`). A model not listed thinks
    // as it likes.
    public const THINKING = [
        'gemini-3.5-flash' => 'minimal',
        'gemini-3.5-flash-lite' => 'minimal',
        'gemini-3.1-flash-lite' => 'minimal',
        'gemini-flash-latest' => 'low',
        'gemini-pro-latest' => 'low',
    ];

    // The whole run, every model included, stays under nginx's 120 s `fastcgi_read_timeout`.
    private const BUDGET_SECONDS = 100;

    // How long a model may stay silent (before its first words, or between two parts) while another one can still
    // be asked. The last model gets the rest of the budget.
    private const FIRST_CHUNK_SECONDS = 8;

    public const CACHE_HOURS = 24;

    /**
     * Asks $model for one JSON object that follows $schema (Gemini's OpenAPI subset: OBJECT, ARRAY, STRING, ...).
     * When the model is overloaded or slow to start, the next of FALLBACK_MODELS is asked. `$onText` receives the
     * answer's JSON text part by part as it arrives (`$onText(string $part, string $model)`); when another model
     * takes over, it starts again from the beginning. `$fresh` skips the cache.
     *
     * @return array{data: array, promptTokens: int, outputTokens: int, model: string, cached: bool}
     *
     * @throws AiException
     */
    public static function json(string $model, string $system, string $prompt, array $schema, ?callable $onText = null, bool $fresh = false): array
    {
        if (! self::configured()) {
            throw new AiException('ai_not_configured', 503);
        }

        $key = 'ai:answer:'.sha1(json_encode([$model, $system, $prompt, $schema]));
        if (! $fresh && is_array($cached = Cache::get($key))) {
            $onText && $onText(json_encode($cached['data'], JSON_UNESCAPED_UNICODE), $cached['model']);

            return ['cached' => true, 'promptTokens' => 0, 'outputTokens' => 0] + $cached;
        }

        @set_time_limit(self::BUDGET_SECONDS + 20);
        $deadline = microtime(true) + self::BUDGET_SECONDS;
        $error = new AiException('ai_failed', 502);
        $models = [...array_values(array_unique([$model, ...self::FALLBACK_MODELS])), self::FALLBACK_MODELS[0]];

        foreach ($models as $i => $candidate) {
            $left = (int) floor($deadline - microtime(true));
            if ($left < 10) {
                break;
            }
            $last = $i === count($models) - 1;
            try {
                $answer = self::ask($candidate, $system, $prompt, $schema, $deadline, $last ? $left : self::FIRST_CHUNK_SECONDS, $onText);
                Cache::put($key, ['model' => $answer['model'], 'data' => $answer['data']], now()->addHours(self::CACHE_HOURS));

                return $answer + ['cached' => false];
            } catch (AiException $e) {
                // Only a busy, slow or unreachable model is worth trying another one for.
                if (! in_array($e->errorCode, ['ai_busy', 'ai_timeout'], true)) {
                    throw $e;
                }
                $error = $e;
            }
        }

        throw new AiException($error->errorCode === 'ai_timeout' ? 'ai_failed' : $error->errorCode, $error->status);
    }

    private static function ask(string $model, string $system, string $prompt, array $schema, float $deadline, int $silence, ?callable $onText): array
    {
        $url = rtrim(config('services.gemini.url'), '/')."/models/{$model}:streamGenerateContent?alt=sse";
        $config = ['temperature' => 0.4, 'responseMimeType' => 'application/json', 'responseSchema' => $schema];
        if (isset(self::THINKING[$model])) {
            $config['thinkingConfig'] = ['thinkingLevel' => self::THINKING[$model]];
        }

        try {
            // A streamed request's `timeout` is the longest wait for the next bytes, not the whole run.
            $response = Http::withHeaders(['x-goog-api-key' => config('services.gemini.key')])
                ->withOptions(['stream' => true])
                ->connectTimeout(10)
                ->timeout(max(1, min($silence, (int) config('services.gemini.timeout', 90))))
                ->post($url, [
                    'systemInstruction' => ['parts' => [['text' => $system]]],
                    'contents' => [['role' => 'user', 'parts' => [['text' => $prompt]]]],
                    'generationConfig' => $config,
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

        $text = '';
        $usage = [];
        try {
            foreach (self::events($response->toPsrResponse()->getBody(), $deadline, $silence) as $event) {
                // Thinking models send their thoughts as parts marked `thought`; only the answer is kept.
                $part = collect($event['candidates'][0]['content']['parts'] ?? [])
                    ->reject(fn ($p) => $p['thought'] ?? false)->pluck('text')->implode('');
                $usage = $event['usageMetadata'] ?? $usage;
                if ($part !== '') {
                    $text .= $part;
                    $onText && $onText($part, $model);
                }
            }
        } catch (\RuntimeException) {
            // The stream stopped (silence or the run's budget) before the answer was complete.
            Log::warning("Gemini {$model} went silent for {$silence} s; ".mb_strlen($text).' characters received.');
            throw new AiException('ai_timeout', 504);
        }

        $data = json_decode($text, true);
        if (! is_array($data)) {
            throw new AiException('ai_failed', 502);
        }

        return [
            'model' => $model,
            'data' => $data,
            'promptTokens' => (int) ($usage['promptTokenCount'] ?? 0),
            'outputTokens' => (int) ($usage['candidatesTokenCount'] ?? 0) + (int) ($usage['thoughtsTokenCount'] ?? 0),
        ];
    }

    /**
     * The decoded events of a server-sent-events body (`data: {...}` blocks). A body that is plain JSON (one
     * response, or a list of them) is read as a whole.
     *
     * @throws \RuntimeException when the run's budget is spent or the stream is silent for `$silence` seconds
     */
    private static function events($body, float $deadline, int $silence): \Generator
    {
        // A body already in memory (a faked or repeated response) is read from its start.
        if ($body->isSeekable()) {
            $body->rewind();
        }
        $buffer = '';
        $sse = null;
        $heard = microtime(true);
        while (! $body->eof()) {
            $now = microtime(true);
            if ($now > $deadline || $now - $heard > $silence) {
                throw new \RuntimeException('timeout');
            }
            $read = $body->read(8192);
            if ($read !== '') {
                $heard = $now;
            }
            $buffer .= str_replace("\r", '', $read);
            $sse ??= $buffer === '' ? null : str_starts_with(ltrim($buffer), 'data:');
            while ($sse && ($end = strpos($buffer, "\n\n")) !== false) {
                $block = substr($buffer, 0, $end);
                $buffer = substr($buffer, $end + 2);
                $json = implode('', array_map(fn ($line) => ltrim(substr($line, 5)),
                    array_filter(explode("\n", $block), fn ($line) => str_starts_with($line, 'data:'))));
                if (is_array($event = json_decode($json, true))) {
                    yield $event;
                }
            }
        }
        if ($sse) {
            $buffer = preg_replace('/^data:\s*/m', '', trim($buffer));
        }
        $rest = json_decode(trim($buffer), true);
        if (is_array($rest)) {
            yield from array_is_list($rest) ? $rest : [$rest];
        }
    }
}
