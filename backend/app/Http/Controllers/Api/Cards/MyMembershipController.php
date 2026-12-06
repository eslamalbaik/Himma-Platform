<?php

namespace App\Http\Controllers\Api\Cards;

use App\Http\Controllers\Controller;
use App\Http\Requests\Cards\MembershipHolderRequest;
use App\Http\Requests\Cards\MembershipTransferRequest;
use App\Http\Requests\Cards\MyMembershipMemberRequest;
use App\Models\MembershipCard;
use App\Models\MembershipCardLog;
use App\Support\MembershipTree;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;

// A signed-in member's own cards (`/me/cards`): the ones issued to their account, and for an organization's
// admin the institution card of the organization. Each card comes with its latest history.
// A member also manages their own branch of the membership tree: the cards under one of their cards (sub-members,
// theirs and so on). They add sub-members, correct them, move them inside the branch and export it, but never see
// or touch the cards above their own; a card outside their branch answers 404.
class MyMembershipController extends Controller
{
    public function index(Request $request)
    {
        $cards = $this->mine($request)->orderBy('type')->get();

        return $this->item($cards->map(fn (MembershipCard $card) => $card->toHolderViewArray() + [
            'level' => $card->isPrimary() ? 'primary' : 'sub',
            'relationship' => $card->relationship,
            'subMembers' => count($card->descendantIds()),
            'history' => $card->logs()
                ->whereIn('kind', ['issued', 'renewed', 'suspended', 'reactivated', 'visit', 'interaction', 'member_added', 'transferred'])
                ->orderByDesc('created_at')->orderByDesc('id')->limit(15)->get()
                ->map(fn (MembershipCardLog $log) => [
                    'kind' => $log->kind, 'targetType' => $log->target_type, 'targetTitle' => $log->target_title,
                    'createdAt' => $log->created_at?->toIso8601String(),
                ])->values(),
        ])->values()->all());
    }

    // The branch under one of the member's own cards.
    public function tree(Request $request, string $cuid)
    {
        $top = $this->mine($request)->where('cuid', $cuid)->first();
        if (! $top) {
            return $this->error('not_found', 404);
        }

        $nodes = MembershipTree::nodes($top, true);

        return $this->item([
            'focusId' => $top->cuid,
            'rootId' => $top->cuid,
            'nodes' => $nodes->map(fn (MembershipCard $card) => MembershipTree::nodeArray($card, $nodes))->values()->all(),
            'settings' => MembershipTree::settings() + [
                'canAdd' => (bool) config('membership.tree.members_can_add'),
                'canTransfer' => (bool) config('membership.tree.members_can_transfer'),
            ],
        ]);
    }

    public function store(MyMembershipMemberRequest $request, string $cuid)
    {
        if (! config('membership.tree.members_can_add')) {
            return $this->error('tree_adding_off', 403);
        }
        [$parent, $top] = $this->inBranch($request, $cuid);
        if (! $parent) {
            return $this->error('not_found', 404);
        }
        if (! $top->isValid()) {
            return $this->error('card_parent_inactive', 422);
        }

        $card = MembershipTree::issue($request, $parent, true);
        if (is_string($card)) {
            return $this->error($card, 422);
        }

        return $this->item($card->toHolderViewArray() + $card->toTreeArray(), 201);
    }

    // Corrects a sub-member's name, email or relationship. The member's own card is changed by the platform team.
    public function update(MembershipHolderRequest $request, string $cuid)
    {
        [$card, $top] = $this->inBranch($request, $cuid);
        if (! $card || $card->id === $top->id) {
            return $this->error('not_found', 404);
        }

        $card->update([
            'holder_name_ar' => $request->input('holderNameAr'),
            'holder_name_en' => $request->input('holderNameEn'),
            'holder_email' => $request->input('holderEmail') ? strtolower(trim($request->input('holderEmail'))) : null,
        ] + ($request->filled('relationship') ? ['relationship' => $request->input('relationship')] : []));
        MembershipTree::audit($request, 'updated', $card);

        return $this->item($card->toHolderViewArray() + $card->toTreeArray());
    }

    // Moves a sub-member, with its own branch, under another card of the same branch.
    public function transfer(MembershipTransferRequest $request, string $cuid)
    {
        if (! config('membership.tree.members_can_transfer')) {
            return $this->error('tree_transfer_off', 403);
        }
        [$card, $top] = $this->inBranch($request, $cuid);
        if (! $card || $card->id === $top->id) {
            return $this->error('not_found', 404);
        }

        $to = $request->filled('parentId') ? MembershipCard::where('cuid', $request->input('parentId'))->first() : null;
        if (! $to || ! $top->contains($to)) {
            return $this->error('invalid_tree_parent', 422);
        }

        $moved = MembershipTree::transfer($request, $card, $to, $request->input('relationship'));
        if (is_string($moved)) {
            return $this->error($moved, 422);
        }

        return $this->item($moved->toHolderViewArray() + $moved->toTreeArray());
    }

    public function export(Request $request, string $cuid)
    {
        $top = $this->mine($request)->where('cuid', $cuid)->first();
        if (! $top) {
            return $this->error('not_found', 404);
        }

        $nodes = MembershipTree::nodes($top, true);
        MembershipTree::audit($request, 'tree_exported', $top, ['members' => $nodes->count()]);

        return MembershipTree::export($nodes, $top->community, "membership-tree-{$top->code}.csv");
    }

    // The member's own live cards.
    private function mine(Request $request): Builder
    {
        $user = $request->user();

        return MembershipCard::query()
            ->where(function (Builder $q) use ($user) {
                $q->where('user_id', $user->id);
                if ($user->role === 'tenant_admin' && $user->tenant_id) {
                    $q->orWhere(fn (Builder $q) => $q->where('tenant_id', $user->tenant_id)->where('type', 'institution'));
                }
            })
            ->where('status', '!=', 'revoked');
    }

    // [the card, the member's own card it sits under (or is)], or [null, null] outside the member's branches.
    // When the member owns several cards on the way up, the highest one counts.
    private function inBranch(Request $request, string $cuid): array
    {
        $card = MembershipCard::where('cuid', $cuid)->first();
        if (! $card) {
            return [null, null];
        }

        $own = $this->mine($request)->pluck('id')->all();
        $top = null;
        for ($node = $card, $steps = 0; $node && $steps <= 100; $node = $node->parent, $steps++) {
            if (in_array($node->id, $own, true)) {
                $top = $node;
            }
        }

        return $top ? [$card, $top] : [null, null];
    }
}
