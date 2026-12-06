<?php

namespace Tests\Feature\Cards;

use App\Http\Middleware\EnsureApiUser;
use App\Models\AuditLog;
use App\Models\MembershipCard;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class MembershipTreeTest extends TestCase
{
    use RefreshDatabase;

    private function card(array $attributes = []): MembershipCard
    {
        return MembershipCard::create($attributes + [
            'community' => 'ar', 'type' => 'visitor', 'code' => MembershipCard::generateCode($attributes['type'] ?? 'visitor'),
            'holder_name_ar' => 'سالم', 'holder_name_en' => 'Salem', 'status' => 'active',
            'issued_at' => now(), 'expires_at' => now()->addYear(),
        ]);
    }

    private function under(MembershipCard $parent, array $attributes = []): MembershipCard
    {
        return $this->card($attributes + [
            'type' => $parent->type, 'parent_id' => $parent->id, 'root_id' => $parent->root_id,
            'depth' => $parent->depth + 1, 'relationship' => 'child', 'community' => $parent->community,
        ]);
    }

    private function actAs(User $user): void
    {
        $user = $user->fresh();
        $this->actingAs($user)->withSession([EnsureApiUser::SESSION_TOKEN_VERSION => $user->token_version]);
    }

    private function sub(array $override = []): array
    {
        return $override + ['type' => 'visitor', 'holderNameAr' => 'ليلى', 'relationship' => 'child'];
    }

    public function test_permissions(): void
    {
        $root = $this->card();

        $this->getJson("/api/admin/memberships/{$root->cuid}/tree")->assertStatus(401);
        $this->postJson("/api/admin/memberships/{$root->cuid}/members", $this->sub())->assertStatus(401);
        $this->getJson("/api/me/cards/{$root->cuid}/tree")->assertStatus(401);

        $this->signIn('finance');
        $this->getJson("/api/admin/memberships/{$root->cuid}/tree")->assertStatus(403);

        $this->signIn('support');
        $this->getJson("/api/admin/memberships/{$root->cuid}/tree")->assertOk();
        $this->postJson("/api/admin/memberships/{$root->cuid}/members", $this->sub())->assertStatus(403);
        $this->postJson("/api/admin/memberships/{$root->cuid}/transfer", ['parentId' => null])->assertStatus(403);

        $this->signIn('sales_manager');
        $this->postJson("/api/admin/memberships/{$root->cuid}/members", $this->sub())->assertCreated();
    }

    public function test_a_primary_member_heads_its_own_main_membership(): void
    {
        $this->signIn();
        $id = $this->postJson('/api/admin/memberships', ['type' => 'visitor', 'holderNameAr' => 'سالم'])->assertCreated()
            ->assertJsonPath('data.level', 'primary')->assertJsonPath('data.depth', 0)->assertJsonPath('data.parentId', null)
            ->json('data.id');

        $card = MembershipCard::where('cuid', $id)->first();
        $this->assertSame($card->id, $card->root_id);
    }

    public function test_sub_members_go_down_many_levels_with_a_log_and_an_audit_row(): void
    {
        $this->signIn();
        $root = $this->card(['type' => 'creator']);

        $child = $this->postJson("/api/admin/memberships/{$root->cuid}/members", $this->sub(['type' => 'creator', 'relationship' => 'spouse']))
            ->assertCreated()
            ->assertJsonPath('data.level', 'sub')->assertJsonPath('data.depth', 1)->assertJsonPath('data.parentId', $root->cuid)
            ->assertJsonPath('data.relationship', 'spouse')->assertJsonPath('data.community', 'ar')
            ->json('data.id');

        $grandchild = $this->postJson("/api/admin/memberships/{$child}/members", $this->sub())
            ->assertCreated()->assertJsonPath('data.depth', 2)->json('data.id');

        $this->assertSame($root->id, MembershipCard::where('cuid', $grandchild)->value('root_id'));
        $this->assertDatabaseHas('membership_card_logs', ['membership_card_id' => $root->id, 'kind' => 'member_added']);
        $this->assertDatabaseHas('audit_logs', ['action' => 'membership_card.sub_added', 'entity_id' => $grandchild]);
        $this->assertStringNotContainsString('ليلى', (string) AuditLog::where('entity_id', $grandchild)->value('metadata'));

        // The whole main membership, parents before children, from any card in it.
        $this->getJson("/api/admin/memberships/{$grandchild}/tree")->assertOk()
            ->assertJsonPath('data.rootId', $root->cuid)
            ->assertJsonPath('data.focusId', $grandchild)
            ->assertJsonCount(3, 'data.nodes')
            ->assertJsonPath('data.nodes.0.id', $root->cuid)
            ->assertJsonPath('data.nodes.2.parentId', $child);
    }

    public function test_what_may_go_under_a_card_is_limited(): void
    {
        $this->signIn();
        $visitor = $this->card();

        $this->postJson("/api/admin/memberships/{$visitor->cuid}/members", $this->sub(['type' => 'creator']))
            ->assertStatus(422)->assertJsonPath('error.code', 'tree_type_not_allowed');
        $this->postJson("/api/admin/memberships/{$visitor->cuid}/members", $this->sub(['relationship' => 'boss']))
            ->assertStatus(422)->assertJsonPath('error.code', 'invalid_relationship');

        $suspended = $this->card(['status' => 'suspended']);
        $this->postJson("/api/admin/memberships/{$suspended->cuid}/members", $this->sub())
            ->assertStatus(422)->assertJsonPath('error.code', 'card_parent_inactive');

        config(['membership.tree.max_depth' => 2]);
        $deep = $this->under($this->under($visitor));
        $this->postJson("/api/admin/memberships/{$deep->cuid}/members", $this->sub())
            ->assertStatus(422)->assertJsonPath('error.code', 'tree_too_deep');

        config(['membership.tree.max_children' => 1]);
        $this->postJson("/api/admin/memberships/{$visitor->cuid}/members", $this->sub())
            ->assertStatus(422)->assertJsonPath('error.code', 'tree_children_limit');
    }

    public function test_a_member_moves_with_its_branch(): void
    {
        $this->signIn();
        $a = $this->card();
        $b = $this->card();
        $child = $this->under($a);
        $grandchild = $this->under($child);

        $this->postJson("/api/admin/memberships/{$child->cuid}/transfer", ['parentId' => $b->cuid, 'relationship' => 'sibling'])
            ->assertOk()->assertJsonPath('data.parentId', $b->cuid)->assertJsonPath('data.relationship', 'sibling');

        $this->assertSame($b->id, $grandchild->fresh()->root_id);
        $this->assertSame(2, $grandchild->fresh()->depth);
        $this->assertDatabaseHas('membership_card_logs', ['membership_card_id' => $child->id, 'kind' => 'transferred']);
        $this->assertDatabaseHas('audit_logs', ['action' => 'membership_card.transferred', 'entity_id' => $child->cuid]);

        // Into its own branch: refused. Made a primary member: heads its own main membership.
        $this->postJson("/api/admin/memberships/{$child->cuid}/transfer", ['parentId' => $grandchild->cuid])
            ->assertStatus(422)->assertJsonPath('error.code', 'tree_cycle');
        $this->postJson("/api/admin/memberships/{$child->cuid}/transfer", ['parentId' => null])
            ->assertOk()->assertJsonPath('data.level', 'primary')->assertJsonPath('data.relationship', null);
        $this->assertSame($child->id, $grandchild->fresh()->root_id);
        $this->assertSame(1, $grandchild->fresh()->depth);

        $this->postJson("/api/admin/memberships/{$child->cuid}/transfer", ['parentId' => 'nobody'])
            ->assertStatus(422)->assertJsonPath('error.code', 'invalid_tree_parent');
    }

    public function test_staff_of_one_community_cannot_reach_the_other(): void
    {
        $english = $this->card(['community' => 'en']);
        $arabic = $this->card();

        $this->signIn('sales_manager', ['community' => 'ar']);
        $this->getJson("/api/admin/memberships/{$english->cuid}/tree")->assertStatus(404);
        $this->postJson("/api/admin/memberships/{$arabic->cuid}/transfer", ['parentId' => $english->cuid])
            ->assertStatus(422)->assertJsonPath('error.code', 'invalid_tree_parent');
    }

    public function test_stats_count_primary_and_sub_members_and_the_list_filters_by_level(): void
    {
        $this->signIn();
        $root = $this->card();
        $this->under($this->under($root));
        $this->card(['type' => 'creator']);

        $this->getJson('/api/admin/memberships/stats')->assertOk()
            ->assertJsonPath('data.tree.total', 4)
            ->assertJsonPath('data.tree.primary', 2)
            ->assertJsonPath('data.tree.sub', 2)
            ->assertJsonPath('data.tree.withSubMembers', 1)
            ->assertJsonPath('data.tree.deepest', 2)
            ->assertJsonPath('data.visitor.sub', 2);

        $this->getJson('/api/admin/memberships?level=sub')->assertOk()->assertJsonPath('meta.total', 2);
        $this->getJson('/api/admin/memberships?level=primary')->assertOk()->assertJsonPath('meta.total', 2);
        $this->getJson('/api/admin/memberships?search='.strtolower($root->code))->assertOk()->assertJsonPath('meta.total', 1);
    }

    public function test_the_tree_exports_as_csv_with_an_audit_row(): void
    {
        $this->signIn();
        $root = $this->card();
        $child = $this->under($root, ['holder_name_ar' => 'ليلى']);

        $response = $this->get("/api/admin/memberships/{$child->cuid}/tree/export")->assertOk();
        $this->assertStringContainsString('text/csv', $response->headers->get('Content-Type'));
        $csv = $response->streamedContent();
        $this->assertStringStartsWith("\xEF\xBB\xBF", $csv);
        $this->assertStringContainsString($root->code, $csv);
        $this->assertStringContainsString('ليلى', $csv);
        $this->assertDatabaseHas('audit_logs', ['action' => 'membership_card.tree_exported', 'entity_id' => $root->cuid]);
    }

    public function test_a_member_manages_their_own_branch_only(): void
    {
        $member = $this->signIn('member', ['community' => 'ar']);
        $parentCard = $this->card(['type' => 'creator']);
        $mine = $this->under($parentCard, ['type' => 'creator', 'user_id' => $member->id]);
        $sibling = $this->under($parentCard, ['type' => 'creator']);

        // The branch starts at the member's card: the card above it is not shown.
        $this->getJson("/api/me/cards/{$mine->cuid}/tree")->assertOk()
            ->assertJsonPath('data.rootId', $mine->cuid)->assertJsonCount(1, 'data.nodes')
            ->assertJsonPath('data.nodes.0.parentId', null);
        $this->getJson("/api/me/cards/{$parentCard->cuid}/tree")->assertStatus(404);

        // A friend with an account of the same community is linked by email and can add their own sub-members.
        $friend = User::factory()->role('member')->create(['community' => 'ar', 'email' => 'friend@example.com']);
        $child = $this->postJson("/api/me/cards/{$mine->cuid}/members", $this->sub(['type' => 'visitor', 'holderEmail' => 'Friend@Example.com', 'days' => 5000]))
            ->assertCreated()->assertJsonPath('data.depth', 2)->json('data.id');
        $childCard = MembershipCard::where('cuid', $child)->first();
        $this->assertSame($friend->id, $childCard->user_id);
        $this->assertSame(now()->addDays(365)->toDateString(), $childCard->expires_at->toDateString());

        $grandchild = $this->postJson("/api/me/cards/{$child}/members", $this->sub())->assertCreated()->json('data.id');

        $this->actAs($friend);
        $this->getJson("/api/me/cards/{$child}/tree")->assertOk()->assertJsonCount(2, 'data.nodes');
        $this->postJson("/api/me/cards/{$grandchild}/members", $this->sub())->assertCreated();
        $this->getJson("/api/me/cards/{$mine->cuid}/tree")->assertStatus(404);

        $this->actAs($member);

        // Outside the branch: 404. Inside: edit and move, but not to a card outside the branch.
        $this->postJson("/api/me/cards/{$sibling->cuid}/members", $this->sub())->assertStatus(404);
        $this->putJson("/api/me/cards/{$mine->cuid}", ['holderNameAr' => 'أنا'])->assertStatus(404);
        $this->putJson("/api/me/cards/{$grandchild}", ['holderNameAr' => 'سارة', 'relationship' => 'sibling'])->assertOk()
            ->assertJsonPath('data.holder.nameEn', 'سارة')->assertJsonPath('data.relationship', 'sibling');
        $this->postJson("/api/me/cards/{$grandchild}/transfer", ['parentId' => $sibling->cuid])
            ->assertStatus(422)->assertJsonPath('error.code', 'invalid_tree_parent');
        $this->postJson("/api/me/cards/{$grandchild}/transfer", ['parentId' => null])
            ->assertStatus(422)->assertJsonPath('error.code', 'invalid_tree_parent');
        $this->postJson("/api/me/cards/{$grandchild}/transfer", ['parentId' => $mine->cuid])->assertOk()
            ->assertJsonPath('data.depth', 2);

        $this->get("/api/me/cards/{$mine->cuid}/tree/export")->assertOk();
        $this->getJson('/api/me/cards')->assertOk()->assertJsonPath('data.0.level', 'sub')->assertJsonPath('data.0.subMembers', 3);
    }

    public function test_members_may_be_stopped_from_adding_or_moving(): void
    {
        $member = $this->signIn('member', ['community' => 'ar']);
        $mine = $this->card(['user_id' => $member->id]);
        $child = $this->under($mine);

        config(['membership.tree.members_can_add' => false, 'membership.tree.members_can_transfer' => false]);
        $this->postJson("/api/me/cards/{$mine->cuid}/members", $this->sub())->assertStatus(403)->assertJsonPath('error.code', 'tree_adding_off');
        $this->postJson("/api/me/cards/{$child->cuid}/transfer", ['parentId' => $mine->cuid])->assertStatus(403)->assertJsonPath('error.code', 'tree_transfer_off');
    }

    public function test_a_suspended_member_cannot_add(): void
    {
        $member = $this->signIn('member', ['community' => 'ar']);
        $mine = $this->card(['user_id' => $member->id, 'status' => 'suspended']);

        $this->postJson("/api/me/cards/{$mine->cuid}/members", $this->sub())->assertStatus(422)->assertJsonPath('error.code', 'card_parent_inactive');
    }
}
