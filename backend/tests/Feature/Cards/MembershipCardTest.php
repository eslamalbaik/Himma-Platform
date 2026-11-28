<?php

namespace Tests\Feature\Cards;

use App\Models\AuditLog;
use App\Models\Event;
use App\Models\MembershipCard;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class MembershipCardTest extends TestCase
{
    use RefreshDatabase;

    private function payload(array $override = []): array
    {
        return $override + ['type' => 'visitor', 'holderNameAr' => 'سالم', 'holderNameEn' => 'Salem', 'holderEmail' => 'Salem@Example.com'];
    }

    private function issue(array $override = []): MembershipCard
    {
        $id = $this->postJson('/api/admin/memberships', $this->payload($override))->assertCreated()->json('data.id');

        return MembershipCard::where('cuid', $id)->firstOrFail();
    }

    private function card(array $attributes = []): MembershipCard
    {
        return MembershipCard::create($attributes + [
            'community' => 'ar', 'type' => 'visitor', 'code' => MembershipCard::generateCode($attributes['type'] ?? 'visitor'),
            'holder_name_ar' => 'سالم', 'holder_name_en' => 'Salem', 'status' => 'active',
            'issued_at' => now(), 'expires_at' => now()->addYear(),
        ]);
    }

    private function event(array $attributes = []): Event
    {
        return Event::factory()->status('scheduled')->create($attributes + ['community' => 'ar']);
    }

    public function test_permissions(): void
    {
        $this->getJson('/api/admin/memberships')->assertStatus(401);
        $this->postJson('/api/admin/memberships', $this->payload())->assertStatus(401);

        $this->signIn('finance');
        $this->getJson('/api/admin/memberships')->assertStatus(403);
        $this->getJson('/api/admin/memberships/stats')->assertStatus(403);

        $this->signIn('support');
        $this->getJson('/api/admin/memberships')->assertOk();
        $this->postJson('/api/admin/memberships', $this->payload())->assertStatus(403);

        $card = $this->card();
        $this->postJson("/api/admin/memberships/{$card->cuid}/suspend", ['reason' => 'x'])->assertStatus(403);
        $this->postJson('/api/admin/memberships/check-in', ['code' => $card->code, 'kind' => 'visit', 'targetType' => 'event', 'targetId' => 'x'])->assertStatus(403);

        $this->signIn('sales_manager');
        $this->postJson('/api/admin/memberships', $this->payload())->assertCreated();
    }

    public function test_issues_a_card_with_a_unique_code_a_history_row_and_an_audit_row(): void
    {
        $this->signIn('platform_editor');

        $response = $this->postJson('/api/admin/memberships', $this->payload(['type' => 'creator']))
            ->assertCreated()
            ->assertJsonPath('data.type', 'creator')
            ->assertJsonPath('data.status', 'active')
            ->assertJsonPath('data.valid', true)
            ->assertJsonPath('data.holder.email', 'salem@example.com')
            ->assertJsonPath('data.capabilities', config('membership.types.creator.capabilities'));

        $this->assertMatchesRegularExpression('/^HNC-[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/', $response->json('data.code'));
        $this->assertSame(now()->addDays(365)->toDateString(), substr($response->json('data.expiresAt'), 0, 10));

        $id = $response->json('data.id');
        $this->assertDatabaseHas('audit_logs', ['action' => 'membership_card.issued', 'entity_id' => $id]);
        $this->assertDatabaseHas('membership_card_logs', ['kind' => 'issued']);
        $this->assertStringNotContainsString('Salem', (string) AuditLog::where('entity_id', $id)->value('metadata'));

        $other = $this->postJson('/api/admin/memberships', $this->payload(['type' => 'creator', 'holderNameEn' => 'Other', 'holderNameAr' => 'آخر']))->json('data.code');
        $this->assertNotSame($response->json('data.code'), $other);
    }

    public function test_the_other_language_is_copied_when_only_one_is_sent(): void
    {
        $this->signIn();
        $this->postJson('/api/admin/memberships', ['type' => 'visitor', 'holderNameAr' => 'سالم'])
            ->assertCreated()->assertJsonPath('data.holder.nameEn', 'سالم');
    }

    public function test_a_holder_with_an_account_gives_the_name_and_email(): void
    {
        $this->signIn();
        $member = User::factory()->role('member')->create(['name_ar' => 'عائشة', 'name_en' => 'Aisha', 'email' => 'aisha@example.com']);

        $this->postJson('/api/admin/memberships', ['type' => 'creator', 'userId' => $member->cuid])
            ->assertCreated()
            ->assertJsonPath('data.holder.nameEn', 'Aisha')
            ->assertJsonPath('data.holder.email', 'aisha@example.com')
            ->assertJsonPath('data.userId', $member->cuid);

        // The same account cannot hold two live cards of one type, but can hold one of another type.
        $this->postJson('/api/admin/memberships', ['type' => 'creator', 'userId' => $member->cuid])
            ->assertStatus(422)->assertJsonPath('error.code', 'card_already_issued');
        $this->postJson('/api/admin/memberships', ['type' => 'visitor', 'userId' => $member->cuid])->assertCreated();
    }

    public function test_an_institution_card_takes_the_organization_name(): void
    {
        $this->signIn();
        $tenant = Tenant::factory()->create(['community' => 'ar', 'name_ar' => 'دار النشر', 'name_en' => 'Publishing House']);

        $this->postJson('/api/admin/memberships', ['type' => 'institution', 'tenantId' => $tenant->cuid])
            ->assertCreated()->assertJsonPath('data.holder.nameEn', 'Publishing House')->assertJsonPath('data.tenantId', $tenant->cuid);
    }

    public function test_a_holder_of_the_other_community_is_refused(): void
    {
        $this->signIn();
        $english = User::factory()->role('member')->create(['community' => 'en']);

        $this->postJson('/api/admin/memberships', ['type' => 'visitor', 'userId' => $english->cuid])
            ->assertStatus(422)->assertJsonPath('error.code', 'card_community_mismatch');

        $this->withHeader('X-Community', 'en')->postJson('/api/admin/memberships', ['type' => 'visitor', 'userId' => $english->cuid])->assertCreated()
            ->assertJsonPath('data.community', 'en');
    }

    public function test_validation_codes(): void
    {
        $this->signIn();

        $this->postJson('/api/admin/memberships', $this->payload(['type' => 'vip']))->assertStatus(422)->assertJsonPath('error.code', 'invalid_card_type');
        $this->postJson('/api/admin/memberships', ['type' => 'visitor'])->assertStatus(422)->assertJsonPath('error.code', 'invalid_card_holder');
        $this->postJson('/api/admin/memberships', $this->payload(['userId' => 'nobody']))->assertStatus(422)->assertJsonPath('error.code', 'invalid_card_holder');
        $this->postJson('/api/admin/memberships', $this->payload(['holderEmail' => 'nope']))->assertStatus(422)->assertJsonPath('error.code', 'invalid_email');
        $this->postJson('/api/admin/memberships', $this->payload(['days' => 0]))->assertStatus(422)->assertJsonPath('error.code', 'invalid_card_days');

        $card = $this->card();
        $this->postJson("/api/admin/memberships/{$card->cuid}/suspend", [])->assertStatus(422)->assertJsonPath('error.code', 'reason_required');
        $this->postJson("/api/admin/memberships/{$card->cuid}/renew", ['days' => 'x'])->assertStatus(422)->assertJsonPath('error.code', 'invalid_card_days');
        $this->putJson("/api/admin/memberships/{$card->cuid}", ['holderNameAr' => ''])->assertStatus(422)->assertJsonPath('error.code', 'invalid_card_holder');
    }

    public function test_the_holder_can_be_corrected(): void
    {
        $this->signIn();
        $card = $this->card();

        $this->putJson("/api/admin/memberships/{$card->cuid}", ['holderNameAr' => 'سالم أحمد', 'holderNameEn' => 'Salem Ahmed', 'holderEmail' => 'New@Example.com'])
            ->assertOk()->assertJsonPath('data.holder.nameEn', 'Salem Ahmed')->assertJsonPath('data.holder.email', 'new@example.com')
            ->assertJsonPath('data.code', $card->code);
        $this->assertDatabaseHas('audit_logs', ['action' => 'membership_card.updated', 'entity_id' => $card->cuid]);
    }

    public function test_suspend_reactivate_and_revoke(): void
    {
        $this->signIn();
        $card = $this->card();

        $this->postJson("/api/admin/memberships/{$card->cuid}/reactivate")->assertStatus(422)->assertJsonPath('error.code', 'invalid_card_transition');

        $this->postJson("/api/admin/memberships/{$card->cuid}/suspend", ['reason' => 'Lost'])
            ->assertOk()->assertJsonPath('data.status', 'suspended')->assertJsonPath('data.valid', false)->assertJsonPath('data.suspendedReason', 'Lost');
        $this->assertDatabaseHas('audit_logs', ['action' => 'membership_card.suspended', 'entity_id' => $card->cuid]);
        $this->postJson("/api/admin/memberships/{$card->cuid}/suspend", ['reason' => 'Again'])->assertStatus(422);

        $this->postJson("/api/admin/memberships/{$card->cuid}/reactivate")
            ->assertOk()->assertJsonPath('data.status', 'active')->assertJsonPath('data.valid', true)->assertJsonPath('data.suspendedReason', null);

        $this->postJson("/api/admin/memberships/{$card->cuid}/revoke", ['reason' => 'Abuse'])->assertOk()->assertJsonPath('data.status', 'revoked');
        $this->postJson("/api/admin/memberships/{$card->cuid}/reactivate")->assertStatus(422);
        $this->postJson("/api/admin/memberships/{$card->cuid}/renew")->assertStatus(422)->assertJsonPath('error.code', 'invalid_card_transition');

        $this->assertSame(['issued' => 0, 'suspended' => 1, 'reactivated' => 1, 'revoked' => 1], collect(['issued', 'suspended', 'reactivated', 'revoked'])
            ->mapWithKeys(fn ($kind) => [$kind => $card->logs()->where('kind', $kind)->count()])->all());
    }

    public function test_renewing_adds_days_to_the_end_date_or_starts_from_today_when_it_ended(): void
    {
        $this->signIn();

        $live = $this->card(['expires_at' => now()->addDays(10)]);
        $this->postJson("/api/admin/memberships/{$live->cuid}/renew", ['days' => 30])->assertOk()->assertJsonPath('data.renewals', 1);
        $this->assertEquals(now()->addDays(40)->toDateString(), $live->fresh()->expires_at->toDateString());
        $this->assertDatabaseHas('audit_logs', ['action' => 'membership_card.renewed', 'entity_id' => $live->cuid]);

        $ended = $this->card(['expires_at' => now()->subDays(5)]);
        $this->getJson("/api/admin/memberships/{$ended->cuid}")->assertJsonPath('data.status', 'expired')->assertJsonPath('data.valid', false);
        $this->postJson("/api/admin/memberships/{$ended->cuid}/renew")->assertOk()->assertJsonPath('data.status', 'active')->assertJsonPath('data.valid', true);
        $this->assertEquals(now()->addDays(365)->toDateString(), $ended->fresh()->expires_at->toDateString());
    }

    public function test_the_list_filters_and_the_stats_per_type(): void
    {
        $this->signIn();
        $this->card(['type' => 'visitor']);
        $this->card(['type' => 'visitor', 'status' => 'suspended']);
        $this->card(['type' => 'creator', 'expires_at' => now()->subDay()]);
        $this->card(['type' => 'creator', 'expires_at' => now()->addDays(5), 'holder_name_en' => 'Zed']);
        $this->card(['type' => 'institution', 'community' => 'en']);

        $this->getJson('/api/admin/memberships')->assertOk()->assertJsonPath('meta.total', 4);
        $this->getJson('/api/admin/memberships?type=creator')->assertJsonPath('meta.total', 2);
        $this->getJson('/api/admin/memberships?status=expired')->assertJsonPath('meta.total', 1);
        $this->getJson('/api/admin/memberships?status=suspended')->assertJsonPath('meta.total', 1);
        $this->getJson('/api/admin/memberships?status=active')->assertJsonPath('meta.total', 2);
        $this->getJson('/api/admin/memberships?expiringSoon=1')->assertJsonPath('meta.total', 1);
        $this->getJson('/api/admin/memberships?search=Zed')->assertJsonPath('meta.total', 1);

        $this->getJson('/api/admin/memberships/stats')->assertOk()
            ->assertJsonPath('data.visitor.total', 2)->assertJsonPath('data.visitor.active', 1)->assertJsonPath('data.visitor.suspended', 1)
            ->assertJsonPath('data.creator.expired', 1)->assertJsonPath('data.creator.expiringSoon', 1)
            ->assertJsonPath('data.institution.total', 0);
    }

    public function test_staff_limited_to_one_community_cannot_open_the_others_cards(): void
    {
        $english = $this->card(['community' => 'en']);

        $this->signIn('platform_editor', ['community' => 'ar']);
        $this->getJson("/api/admin/memberships/{$english->cuid}")->assertStatus(404);
        $this->postJson("/api/admin/memberships/{$english->cuid}/suspend", ['reason' => 'x'])->assertStatus(404);
        $this->getJson('/api/admin/memberships')->assertJsonPath('meta.total', 0);
    }

    public function test_check_in_records_a_visit_and_counts_it(): void
    {
        $this->signIn('sales_manager');
        $card = $this->card(['type' => 'creator']);
        $event = $this->event(['visibility' => 'members']);

        $this->postJson('/api/admin/memberships/check-in', ['code' => strtolower($card->code), 'kind' => 'visit', 'targetType' => 'event', 'targetId' => $event->cuid])
            ->assertCreated()
            ->assertJsonPath('data.log.kind', 'visit')->assertJsonPath('data.log.targetId', $event->cuid)
            ->assertJsonPath('data.card.visits', 1);

        // The address its QR code opens works too.
        $this->postJson('/api/admin/memberships/check-in', ['code' => "https://hinnah.ae/m/{$card->code}/?x=1", 'kind' => 'interaction', 'targetType' => 'event', 'targetId' => $event->cuid])
            ->assertCreated()->assertJsonPath('data.card.interactions', 1);

        $this->assertNotNull($card->fresh()->last_used_at);
        $this->assertDatabaseHas('audit_logs', ['action' => 'membership_card.visit', 'entity_id' => $card->cuid]);
        $this->getJson("/api/admin/memberships/{$card->cuid}/logs")->assertOk()->assertJsonPath('meta.total', 2)->assertJsonPath('data.0.kind', 'interaction');
    }

    public function test_check_in_refuses_cards_that_may_not_enter_and_writes_the_attempt(): void
    {
        $this->signIn();
        $event = $this->event(['visibility' => 'members']);
        $body = fn (MembershipCard $card, $target = null) => ['code' => $card->code, 'kind' => 'visit', 'targetType' => 'event', 'targetId' => $target ?? $event->cuid];

        // A visitor card is not enough for an event of members.
        $visitor = $this->card(['type' => 'visitor']);
        $this->postJson('/api/admin/memberships/check-in', $body($visitor))->assertStatus(403)->assertJsonPath('error.code', 'card_type_not_allowed');

        $suspended = $this->card(['type' => 'creator', 'status' => 'suspended']);
        $this->postJson('/api/admin/memberships/check-in', $body($suspended))->assertStatus(422)->assertJsonPath('error.code', 'card_not_active');

        $expired = $this->card(['type' => 'creator', 'expires_at' => now()->subDay()]);
        $this->postJson('/api/admin/memberships/check-in', $body($expired))->assertStatus(422)->assertJsonPath('error.code', 'card_not_active');

        $institutional = $this->event(['visibility' => 'institutional']);
        $creator = $this->card(['type' => 'creator']);
        $this->postJson('/api/admin/memberships/check-in', $body($creator, $institutional->cuid))->assertStatus(403);

        $draft = Event::factory()->create(['community' => 'ar', 'visibility' => 'public']);
        $this->postJson('/api/admin/memberships/check-in', $body($creator, $draft->cuid))->assertStatus(422)->assertJsonPath('error.code', 'event_not_open');

        $this->assertDatabaseHas('membership_card_logs', ['membership_card_id' => $visitor->id, 'kind' => 'scan']);
        $this->assertSame('rejected', $visitor->logs()->first()->meta['result']);
        $this->assertSame(0, $visitor->fresh()->visits_count);
    }

    public function test_the_gate_lists_open_events_of_its_community_without_access_to_the_events_section(): void
    {
        $this->signIn('sales_manager');
        $open = $this->event();
        $this->event(['community' => 'en']);
        Event::factory()->create(['community' => 'ar']); // a draft
        $this->getJson('/api/admin/events')->assertStatus(403);

        $this->getJson('/api/admin/memberships/events')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $open->cuid);
    }

    public function test_check_in_not_found_cases_and_validation(): void
    {
        $this->signIn();
        $event = $this->event();
        $card = $this->card();

        $this->postJson('/api/admin/memberships/check-in', ['code' => 'HNV-NONE-NONE', 'kind' => 'visit', 'targetType' => 'event', 'targetId' => $event->cuid])
            ->assertStatus(404)->assertJsonPath('error.code', 'card_not_found');
        $this->postJson('/api/admin/memberships/check-in', ['code' => $card->code, 'kind' => 'visit', 'targetType' => 'event', 'targetId' => 'missing'])
            ->assertStatus(404)->assertJsonPath('error.code', 'card_target_not_found');

        // An event of the other community is not found for a card of this one.
        $english = $this->event(['community' => 'en']);
        $this->postJson('/api/admin/memberships/check-in', ['code' => $card->code, 'kind' => 'visit', 'targetType' => 'event', 'targetId' => $english->cuid])->assertStatus(404);

        $this->postJson('/api/admin/memberships/check-in', ['kind' => 'visit', 'targetType' => 'event', 'targetId' => $event->cuid])->assertStatus(422)->assertJsonPath('error.code', 'invalid_card_code');
        $this->postJson('/api/admin/memberships/check-in', ['code' => $card->code, 'kind' => 'dance', 'targetType' => 'event', 'targetId' => $event->cuid])->assertJsonPath('error.code', 'invalid_card_use');
        $this->postJson('/api/admin/memberships/check-in', ['code' => $card->code, 'kind' => 'visit', 'targetType' => 'planet', 'targetId' => 'x'])->assertJsonPath('error.code', 'invalid_card_target');
    }

    public function test_the_public_page_shows_validity_and_no_personal_data(): void
    {
        $card = $this->card(['type' => 'creator', 'holder_email' => 'secret@example.com']);

        $response = $this->getJson('/api/public/membership/'.strtolower($card->code))
            ->assertOk()->assertJsonPath('data.type', 'creator')->assertJsonPath('data.valid', true)->assertJsonPath('data.status', 'active');
        $this->assertStringNotContainsString('Salem', $response->getContent());
        $this->assertStringNotContainsString('secret@example.com', $response->getContent());

        $card->update(['status' => 'suspended']);
        $this->getJson("/api/public/membership/{$card->code}")->assertJsonPath('data.valid', false)->assertJsonPath('data.status', 'suspended');

        $this->getJson('/api/public/membership/HNV-NONE-NONE')->assertStatus(404)->assertJsonPath('error.code', 'card_not_found');
        $this->assertSame(0, $card->logs()->count());
    }

    public function test_a_member_sees_only_their_own_cards(): void
    {
        $me = $this->signIn('member');
        $other = User::factory()->role('member')->create();
        $mine = $this->card(['type' => 'creator', 'user_id' => $me->id]);
        $this->card(['type' => 'creator', 'user_id' => $other->id]);
        $this->card(['type' => 'visitor', 'user_id' => $me->id, 'status' => 'revoked']);
        $mine->record('visit', null, ['type' => 'event', 'id' => 'e1', 'title' => 'Book fair']);

        $response = $this->getJson('/api/me/cards')->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.code', $mine->code)->assertJsonPath('data.0.history.0.targetTitle', 'Book fair');
        $this->assertArrayNotHasKey('actor', $response->json('data.0.history.0'));

        // Staff routes stay closed to members.
        $this->getJson('/api/admin/memberships')->assertStatus(403);
    }

    public function test_an_organization_admin_sees_the_institution_card_of_the_organization(): void
    {
        $tenant = Tenant::factory()->create(['community' => 'ar']);
        $admin = $this->signIn('tenant_admin', ['tenant_id' => $tenant->id]);
        $this->card(['type' => 'institution', 'tenant_id' => $tenant->id]);
        $this->card(['type' => 'institution', 'tenant_id' => Tenant::factory()->create()->id]);

        $this->getJson('/api/me/cards')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.type', 'institution');
        $this->assertSame($admin->tenant_id, $tenant->id);

        auth()->forgetGuards();
        $this->getJson('/api/me/cards')->assertStatus(401);
    }
}
