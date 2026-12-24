<?php

namespace App\Enums;

enum ContentFeedbackType: string
{
    case MissingIndicator = 'missing_indicator';
    case UnderstatedSeverity = 'understated_severity';
    case OverstatedSeverity = 'overstated_severity';
    case AgeCategoryMismatch = 'age_category_mismatch';
    case Other = 'other';
}
