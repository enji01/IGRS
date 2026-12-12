<?php

namespace App\Enums;

enum GameReleaseStatus: string
{
    case Unreleased = 'unreleased';
    case Released = 'released';

    public function label(): string
    {
        return match ($this) {
            self::Unreleased => 'Unreleased',
            self::Released => 'Released',
        };
    }
}
