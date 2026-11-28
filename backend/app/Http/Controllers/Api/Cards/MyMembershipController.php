<?php

namespace App\Http\Controllers\Api\Cards;

use App\Http\Controllers\Controller;
use App\Models\MembershipCard;
use App\Models\MembershipCardLog;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;

// A signed-in member's own cards (`/me/cards`): the ones issued to their account, and for an organization's
// admin the institution card of the organization. Each card comes with its latest history.
class MyMembershipController extends Controller
{
    public function index(Request $request)
    {
        $user = $request->user();

        $cards = MembershipCard::query()
            ->where(function (Builder $q) use ($user) {
                $q->where('user_id', $user->id);
                if ($user->role === 'tenant_admin' && $user->tenant_id) {
                    $q->orWhere(fn (Builder $q) => $q->where('tenant_id', $user->tenant_id)->where('type', 'institution'));
                }
            })
            ->where('status', '!=', 'revoked')
            ->orderBy('type')
            ->get();

        return $this->item($cards->map(fn (MembershipCard $card) => $card->toHolderViewArray() + [
            'history' => $card->logs()
                ->whereIn('kind', ['issued', 'renewed', 'suspended', 'reactivated', 'visit', 'interaction'])
                ->orderByDesc('created_at')->orderByDesc('id')->limit(15)->get()
                ->map(fn (MembershipCardLog $log) => [
                    'kind' => $log->kind, 'targetType' => $log->target_type, 'targetTitle' => $log->target_title,
                    'createdAt' => $log->created_at?->toIso8601String(),
                ])->values(),
        ])->values()->all());
    }
}
