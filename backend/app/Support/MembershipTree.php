<?php

namespace App\Support;

use App\Models\MembershipCard;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\StreamedResponse;

// The membership tree (مشجرة العضوية), shared by the dashboard (`/api/admin/memberships`) and the member's own
// branch (`/api/me/cards`): issuing a card (a primary member or a sub-member), moving a card with everything
// under it, reading a tree and exporting it. Methods that can refuse return an error code instead of a card.
class MembershipTree
{
    // Issues a card from the request: a primary member when $parent is null, else a sub-member under $parent.
    // A member adding to their own branch cannot pick an account or an organization: the card is linked to a
    // member account of the same community only when the email they typed belongs to one.
    public static function issue(Request $request, ?MembershipCard $parent = null, bool $byMember = false): MembershipCard|string
    {
        $type = $request->input('type');
        $community = $parent?->community ?? Community::current($request);
        $email = $request->input('holderEmail') ? strtolower(trim($request->input('holderEmail'))) : null;

        if ($byMember) {
            $tenant = null;
            $user = $email ? User::where('email', $email)->where('community', $community)->first() : null;
            if ($user && Community::isStaff($user)) {
                $user = null;
            }
        } else {
            $user = $request->filled('userId') ? User::where('cuid', $request->input('userId'))->first() : null;
            $tenant = $request->filled('tenantId') ? Tenant::where('cuid', $request->input('tenantId'))->first() : null;
        }

        // Whoever holds the card belongs to the community it is issued in.
        if (($user && Community::isStaff($user)) || ($user && $user->community && $user->community !== $community)
            || ($tenant && $tenant->community !== $community)) {
            return 'card_community_mismatch';
        }

        if ($parent && ($code = self::refuseUnder($parent, $type, 1))) {
            return $code;
        }

        // One live card of each type per account or organization (revoked ones do not count).
        $taken = MembershipCard::where('type', $type)->where('status', '!=', 'revoked')
            ->where(fn (Builder $q) => $q
                ->when($user, fn ($q) => $q->orWhere('user_id', $user->id))
                ->when($tenant, fn ($q) => $q->orWhere('tenant_id', $tenant->id)))
            ->when(! $user && ! $tenant, fn ($q) => $q->whereRaw('1 = 0'))
            ->exists();
        if ($taken) {
            return 'card_already_issued';
        }

        $days = (int) (($byMember ? null : $request->input('days')) ?: config("membership.types.$type.validity_days"));

        $card = MembershipCard::create([
            'community' => $community,
            'type' => $type,
            'code' => MembershipCard::generateCode($type),
            'user_id' => $user?->id,
            'tenant_id' => $tenant?->id,
            'parent_id' => $parent?->id,
            'root_id' => $parent?->root_id,
            'depth' => $parent ? $parent->depth + 1 : 0,
            'relationship' => $parent ? $request->input('relationship') : null,
            'holder_name_ar' => $request->input('holderNameAr') ?: ($tenant?->name_ar ?? $user?->name_ar),
            'holder_name_en' => $request->input('holderNameEn') ?: ($tenant?->name_en ?? $user?->name_en),
            'holder_email' => $email ?? $user?->email,
            'status' => 'active',
            'issued_at' => now(),
            'expires_at' => now()->addDays($days),
            'issued_by' => $request->user()->id,
        ]);

        $card->record('issued', $request->user(), [], ['days' => $days] + ($parent ? ['parent' => $parent->code] : []));
        $parent?->record('member_added', $request->user(), [], ['code' => $card->code]);
        self::audit($request, $parent ? 'sub_added' : 'issued', $card, $parent ? ['parent' => $parent->code] : []);

        return $card;
    }

    // Moves $card, with every card under it, under $to (or makes it a primary member when $to is null).
    public static function transfer(Request $request, MembershipCard $card, ?MembershipCard $to, ?string $relationship): MembershipCard|string
    {
        if ($to && $card->contains($to)) {
            return 'tree_cycle';
        }
        if ($to && $to->community !== $card->community) {
            return 'card_community_mismatch';
        }

        $ids = $card->descendantIds();
        $depth = $to ? $to->depth + 1 : 0;
        $delta = $depth - $card->depth;
        $lowest = max($card->depth, $ids ? (int) MembershipCard::whereIn('id', $ids)->max('depth') : 0) + $delta;

        if ($to && $to->id !== $card->parent_id && ($code = self::refuseUnder($to, $card->type, $lowest - $to->depth))) {
            return $code;
        }
        if ($lowest > config('membership.tree.max_depth')) {
            return 'tree_too_deep';
        }

        $from = $card->parent?->code;
        $rootId = $to ? $to->root_id : $card->id;

        DB::transaction(function () use ($card, $to, $ids, $delta, $rootId, $depth, $relationship) {
            $card->update([
                'parent_id' => $to?->id,
                'root_id' => $rootId,
                'depth' => $depth,
                'relationship' => $to ? ($relationship ?? $card->relationship) : null,
            ]);
            if ($ids) {
                MembershipCard::whereIn('id', $ids)->update(['root_id' => $rootId, 'depth' => DB::raw('depth + ('.$delta.')')]);
            }
        });

        $meta = ['from' => $from, 'to' => $to?->code, 'moved' => count($ids) + 1];
        $card->record('transferred', $request->user(), [], $meta);
        self::audit($request, 'transferred', $card, $meta);

        return $card->fresh('parent');
    }

    // Why a card of $type (with $levels levels including itself) cannot go under $parent, or null if it can.
    private static function refuseUnder(MembershipCard $parent, string $type, int $levels): ?string
    {
        if (! $parent->isValid()) {
            return 'card_parent_inactive';
        }
        if (! in_array($type, $parent->childTypes(), true)) {
            return 'tree_type_not_allowed';
        }
        if ($parent->depth + $levels > config('membership.tree.max_depth')) {
            return 'tree_too_deep';
        }
        if ($parent->children()->count() >= config('membership.tree.max_children')) {
            return 'tree_children_limit';
        }

        return null;
    }

    // The cards of a tree, parents before children: the whole main membership $top belongs to, or with
    // $branchOnly only $top and what is under it (a member sees their own branch, not the cards above it).
    public static function nodes(MembershipCard $top, bool $branchOnly = false): Collection
    {
        $cards = $branchOnly
            ? MembershipCard::whereIn('id', array_merge([$top->id], $top->descendantIds()))->get()
            : MembershipCard::where('root_id', $top->root_id)->get();

        $byParent = $cards->groupBy(fn (MembershipCard $card) => $card->parent_id ?? 0);
        $first = $branchOnly ? $top : $cards->firstWhere('id', $top->root_id);

        $ordered = collect();
        $walk = function (MembershipCard $card) use (&$walk, $byParent, $ordered) {
            $ordered->push($card);
            foreach (($byParent[$card->id] ?? collect())->sortBy('id') as $child) {
                $walk($child);
            }
        };
        $walk($first ?? $top);

        return $ordered;
    }

    public static function nodeArray(MembershipCard $card, Collection $nodes, bool $withEmail = true): array
    {
        $parent = $card->parent_id ? $nodes->firstWhere('id', $card->parent_id) : null;

        return [
            'id' => $card->cuid,
            'code' => $card->code,
            'community' => $card->community,
            'type' => $card->type,
            'status' => $card->effectiveStatus(),
            'valid' => $card->isValid(),
            'holder' => ['nameAr' => $card->holder_name_ar, 'nameEn' => $card->holder_name_en]
                + ($withEmail ? ['email' => $card->holder_email] : []),
            'parentId' => $parent?->cuid,
            'level' => $card->isPrimary() ? 'primary' : 'sub',
            'depth' => $card->depth,
            'relationship' => $card->relationship,
            'issuedAt' => $card->issued_at->toIso8601String(),
            'expiresAt' => $card->expires_at->toIso8601String(),
            'childTypes' => $card->childTypes(),
        ];
    }

    // What the tree screens need to offer the right choices.
    public static function settings(): array
    {
        return [
            'maxDepth' => config('membership.tree.max_depth'),
            'maxChildren' => config('membership.tree.max_children'),
            'relationships' => config('membership.tree.relationships'),
        ];
    }

    // The tree as a spreadsheet (CSV, UTF-8 with a BOM so Excel shows Arabic), headings in the community's language.
    public static function export(Collection $nodes, string $lang, string $filename): StreamedResponse
    {
        $t = fn (string $key) => Locales::t($lang, $key);
        $name = $lang === 'en' ? 'holder_name_en' : 'holder_name_ar';

        return response()->streamDownload(function () use ($nodes, $t, $name) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, array_map($t, [
                'membership.tree.export.code', 'membership.tree.export.name', 'membership.tree.export.email',
                'membership.tree.export.type', 'membership.tree.export.level', 'membership.tree.export.depth',
                'membership.tree.export.parent', 'membership.tree.export.relationship', 'membership.tree.export.status',
                'membership.tree.export.issuedAt', 'membership.tree.export.expiresAt',
            ]));
            foreach ($nodes as $card) {
                $parent = $card->parent_id ? $nodes->firstWhere('id', $card->parent_id) : null;
                fputcsv($out, [
                    $card->code,
                    str_repeat('  ', max(0, $card->depth - ($nodes->first()->depth ?? 0))).$card->$name,
                    $card->holder_email,
                    $t("membership.types.{$card->type}"),
                    $t('membership.tree.level.'.($card->isPrimary() ? 'primary' : 'sub')),
                    $card->depth,
                    $parent?->code,
                    $card->relationship ? $t("membership.tree.relationship.{$card->relationship}") : '',
                    $t('membership.status.'.$card->effectiveStatus()),
                    $card->issued_at->toDateString(),
                    $card->expires_at->toDateString(),
                ]);
            }
            fclose($out);
        }, $filename, ['Content-Type' => 'text/csv; charset=UTF-8', 'Cache-Control' => 'no-store']);
    }

    // Audit rows hold the code and the type, never the holder's name or email.
    public static function audit(Request $request, string $verb, MembershipCard $card, array $extra = []): void
    {
        Audit::log($request, [
            'action' => "membership_card.$verb",
            'actor' => $request->user(),
            'entity_type' => 'membership_card',
            'entity_id' => $card->cuid,
            'metadata' => ['code' => $card->code, 'type' => $card->type, 'status' => $card->status] + $extra,
        ]);
    }
}
