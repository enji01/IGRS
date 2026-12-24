<?php

namespace App\Enums;

enum CommunityReportStatus: string
{
    case Open = 'open';
    case InReview = 'in_review';
    case Resolved = 'resolved';
    case Dismissed = 'dismissed';

    public function isTerminal(): bool
    {
        return $this === self::Resolved || $this === self::Dismissed;
    }

    public function canTransitionTo(self $next): bool
    {
        return match ($this) {
            self::Open => in_array($next, [self::InReview, self::Resolved, self::Dismissed], true),
            self::InReview => in_array($next, [self::Resolved, self::Dismissed], true),
            self::Resolved, self::Dismissed => false,
        };
    }
}
