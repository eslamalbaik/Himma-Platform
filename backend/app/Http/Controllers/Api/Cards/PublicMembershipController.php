<?php

namespace App\Http\Controllers\Api\Cards;

use App\Http\Controllers\Controller;
use App\Models\MembershipCard;

// What anyone learns by scanning a membership card's QR code: whether it is valid and what kind it is.
// No name and no email, and nothing is written (staff record uses at the gate: MembershipCheckInController).
class PublicMembershipController extends Controller
{
    public function show(string $code)
    {
        $card = MembershipCard::where('code', MembershipCard::normalizeCode($code))->first();
        if (! $card) {
            return $this->error('card_not_found', 404);
        }

        return $this->item($card->toPublicArray() + ['community' => $card->community]);
    }
}
