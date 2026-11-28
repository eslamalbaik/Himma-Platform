<?php

namespace App\Http\Requests\Cards;

use App\Http\Requests\ApiRequest;

// Renewing a card adds `days` to its end date (the type's usual validity when left out).
class MembershipRenewRequest extends ApiRequest
{
    public function rules(): array
    {
        return ['days' => ['nullable', 'integer', 'min:1', 'max:1825']];
    }

    protected function codes(): array
    {
        return ['days' => 'invalid_card_days'];
    }
}
