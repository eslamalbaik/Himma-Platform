<?php

namespace App\Http\Requests\Cards;

use App\Http\Requests\ApiRequest;
use App\Models\MembershipCardLog;
use Illuminate\Validation\Rule;

// A card used at an event or on a piece of content: the code (or the address its QR code opens) and what it was used for.
class MembershipCheckInRequest extends ApiRequest
{
    public function rules(): array
    {
        return [
            'code' => ['required', 'string', 'max:200'],
            'kind' => ['required', Rule::in(MembershipCardLog::USES)],
            'targetType' => ['required', Rule::in(array_keys(config('membership.targets')))],
            'targetId' => ['required', 'string', 'max:40'],
        ];
    }

    protected function codes(): array
    {
        return [
            'code' => 'invalid_card_code',
            'kind' => 'invalid_card_use',
            'targetType' => 'invalid_card_target', 'targetId' => 'invalid_card_target',
        ];
    }
}
