<?php

namespace App\Http\Requests\Cards;

use App\Http\Requests\ApiRequest;
use App\Models\MembershipCard;
use Illuminate\Validation\Rule;

// A member adding a sub-member to their own branch (`/me/card`): a name, an optional email, the card type and the
// relationship. No account, organization or validity: those stay with the platform team.
class MyMembershipMemberRequest extends ApiRequest
{
    protected const BILINGUAL = ['holderName'];

    public function rules(): array
    {
        return [
            'type' => ['required', Rule::in(MembershipCard::TYPES)],
            'holderNameAr' => ['required', 'string', 'max:150'],
            'holderNameEn' => ['required', 'string', 'max:150'],
            'holderEmail' => ['nullable', 'email', 'max:150'],
            'relationship' => ['required', Rule::in(config('membership.tree.relationships'))],
        ];
    }

    protected function codes(): array
    {
        return [
            'type' => 'invalid_card_type',
            'holderNameAr' => 'invalid_card_holder', 'holderNameEn' => 'invalid_card_holder',
            'holderEmail' => 'invalid_email',
            'relationship' => 'invalid_relationship',
        ];
    }
}
