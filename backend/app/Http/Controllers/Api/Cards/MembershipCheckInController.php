<?php

namespace App\Http\Controllers\Api\Cards;

use App\Http\Controllers\Controller;
use App\Http\Requests\Cards\MembershipCheckInRequest;
use App\Models\Article;
use App\Models\Event;
use App\Models\LibraryItem;
use App\Models\MembershipCard;
use App\Support\Audit;
use App\Support\Community;
use Illuminate\Http\Request;

// A card used at the gate of an event or on a piece of content: staff scan or type the code, and the visit or
// interaction is written to the card's history. A refused card is written too (kind `scan`, result `rejected`).
class MembershipCheckInController extends Controller
{
    // The events a card can be used at right now (scheduled or live, in this community): the gate's choices.
    // Needs `read,cards` only, so staff who run the gate need no access to the events section.
    public function events(Request $request)
    {
        $events = Event::query()->whereIn('status', ['scheduled', 'live'])->orderBy('starts_at')->limit(100);
        Community::scope($events, $request);

        return $this->item($events->get()->map(fn (Event $e) => [
            'id' => $e->cuid, 'titleAr' => $e->title_ar, 'titleEn' => $e->title_en, 'status' => $e->status,
            'visibility' => $e->visibility, 'startsAt' => $e->starts_at?->toIso8601String(),
        ])->all());
    }

    public function store(MembershipCheckInRequest $request)
    {
        $card = MembershipCard::where('code', MembershipCard::normalizeCode($request->input('code')))->first();
        if (! $card || ! Community::allows($request->user(), $card) || $card->community !== Community::current($request)) {
            return $this->error('card_not_found', 404);
        }

        $type = $request->input('targetType');
        $target = $this->target($type, $request->input('targetId'), $card->community);
        if (! $target) {
            return $this->error('card_target_not_found', 404);
        }

        // Why the card is refused, if it is: not valid, no capability for this, or the event is not open to its type.
        $reason = match (true) {
            ! $card->isValid() => 'card_not_active',
            ! $card->can(config("membership.targets.$type")) => 'card_capability_denied',
            $type === 'event' && ! in_array($card->type, config('membership.event_access.'.$target['visibility'], []), true) => 'card_type_not_allowed',
            $type === 'event' && in_array($target['status'], ['draft', 'cancelled'], true) => 'event_not_open',
            default => null,
        };

        if ($reason) {
            $card->record('scan', $request->user(), $target, ['result' => 'rejected', 'reason' => $reason, 'status' => $card->effectiveStatus()]);

            return $this->error($reason, in_array($reason, ['card_not_active', 'event_not_open'], true) ? 422 : 403);
        }

        $kind = $request->input('kind');
        $log = $card->record($kind, $request->user(), $target, ['result' => 'accepted']);
        $card->increment($kind === 'visit' ? 'visits_count' : 'interactions_count', 1, ['last_used_at' => now()]);

        Audit::log($request, [
            'action' => "membership_card.$kind",
            'actor' => $request->user(),
            'entity_type' => 'membership_card',
            'entity_id' => $card->cuid,
            'metadata' => ['code' => $card->code, 'type' => $card->type, 'target' => $type, 'targetId' => $target['id']],
        ]);

        return $this->item(['card' => $card->fresh()->toAdminArray(), 'log' => $log->load('actor:id,name_ar,name_en')->toArray()], 201);
    }

    // The event, article or library item the card was used for, in the card's own community.
    private function target(string $type, string $cuid, string $community): ?array
    {
        return match ($type) {
            'event' => ($e = Event::where('cuid', $cuid)->where('community', $community)->first())
                ? ['type' => 'event', 'id' => $e->cuid, 'title' => $community === 'en' ? $e->title_en : $e->title_ar, 'visibility' => $e->visibility, 'status' => $e->status]
                : null,
            'article' => ($a = Article::where('cuid', $cuid)->where('language', $community)->where('status', 'published')->first())
                ? ['type' => 'article', 'id' => $a->cuid, 'title' => $a->title]
                : null,
            'library_item' => ($l = LibraryItem::where('cuid', $cuid)->where('community', $community)->where('status', 'published')->first())
                ? ['type' => 'library_item', 'id' => $l->cuid, 'title' => $l->title]
                : null,
            default => null,
        };
    }
}
