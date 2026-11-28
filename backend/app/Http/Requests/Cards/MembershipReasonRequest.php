<?php

namespace App\Http\Requests\Cards;

use App\Http\Requests\ApiRequest;

// Suspending or revoking a card needs a reason, kept in the card's history.
class MembershipReasonRequest extends ApiRequest
{
    public function rules(): array
    {
        return ['reason' => ['required', 'string', 'max:500']];
    }

    protected function codes(): array
    {
        return ['reason' => 'reason_required'];
    }
}
