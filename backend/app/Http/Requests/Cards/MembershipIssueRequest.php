<?php

namespace App\Http\Requests\Cards;

use App\Http\Requests\ApiRequest;
use App\Models\MembershipCard;
use Illuminate\Validation\Rule;

// Issuing a card: its type and holder. A holder with an account (or an organization, for an institution card)
// gives the name and email; otherwise the form carries them (a visitor without an account).
class MembershipIssueRequest extends ApiRequest
{
    protected const BILINGUAL = ['holderName'];

    public function rules(): array
    {
        return [
            'type' => ['required', Rule::in(MembershipCard::TYPES)],
            'userId' => ['nullable', 'string', 'exists:users,cuid'],
            'tenantId' => ['nullable', 'string', 'exists:tenants,cuid'],
            'holderNameAr' => ['required_without_all:userId,tenantId', 'nullable', 'string', 'max:150'],
            'holderNameEn' => ['required_without_all:userId,tenantId', 'nullable', 'string', 'max:150'],
            'holderEmail' => ['nullable', 'email', 'max:150'],
            'days' => ['nullable', 'integer', 'min:1', 'max:1825'],
        ];
    }

    protected function codes(): array
    {
        return [
            'type' => 'invalid_card_type',
            'userId' => 'invalid_card_holder', 'tenantId' => 'invalid_card_holder',
            'holderNameAr' => 'invalid_card_holder', 'holderNameEn' => 'invalid_card_holder',
            'holderEmail' => 'invalid_email',
            'days' => 'invalid_card_days',
        ];
    }
}
