<?php

namespace App\Enums;

enum AuditActorType: string
{
    case Human = 'human';
    case System = 'system';
}
