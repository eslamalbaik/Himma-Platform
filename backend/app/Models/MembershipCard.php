<?php

namespace App\Models;

use App\Models\Concerns\HasCuid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

// A membership card: visitor, creator or institution. What the holder may do comes from the card's type
// (config/membership.php), never from the account's role. The code is unique; suspending, renewing and
// revoking a card are logged in `membership_card_logs` together with every use of it.
class MembershipCard extends Model
{
    use HasCuid;

    public const TYPES = ['visitor', 'creator', 'institution'];

    // Stored statuses. A card whose end date has passed is `expired` in what the API returns.
    public const STATUSES = ['active', 'suspended', 'revoked'];

    public const EFFECTIVE_STATUSES = ['active', 'suspended', 'revoked', 'expired'];

    // No 0/O, 1/I/L: a code read aloud or typed at a gate is not mistaken.
    private const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

    protected $fillable = [
        'community', 'type', 'code', 'user_id', 'tenant_id', 'holder_name_ar', 'holder_name_en', 'holder_email',
        'status', 'issued_at', 'expires_at', 'last_renewed_at', 'renewals_count', 'suspended_reason', 'suspended_at',
        'visits_count', 'interactions_count', 'last_used_at', 'issued_by',
    ];

    protected function casts(): array
    {
        return [
            'issued_at' => 'datetime',
            'expires_at' => 'datetime',
            'last_renewed_at' => 'datetime',
            'suspended_at' => 'datetime',
            'last_used_at' => 'datetime',
            'renewals_count' => 'integer',
            'visits_count' => 'integer',
            'interactions_count' => 'integer',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function tenant(): BelongsTo
    {
        return $this->belongsTo(Tenant::class);
    }

    public function logs(): HasMany
    {
        return $this->hasMany(MembershipCardLog::class);
    }

    // A new code such as HNV-7K3Q-M9XD: the type's prefix and eight random characters.
    public static function generateCode(string $type): string
    {
        do {
            $random = '';
            for ($i = 0; $i < 8; $i++) {
                $random .= self::ALPHABET[random_int(0, strlen(self::ALPHABET) - 1)];
            }
            $code = config("membership.types.$type.prefix").'-'.substr($random, 0, 4).'-'.substr($random, 4);
        } while (static::where('code', $code)->exists());

        return $code;
    }

    // Reads a code as people type or scan it: any case, spaces, or the whole address of the card's page.
    public static function normalizeCode(string $input): string
    {
        $input = preg_split('/[?#]/', trim($input))[0];
        if (str_contains($input, '/')) {
            $input = Str::afterLast(rtrim($input, '/'), '/');
        }

        return strtoupper(preg_replace('/\s+/', '', $input));
    }

    // Adds one line to the card's history.
    public function record(string $kind, ?User $actor = null, array $target = [], array $meta = []): MembershipCardLog
    {
        return $this->logs()->create([
            'kind' => $kind,
            'target_type' => $target['type'] ?? null,
            'target_cuid' => $target['id'] ?? null,
            'target_title' => $target['title'] ?? null,
            'actor_id' => $actor?->id,
            'meta' => $meta ?: null,
        ]);
    }

    public static function capabilitiesOf(string $type): array
    {
        return config("membership.types.$type.capabilities", []);
    }

    public function capabilities(): array
    {
        return self::capabilitiesOf($this->type);
    }

    public function can(string $capability): bool
    {
        return in_array($capability, $this->capabilities(), true);
    }

    public function effectiveStatus(): string
    {
        if ($this->status === 'active' && $this->expires_at->isPast()) {
            return 'expired';
        }

        return $this->status;
    }

    public function isValid(): bool
    {
        return $this->effectiveStatus() === 'active';
    }

    // Who holds the card. For a holder with an account these are copied from it when the card is issued.
    public function toHolderArray(): array
    {
        return [
            'nameAr' => $this->holder_name_ar,
            'nameEn' => $this->holder_name_en,
            'email' => $this->holder_email,
        ];
    }

    // What anyone who scans the card learns: whether it is valid and what kind it is. No name, no email.
    public function toPublicArray(): array
    {
        return [
            'code' => $this->code,
            'type' => $this->type,
            'status' => $this->effectiveStatus(),
            'valid' => $this->isValid(),
            'expiresAt' => $this->expires_at->toIso8601String(),
            'capabilities' => $this->capabilities(),
        ];
    }

    // The holder's own view of their card (`/me/cards`): the above plus their own details and use counters.
    public function toHolderViewArray(): array
    {
        return $this->toPublicArray() + [
            'id' => $this->cuid,
            'holder' => $this->toHolderArray(),
            'issuedAt' => $this->issued_at->toIso8601String(),
            'renewals' => $this->renewals_count,
            'visits' => $this->visits_count,
            'interactions' => $this->interactions_count,
            'lastUsedAt' => $this->last_used_at?->toIso8601String(),
        ];
    }

    public function toAdminArray(): array
    {
        return $this->toHolderViewArray() + [
            'community' => $this->community,
            'userId' => $this->user?->cuid,
            'tenantId' => $this->tenant?->cuid,
            'suspendedReason' => $this->suspended_reason,
            'suspendedAt' => $this->suspended_at?->toIso8601String(),
            'lastRenewedAt' => $this->last_renewed_at?->toIso8601String(),
            'createdAt' => $this->created_at?->toIso8601String(),
        ];
    }
}
