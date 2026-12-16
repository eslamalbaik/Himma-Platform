<?php

namespace App\Notifications;

use App\Models\User;
use App\Support\Ability;
use App\Support\Community;
use Illuminate\Notifications\Notification;

// In-dashboard alert about the review of an article: `article_submitted` (an article or a member's story waits
// for review, to the editors), `review_assigned` (to the reviewer) and `review_submitted` (to the editors).
// The browser renders `notifications.content.<kind>`.
class ReviewAlert extends Notification
{
    public function __construct(public string $kind, public array $vars) {}

    // The editors who decide on articles of this community (`manage,content`), except whoever caused the alert.
    public static function toEditors(string $kind, array $vars, ?string $community, ?User $except = null): void
    {
        $alert = new self($kind, $vars);
        User::whereNull('tenant_id')->where('status', 'active')
            ->when($except, fn ($query) => $query->whereKeyNot($except->id))
            ->get()
            ->filter(fn (User $user) => Ability::can($user->role, 'manage', 'content') && Community::canMeet($user, $community))
            ->each(fn (User $user) => $user->notify($alert));
    }

    public function via(object $notifiable): array
    {
        return ['database'];
    }

    public function toArray(object $notifiable): array
    {
        return ['group' => 'content', 'kind' => $this->kind, 'vars' => $this->vars];
    }
}
