<?php

namespace App\Notifications;

use Illuminate\Notifications\Notification;

// In-dashboard alert about an article review form: `review_assigned` (to the reviewer) and `review_submitted`
// (to the editors). The browser renders `notifications.content.<kind>`.
class ReviewAlert extends Notification
{
    public function __construct(public string $kind, public array $vars) {}

    public function via(object $notifiable): array
    {
        return ['database'];
    }

    public function toArray(object $notifiable): array
    {
        return ['group' => 'content', 'kind' => $this->kind, 'vars' => $this->vars];
    }
}
