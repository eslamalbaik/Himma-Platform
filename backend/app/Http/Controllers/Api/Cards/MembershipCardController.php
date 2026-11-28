<?php

namespace App\Http\Controllers\Api\Cards;

use App\Http\Controllers\Controller;
use App\Http\Requests\Cards\MembershipHolderRequest;
use App\Http\Requests\Cards\MembershipIssueRequest;
use App\Http\Requests\Cards\MembershipReasonRequest;
use App\Http\Requests\Cards\MembershipRenewRequest;
use App\Models\MembershipCard;
use App\Models\MembershipCardLog;
use App\Models\Tenant;
use App\Models\User;
use App\Support\Audit;
use App\Support\Community;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;

// Staff manage the membership cards (`/admin/memberships`): issue, correct the holder, suspend, reactivate,
// renew and revoke. A card is never deleted: its history (and the codes already printed) stay.
class MembershipCardController extends Controller
{
    // Which stored statuses each action starts from, and where it leads (renew keeps the status).
    private const TRANSITIONS = [
        'suspend' => [['active'], 'suspended'],
        'reactivate' => [['suspended'], 'active'],
        'revoke' => [['active', 'suspended'], 'revoked'],
    ];

    // One block of figures per card type: each type has its own dashboard.
    public function stats(Request $request)
    {
        $now = now();
        $soon = $now->copy()->addDays(config('membership.expiring_days'));
        $since = $now->copy()->subDays(30);

        $cards = MembershipCard::query();
        Community::scope($cards, $request);

        $stats = [];
        foreach (MembershipCard::TYPES as $type) {
            $of = fn () => (clone $cards)->where('type', $type);
            $uses = fn (string $kind) => MembershipCardLog::query()->where('kind', $kind)->where('created_at', '>=', $since)
                ->whereHas('card', fn (Builder $q) => Community::scope($q, $request)->where('type', $type))->count();

            $stats[$type] = [
                'total' => $of()->count(),
                'active' => $of()->where('status', 'active')->where('expires_at', '>=', $now)->count(),
                'suspended' => $of()->where('status', 'suspended')->count(),
                'revoked' => $of()->where('status', 'revoked')->count(),
                'expired' => $of()->where('status', 'active')->where('expires_at', '<', $now)->count(),
                'expiringSoon' => $of()->where('status', 'active')->whereBetween('expires_at', [$now, $soon])->count(),
                'visits30' => $uses('visit'),
                'interactions30' => $uses('interaction'),
            ];
        }

        return $this->item($stats);
    }

    public function index(Request $request)
    {
        $query = MembershipCard::query();
        Community::scope($query, $request);

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function (Builder $q) use ($search) {
                $q->where('holder_name_ar', 'like', "%{$search}%")
                    ->orWhere('holder_name_en', 'like', "%{$search}%")
                    ->orWhere('holder_email', 'like', "%{$search}%")
                    ->orWhere('code', 'like', '%'.strtoupper($search).'%');
            });
        }

        if (in_array($type = $request->query('type'), MembershipCard::TYPES, true)) {
            $query->where('type', $type);
        }

        match ($request->query('status')) {
            'active' => $query->where('status', 'active')->where('expires_at', '>=', now()),
            'expired' => $query->where('status', 'active')->where('expires_at', '<', now()),
            'suspended' => $query->where('status', 'suspended'),
            'revoked' => $query->where('status', 'revoked'),
            default => null,
        };

        if ($request->boolean('expiringSoon')) {
            $query->where('status', 'active')->whereBetween('expires_at', [now(), now()->addDays(config('membership.expiring_days'))]);
        }

        return $this->paginated(
            $query->with(['user:id,cuid', 'tenant:id,cuid'])->orderByDesc('created_at')->orderByDesc('id')->paginate($this->perPage($request)),
            fn (MembershipCard $card) => $card->toAdminArray()
        );
    }

    public function show(MembershipCard $membership)
    {
        return $this->item($membership->load(['user:id,cuid', 'tenant:id,cuid'])->toAdminArray());
    }

    public function logs(Request $request, MembershipCard $membership)
    {
        return $this->paginated(
            $membership->logs()->with('actor:id,name_ar,name_en')->orderByDesc('created_at')->orderByDesc('id')->paginate($this->perPage($request)),
            fn (MembershipCardLog $log) => $log->toArray()
        );
    }

    public function store(MembershipIssueRequest $request)
    {
        $type = $request->input('type');
        $community = Community::current($request);

        $user = $request->filled('userId') ? User::where('cuid', $request->input('userId'))->first() : null;
        $tenant = $request->filled('tenantId') ? Tenant::where('cuid', $request->input('tenantId'))->first() : null;

        // Whoever holds the card belongs to the community it is issued in.
        if (($user && Community::isStaff($user)) || ($user && $user->community && $user->community !== $community)
            || ($tenant && $tenant->community !== $community)) {
            return $this->error('card_community_mismatch', 422);
        }

        // One live card of each type per account or organization (revoked ones do not count).
        $taken = MembershipCard::where('type', $type)->where('status', '!=', 'revoked')
            ->where(fn (Builder $q) => $q
                ->when($user, fn ($q) => $q->orWhere('user_id', $user->id))
                ->when($tenant, fn ($q) => $q->orWhere('tenant_id', $tenant->id)))
            ->when(! $user && ! $tenant, fn ($q) => $q->whereRaw('1 = 0'))
            ->exists();
        if ($taken) {
            return $this->error('card_already_issued', 422);
        }

        $days = (int) ($request->input('days') ?: config("membership.types.$type.validity_days"));

        $card = MembershipCard::create([
            'community' => $community,
            'type' => $type,
            'code' => MembershipCard::generateCode($type),
            'user_id' => $user?->id,
            'tenant_id' => $tenant?->id,
            'holder_name_ar' => $request->input('holderNameAr') ?: ($tenant?->name_ar ?? $user?->name_ar),
            'holder_name_en' => $request->input('holderNameEn') ?: ($tenant?->name_en ?? $user?->name_en),
            'holder_email' => $request->input('holderEmail') ? strtolower(trim($request->input('holderEmail'))) : $user?->email,
            'status' => 'active',
            'issued_at' => now(),
            'expires_at' => now()->addDays($days),
            'issued_by' => $request->user()->id,
        ]);

        $card->record('issued', $request->user(), [], ['days' => $days]);
        $this->audit($request, 'issued', $card);

        return $this->item($card->fresh(['user:id,cuid', 'tenant:id,cuid'])->toAdminArray(), 201);
    }

    public function update(MembershipHolderRequest $request, MembershipCard $membership)
    {
        $membership->update([
            'holder_name_ar' => $request->input('holderNameAr'),
            'holder_name_en' => $request->input('holderNameEn'),
            'holder_email' => $request->input('holderEmail') ? strtolower(trim($request->input('holderEmail'))) : null,
        ]);
        $this->audit($request, 'updated', $membership);

        return $this->item($membership->toAdminArray());
    }

    public function suspend(MembershipReasonRequest $request, MembershipCard $membership)
    {
        return $this->move($request, $membership, 'suspend', ['reason' => $request->input('reason')]);
    }

    public function revoke(MembershipReasonRequest $request, MembershipCard $membership)
    {
        return $this->move($request, $membership, 'revoke', ['reason' => $request->input('reason')]);
    }

    public function reactivate(Request $request, MembershipCard $membership)
    {
        return $this->move($request, $membership, 'reactivate');
    }

    // Adds days to the card's end date: from today if it already ended, else from its end date.
    public function renew(MembershipRenewRequest $request, MembershipCard $membership)
    {
        if ($membership->status === 'revoked') {
            return $this->error('invalid_card_transition', 422);
        }

        $days = (int) ($request->input('days') ?: config("membership.types.{$membership->type}.validity_days"));
        $from = $membership->expires_at->isPast() ? now() : $membership->expires_at;

        $membership->update([
            'expires_at' => $from->copy()->addDays($days),
            'last_renewed_at' => now(),
            'renewals_count' => $membership->renewals_count + 1,
        ]);
        $membership->record('renewed', $request->user(), [], ['days' => $days]);
        $this->audit($request, 'renewed', $membership, ['days' => $days]);

        return $this->item($membership->toAdminArray());
    }

    private function move(Request $request, MembershipCard $card, string $action, array $meta = [])
    {
        [$from, $to] = self::TRANSITIONS[$action];
        if (! in_array($card->status, $from, true)) {
            return $this->error('invalid_card_transition', 422);
        }

        $card->update([
            'status' => $to,
            'suspended_reason' => $action === 'reactivate' ? null : ($meta['reason'] ?? null),
            'suspended_at' => $action === 'suspend' ? now() : ($action === 'reactivate' ? null : $card->suspended_at),
        ]);

        $kind = ['suspend' => 'suspended', 'reactivate' => 'reactivated', 'revoke' => 'revoked'][$action];
        $card->record($kind, $request->user(), [], $meta);
        $this->audit($request, $kind, $card, $meta);

        return $this->item($card->toAdminArray());
    }

    // Audit rows hold the code and the type, never the holder's name or email.
    private function audit(Request $request, string $verb, MembershipCard $card, array $extra = []): void
    {
        Audit::log($request, [
            'action' => "membership_card.$verb",
            'actor' => $request->user(),
            'entity_type' => 'membership_card',
            'entity_id' => $card->cuid,
            'metadata' => ['code' => $card->code, 'type' => $card->type, 'status' => $card->status] + $extra,
        ]);
    }
}
