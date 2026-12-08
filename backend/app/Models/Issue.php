<?php

namespace App\Models;

use App\Models\Concerns\HasCuid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\DB;

// A magazine issue (العدد) that groups published articles.
class Issue extends Model
{
    use HasCuid;

    public const STATUSES = ['draft', 'published'];

    protected $fillable = ['community', 'number', 'title_ar', 'title_en', 'theme_ar', 'theme_en', 'cover_path', 'status', 'published_at'];

    protected function casts(): array
    {
        return [
            'number' => 'integer', 'published_at' => 'datetime', 'views' => 'integer', 'visitors' => 'integer',
            'downloads' => 'integer', 'pdf_size' => 'integer',
        ];
    }

    public function articles(): HasMany
    {
        return $this->hasMany(Article::class);
    }

    public function comments(): HasMany
    {
        return $this->hasMany(Comment::class);
    }

    // One more view, and one more visitor the first time this visitor opens the issue. The PDF and these
    // figures are not fillable: only their own endpoints change them.
    public function recordVisit(string $visitor): void
    {
        $this->increment('views');
        if (DB::table('issue_visits')->insertOrIgnore(['issue_id' => $this->id, 'visitor' => $visitor, 'created_at' => now()])) {
            $this->increment('visitors');
        }
    }

    public function coverUrl(): ?string
    {
        return $this->cover_path ? '/storage/'.$this->cover_path : null;
    }

    // What the public site shows about an issue.
    public function toReaderArray(): array
    {
        return [
            'number' => $this->number,
            'titleAr' => $this->title_ar,
            'titleEn' => $this->title_en,
            'themeAr' => $this->theme_ar,
            'themeEn' => $this->theme_en,
            'coverUrl' => $this->coverUrl(),
            'publishedAt' => optional($this->published_at)->toIso8601String(),
            'articlesCount' => $this->articles_count ?? null,
            'views' => $this->views,
            'visitors' => $this->visitors,
            'commentsCount' => $this->approved_comments_count ?? null,
            'hasPdf' => $this->pdf_path !== null,
        ];
    }

    public function toPublicArray(): array
    {
        return [
            'id' => $this->cuid,
            'community' => $this->community,
            'number' => $this->number,
            'titleAr' => $this->title_ar,
            'titleEn' => $this->title_en,
            'themeAr' => $this->theme_ar,
            'themeEn' => $this->theme_en,
            'status' => $this->status,
            'publishedAt' => optional($this->published_at)->toIso8601String(),
            'articlesCount' => $this->articles_count ?? null,
            'views' => $this->views,
            'visitors' => $this->visitors,
            'downloads' => $this->downloads,
            'commentsCount' => $this->comments_count ?? null,
            'pdfName' => $this->pdf_name,
            'pdfSize' => $this->pdf_size,
        ];
    }
}
