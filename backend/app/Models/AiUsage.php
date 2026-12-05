<?php

namespace App\Models;

use App\Models\Concerns\HasCuid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

// One use of the AI Center (App\Ai\AiAssistant). Append-only: rows are never updated or deleted.
class AiUsage extends Model
{
    use HasCuid;

    public const UPDATED_AT = null;

    protected $fillable = [
        'community', 'user_id', 'article_id', 'task', 'source', 'model', 'status', 'error_code',
        'input_chars', 'prompt_tokens', 'output_tokens', 'duration_ms', 'result',
    ];

    protected function casts(): array
    {
        return ['result' => 'array'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function article(): BelongsTo
    {
        return $this->belongsTo(Article::class);
    }

    public function toApiArray(bool $withResult = false): array
    {
        return [
            'id' => $this->cuid,
            'community' => $this->community,
            'task' => $this->task,
            'source' => $this->source,
            'model' => $this->model,
            'status' => $this->status,
            'errorCode' => $this->error_code,
            'inputChars' => $this->input_chars,
            'promptTokens' => $this->prompt_tokens,
            'outputTokens' => $this->output_tokens,
            'durationMs' => $this->duration_ms,
            'user' => $this->user ? [
                'id' => $this->user->cuid, 'nameAr' => $this->user->name_ar, 'nameEn' => $this->user->name_en, 'email' => $this->user->email,
            ] : null,
            'article' => $this->article ? ['id' => $this->article->cuid, 'title' => $this->article->title] : null,
            'createdAt' => $this->created_at?->toIso8601String(),
        ] + ($withResult ? ['result' => $this->result] : []);
    }
}
