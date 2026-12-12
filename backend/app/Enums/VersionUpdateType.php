<?php

namespace App\Enums;

enum VersionUpdateType: string
{
    case InitialRelease = 'initial_release';
    case MinorPatch = 'minor_patch';
    case ContentUpdate = 'content_update';

    public function label(): string
    {
        return match ($this) {
            self::InitialRelease => 'Initial Release',
            self::MinorPatch => 'Minor / Bugfix Patch',
            self::ContentUpdate => 'Content / Major Update',
        };
    }
}
