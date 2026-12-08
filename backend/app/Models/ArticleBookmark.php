<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

// An article a reader saved in the knowledge repository (المفضلة).
class ArticleBookmark extends Model
{
    public const UPDATED_AT = null;

    protected $fillable = ['user_id', 'article_id'];

    public function article(): BelongsTo
    {
        return $this->belongsTo(Article::class);
    }
}
