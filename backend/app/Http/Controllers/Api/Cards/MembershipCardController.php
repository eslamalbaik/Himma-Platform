<?php

namespace App\Http\Controllers\Api\Cards;

use App\Http\Controllers\Controller;
use App\Http\Requests\Cards\MembershipHolderRequest;
use App\Http\Requests\Cards\MembershipIssueRequest;
use App\Http\Requests\Cards\MembershipReasonRequest;
use App\Http\Requests\Cards\MembershipRenewRequest;
use App\Models\MembershipCard;
use App\Models\MembershipCardLog;
use App\Support\Community;
use App\Support\MembershipTree;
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
                'primary' => $of()->whereNull('parent_id')->count(),
                'sub' => $of()->whereNotNull('parent_id')->count(),
            ];
        }

        // The membership tree across the three types: all members, primary members, sub-members, the main
        // memberships that have sub-members and the deepest level reached.
        $stats['tree'] = [
            'total' => (clone $cards)->count(),
            'primary' => (clone $cards)->whereNull('parent_id')->count(),
            'sub' => (clone $cards)->whereNotNull('parent_id')->count(),
            'withSubMembers' => (clone $cards)->whereNotNull('parent_id')->distinct()->count('root_id'),
            'deepest' => (int) (clone $cards)->max('depth'),
        ];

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

        match ($request->query('level')) {
            'primary' => $query->whereNull('parent_id'),
            'sub' => $query->whereNotNull('parent_id'),
            default => null,
        };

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
            $query->with(['user:id,cuid', 'tenant:id,cuid', 'parent'])->orderByDesc('created_at')->orderByDesc('id')->paginate($this->perPage($request)),
            fn (MembershipCard $card) => $card->toAdminArray()
        );
    }

    public function show(MembershipCard $membership)
    {
        return $this->item($membership->load(['user:id,cuid', 'tenant:id,cuid', 'parent'])->toAdminArray());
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
        $card = MembershipTree::issue($request);
        if (is_string($card)) {
            return $this->error($card, 422);
        }

        return $this->item($card->fresh(['user:id,cuid', 'tenant:id,cuid', 'parent'])->toAdminArray(), 201);
    }

    public function update(MembershipHolderRequest $request, MembershipCard $membership)
    {
        $membership->update([
            'holder_name_ar' => $request->input('holderNameAr'),
            'holder_name_en' => $request->input('holderNameEn'),
            'holder_email' => $request->input('holderEmail') ? strtolower(trim($request->input('holderEmail'))) : null,
        ] + ($membership->isPrimary() || ! $request->filled('relationship') ? [] : ['relationship' => $request->input('relationship')]));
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

    private function audit(Request $request, string $verb, MembershipCard $card, array $extra = []): void
    {
        MembershipTree::audit($request, $verb, $card, $extra);
    }
}
