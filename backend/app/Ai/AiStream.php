<?php

namespace App\Ai;

use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

// Streams an AI run to the browser while the model writes it (owner's request, 2026-12-17: the wait felt endless).
// A request that accepts `text/event-stream` gets server-sent events, one JSON object each:
// `{type: "text", text}` a part of the answer's JSON text, `{type: "restart"}` another model took over and the text
// starts again, then `{type: "done", data}` (the same object the plain request answers in `data`) or
// `{type: "error", code}`. Checks that fail before the run still answer with their usual status and JSON error.
final class AiStream
{
    public static function wanted(Request $request): bool
    {
        return str_contains((string) $request->header('Accept'), 'text/event-stream');
    }

    /**
     * `$run(?callable $onText)` runs the task (App\Ai\AiAssistant::run with `$onText`), writes its audit row and
     * returns the answer, or throws AiException.
     */
    public static function response(callable $run): StreamedResponse
    {
        return response()->stream(function () use ($run) {
            $send = function (array $event) {
                echo 'data: '.json_encode($event, JSON_UNESCAPED_UNICODE)."\n\n";
                if (ob_get_level() > 0) {
                    @ob_flush();
                }
                flush();
            };

            $model = null;
            try {
                $answer = $run(function (string $part, string $from) use ($send, &$model) {
                    if ($model !== null && $from !== $model) {
                        $send(['type' => 'restart']);
                    }
                    $model = $from;
                    $send(['type' => 'text', 'text' => $part]);
                });
                $send(['type' => 'done', 'data' => $answer]);
            } catch (AiException $e) {
                $send(['type' => 'error', 'code' => $e->errorCode]);
            } catch (\Throwable $e) {
                report($e);
                $send(['type' => 'error', 'code' => 'ai_failed']);
            }
        }, 200, [
            'Content-Type' => 'text/event-stream; charset=UTF-8',
            // No proxy may hold the parts back: nginx (X-Accel-Buffering) and compression (no-transform).
            'Cache-Control' => 'no-cache, no-transform',
            'X-Accel-Buffering' => 'no',
        ]);
    }
}
