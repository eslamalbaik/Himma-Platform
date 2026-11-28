<?php

namespace App\Http\Requests\Cards;

use App\Http\Requests\ApiRequest;

// Correcting who holds a card. The type, the code and the account link do not change: issue a new card instead.
class MembershipHolderRequest extends ApiRequest
{
    protected const BILINGUAL = ['holderName'];

    public function rules(): array
    {
        return [
            'holderNameAr' => ['required', 'string', 'max:150'],
            'holderNameEn' => ['required', 'string', 'max:150'],
            'holderEmail' => ['nullable', 'email', 'max:150'],
        ];
    }

    protected function codes(): array
    {
        return [
            'holderNameAr' => 'invalid_card_holder', 'holderNameEn' => 'invalid_card_holder',
            'holderEmail' => 'invalid_email',
        ];
    }
}
