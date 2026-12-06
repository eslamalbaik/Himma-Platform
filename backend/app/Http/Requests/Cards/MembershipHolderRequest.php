<?php

namespace App\Http\Requests\Cards;

use App\Http\Requests\ApiRequest;
use Illuminate\Validation\Rule;

// Correcting who holds a card, and a sub-member's relationship. The type, the code and the account link do not
// change: issue a new card instead.
class MembershipHolderRequest extends ApiRequest
{
    protected const BILINGUAL = ['holderName'];

    public function rules(): array
    {
        return [
            'holderNameAr' => ['required', 'string', 'max:150'],
            'holderNameEn' => ['required', 'string', 'max:150'],
            'holderEmail' => ['nullable', 'email', 'max:150'],
            'relationship' => ['nullable', Rule::in(config('membership.tree.relationships'))],
        ];
    }

    protected function codes(): array
    {
        return [
            'holderNameAr' => 'invalid_card_holder', 'holderNameEn' => 'invalid_card_holder',
            'holderEmail' => 'invalid_email',
            'relationship' => 'invalid_relationship',
        ];
    }
}
