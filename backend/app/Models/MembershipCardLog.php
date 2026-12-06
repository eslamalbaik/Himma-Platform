<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

// One line of a membership card's history. Append-only, like the audit log: rows are never changed or removed
// (they go only when the card itself is deleted).
class MembershipCardLog extends Model
{
    public const UPDATED_AT = null;

    // What happened to the card, and how it was used.
    // `member_added` is written on the card a sub-member was added under, `transferred` on a card moved in the tree.
    public const KINDS = ['issued', 'renewed', 'suspended', 'reactivated', 'revoked', 'scan', 'visit', 'interaction', 'member_added', 'transferred'];

    public const USES = ['visit', 'interaction'];

    protected $fillable = ['membership_card_id', 'kind', 'target_type', 'target_cuid', 'target_title', 'actor_id', 'meta'];

    protected function casts(): array
    {
        return ['meta' => 'array', 'created_at' => 'datetime'];
    }

    public function card(): BelongsTo
    {
        return $this->belongsTo(MembershipCard::class, 'membership_card_id');
    }

    public function actor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'actor_id');
    }

    public function toArray(): array
    {
        return [
            'id' => $this->id,
            'kind' => $this->kind,
            'targetType' => $this->target_type,
            'targetId' => $this->target_cuid,
            'targetTitle' => $this->target_title,
            'actor' => $this->actor ? ['nameAr' => $this->actor->name_ar, 'nameEn' => $this->actor->name_en] : null,
            'meta' => $this->meta,
            'createdAt' => $this->created_at?->toIso8601String(),
        ];
    }
}
