<?php

namespace App\Enums;

enum ContentFeedbackStatus: string
{
    case Pending = 'pending';
    case Reviewed = 'reviewed';
    case Actioned = 'actioned';
    case Dismissed = 'dismissed';

    public function isTerminal(): bool
    {
        return $this === self::Actioned || $this === self::Dismissed;
    }

    public function canTransitionTo(self $next): bool
    {
        return match ($this) {
            self::Pending => in_array($next, [self::Reviewed, self::Actioned, self::Dismissed], true),
            self::Reviewed => in_array($next, [self::Actioned, self::Dismissed], true),
            self::Actioned, self::Dismissed => false,
        };
    }
}
