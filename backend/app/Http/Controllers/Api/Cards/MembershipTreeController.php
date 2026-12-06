<?php

namespace App\Http\Controllers\Api\Cards;

use App\Http\Controllers\Controller;
use App\Http\Requests\Cards\MembershipSubMemberRequest;
use App\Http\Requests\Cards\MembershipTransferRequest;
use App\Models\MembershipCard;
use App\Support\Community;
use App\Support\MembershipTree;
use Illuminate\Http\Request;

// The membership tree in the dashboard (`/admin/memberships/{id}`): the whole main membership a card belongs to,
// adding a sub-member under any card, moving a member with its branch (or making it a primary member) and
// exporting the tree. Staff see and act only inside their community (`community` middleware).
class MembershipTreeController extends Controller
{
    public function show(MembershipCard $membership)
    {
        $nodes = MembershipTree::nodes($membership);

        return $this->item([
            'focusId' => $membership->cuid,
            'rootId' => $nodes->first()->cuid,
            'nodes' => $nodes->map(fn (MembershipCard $card) => MembershipTree::nodeArray($card, $nodes))->values()->all(),
            'settings' => MembershipTree::settings(),
        ]);
    }

    public function store(MembershipSubMemberRequest $request, MembershipCard $membership)
    {
        $card = MembershipTree::issue($request, $membership);
        if (is_string($card)) {
            return $this->error($card, 422);
        }

        return $this->item($card->fresh(['user:id,cuid', 'tenant:id,cuid', 'parent'])->toAdminArray(), 201);
    }

    public function transfer(MembershipTransferRequest $request, MembershipCard $membership)
    {
        $to = $request->filled('parentId') ? MembershipCard::where('cuid', $request->input('parentId'))->first() : null;
        if ($to && ! Community::allows($request->user(), $to)) {
            return $this->error('invalid_tree_parent', 422);
        }

        $card = MembershipTree::transfer($request, $membership, $to, $request->input('relationship'));
        if (is_string($card)) {
            return $this->error($card, 422);
        }

        return $this->item($card->load(['user:id,cuid', 'tenant:id,cuid'])->toAdminArray());
    }

    public function export(Request $request, MembershipCard $membership)
    {
        $nodes = MembershipTree::nodes($membership);
        $root = $nodes->first();
        MembershipTree::audit($request, 'tree_exported', $root, ['members' => $nodes->count()]);

        // A download link carries no X-Community header: the headings follow the tree's own community.
        return MembershipTree::export($nodes, $root->community, "membership-tree-{$root->code}.csv");
    }
}
