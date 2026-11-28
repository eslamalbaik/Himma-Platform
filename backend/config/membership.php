<?php

// Membership cards (بطاقات العضوية): three kinds of card, and what each one lets its holder do.
// The card says what its holder may do (capabilities), not who they are: the account's role stays separate.

return [
    // `prefix` starts the card's code (HNV-XXXX-XXXX); `validity_days` is how long a new or renewed card lasts.
    'types' => [
        'visitor' => [
            'prefix' => 'HNV',
            'validity_days' => 365,
            'capabilities' => ['exhibitions', 'public_content'],
        ],
        'creator' => [
            'prefix' => 'HNC',
            'validity_days' => 365,
            'capabilities' => ['exhibitions', 'public_content', 'profile', 'works', 'participations'],
        ],
        'institution' => [
            'prefix' => 'HNI',
            'validity_days' => 365,
            'capabilities' => ['exhibitions', 'public_content', 'programs', 'institution_participation'],
        ],
    ],

    // Which card types may enter an event, by the event's `visibility`.
    'event_access' => [
        'public' => ['visitor', 'creator', 'institution'],
        'members' => ['creator', 'institution'],
        'institutional' => ['institution'],
    ],

    // What a check-in can point at, and the capability the card needs for it.
    'targets' => [
        'event' => 'exhibitions',
        'article' => 'public_content',
        'library_item' => 'public_content',
    ],

    // A card is "expiring soon" this many days before it ends.
    'expiring_days' => 30,
];
