<?php

namespace Database\Seeders;

use App\Models\Event;
use App\Models\MembershipCard;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Database\Seeder;

// Local test membership cards in both communities: visitors (some suspended or expired), a creator card for the first
// members and an institution card for the first organizations, with a few visits, and a membership tree three levels
// deep under the first creator card. Safe to rerun: a card is matched by its holder (account, organization or email)
// and type.
class MembershipCardSeeder extends Seeder
{
    public function run(): void
    {
        $staff = User::where('role', 'super_admin')->first();

        foreach (['ar', 'en'] as $community) {
            $this->visitors($community, $staff);
            $this->creators($community, $staff);
            $this->institutions($community, $staff);
            $this->tree($community, $staff);
            $this->visits($community);
        }
    }

    private function visitors(string $community, ?User $staff): void
    {
        $names = $community === 'ar'
            ? [['سالم المنصوري', 'Salem Al Mansoori'], ['فاطمة الكعبي', 'Fatima Al Kaabi'], ['خالد الشامسي', 'Khalid Al Shamsi'], ['مريم النعيمي', 'Mariam Al Nuaimi']]
            : [['Daniel Brooks', 'Daniel Brooks'], ['Sara Hill', 'Sara Hill'], ['Omar Haddad', 'Omar Haddad'], ['Lena Fischer', 'Lena Fischer']];

        foreach ($names as $i => [$ar, $en]) {
            $card = $this->issue($community, 'visitor', ['holder_email' => 'visitor'.($i + 1)."-{$community}@himma.local"], [
                'holder_name_ar' => $ar, 'holder_name_en' => $en,
            ], $staff);

            // The third visitor is suspended, the fourth has ended.
            if ($i === 2) {
                $card->update(['status' => 'suspended', 'suspended_reason' => 'Lost card, a new one was issued.', 'suspended_at' => now()]);
            } elseif ($i === 3) {
                $card->update(['issued_at' => now()->subYear()->subDays(10), 'expires_at' => now()->subDays(10)]);
            }
        }
    }

    private function creators(string $community, ?User $staff): void
    {
        User::where('role', 'member')->where('community', $community)->orderBy('id')->limit(3)->get()->each(function (User $user) use ($community, $staff) {
            $this->issue($community, 'creator', ['user_id' => $user->id], [
                'holder_name_ar' => $user->name_ar, 'holder_name_en' => $user->name_en, 'holder_email' => $user->email,
            ], $staff);
        });
    }

    private function institutions(string $community, ?User $staff): void
    {
        Tenant::where('community', $community)->orderBy('id')->limit(3)->get()->each(function (Tenant $tenant) use ($community, $staff) {
            $this->issue($community, 'institution', ['tenant_id' => $tenant->id], [
                'holder_name_ar' => $tenant->name_ar, 'holder_name_en' => $tenant->name_en,
            ], $staff);
        });
    }

    // A family under the first creator: a spouse and a child, and the child's own sub-member.
    private function tree(string $community, ?User $staff): void
    {
        $top = MembershipCard::where('community', $community)->where('type', 'creator')->whereNull('parent_id')->orderBy('id')->first();
        if (! $top) {
            return;
        }

        $names = $community === 'ar'
            ? [['نورة', 'Noura', 'spouse'], ['يوسف', 'Yousef', 'child'], ['سلمى', 'Salma', 'child']]
            : [['Emma', 'Emma', 'spouse'], ['Adam', 'Adam', 'child'], ['Lily', 'Lily', 'child']];

        $cards = [];
        foreach ($names as $i => [$ar, $en, $relationship]) {
            $parent = $i === 2 ? $cards[1] : $top;
            $card = $this->issue($community, 'visitor', ['holder_email' => 'family'.($i + 1)."-{$community}@himma.local"], [
                'holder_name_ar' => $ar, 'holder_name_en' => $en, 'parent_id' => $parent->id, 'root_id' => $parent->root_id,
                'depth' => $parent->depth + 1, 'relationship' => $relationship,
            ], $staff);
            $cards[] = $card;
        }
    }

    private function issue(string $community, string $type, array $holder, array $attributes, ?User $staff): MembershipCard
    {
        $card = MembershipCard::where('type', $type)->where($holder)->first();
        if ($card) {
            return $card;
        }

        $card = MembershipCard::create($holder + $attributes + [
            'community' => $community,
            'type' => $type,
            'code' => MembershipCard::generateCode($type),
            'status' => 'active',
            'issued_at' => now()->subDays(30),
            'expires_at' => now()->addDays(config("membership.types.$type.validity_days") - 30),
            'issued_by' => $staff?->id,
        ]);
        $card->record('issued', $staff, [], ['days' => config("membership.types.$type.validity_days")]);

        return $card;
    }

    // A few visits and interactions at the community's first open event, for the dashboards' figures and the history.
    private function visits(string $community): void
    {
        $event = Event::where('community', $community)->where('visibility', 'public')->whereIn('status', ['scheduled', 'live', 'ended'])->orderBy('id')->first();
        if (! $event) {
            return;
        }

        MembershipCard::where('community', $community)->where('status', 'active')->where('expires_at', '>', now())->doesntHave('logs', 'and', fn ($q) => $q->where('kind', 'visit'))
            ->limit(6)->get()->each(function (MembershipCard $card) use ($event, $community) {
                $target = ['type' => 'event', 'id' => $event->cuid, 'title' => $community === 'en' ? $event->title_en : $event->title_ar];
                $card->record('visit', null, $target, ['result' => 'accepted']);
                $card->record('interaction', null, $target, ['result' => 'accepted']);
                $card->update(['visits_count' => 1, 'interactions_count' => 1, 'last_used_at' => now()]);
            });
    }
}
