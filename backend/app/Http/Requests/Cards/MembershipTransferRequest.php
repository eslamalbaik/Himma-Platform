<?php

namespace App\Http\Requests\Cards;

use App\Http\Requests\ApiRequest;
use Illuminate\Validation\Rule;

// Moving a member, with everything under it, under another card (`parentId`), or making it a primary member
// (`parentId` null, dashboard only). The relationship to the new card above it is optional and kept if left out.
class MembershipTransferRequest extends ApiRequest
{
    public function rules(): array
    {
        return [
            'parentId' => ['nullable', 'string', 'exists:membership_cards,cuid'],
            'relationship' => ['nullable', Rule::in(config('membership.tree.relationships'))],
        ];
    }

    protected function codes(): array
    {
        return ['parentId' => 'invalid_tree_parent', 'relationship' => 'invalid_relationship'];
    }
}
