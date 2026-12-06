<?php

namespace App\Http\Requests\Cards;

use Illuminate\Validation\Rule;

// Adding a sub-member under a card in the dashboard: an issue request plus how the new member is related to the card
// above it. Which types may go under which card is checked against `membership.tree.child_types`.
class MembershipSubMemberRequest extends MembershipIssueRequest
{
    public function rules(): array
    {
        return parent::rules() + [
            'relationship' => ['required', Rule::in(config('membership.tree.relationships'))],
        ];
    }

    protected function codes(): array
    {
        return parent::codes() + ['relationship' => 'invalid_relationship'];
    }
}
