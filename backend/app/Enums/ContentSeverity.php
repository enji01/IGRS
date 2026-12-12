<?php

namespace App\Enums;

enum ContentSeverity: string
{
    case None = 'none';
    case Mild = 'mild';
    case Moderate = 'moderate';
    case Strong = 'strong';
}
