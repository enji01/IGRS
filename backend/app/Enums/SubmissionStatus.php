<?php

namespace App\Enums;

enum SubmissionStatus: string
{
    case Draft = 'draft';
    case Submitted = 'submitted';
    case Validation = 'validation';
    case AiAnalysis = 'ai_analysis';
    case WaitingForReview = 'waiting_for_review';
    case AiUnavailable = 'ai_unavailable';
    case UnderEvaluation = 'under_evaluation';
    case RevisionRequired = 'revision_required';
    case Approved = 'approved';
    case Rejected = 'rejected';

    public function label(): string
    {
        return match ($this) {
            self::Draft => 'Draft',
            self::Submitted => 'Submitted',
            self::Validation => 'Validation',
            self::AiAnalysis => 'AI Analysis',
            self::WaitingForReview => 'Waiting for Review',
            self::AiUnavailable => 'AI Unavailable (Manual Queue)',
            self::UnderEvaluation => 'Under Evaluation',
            self::RevisionRequired => 'Revision Required',
            self::Approved => 'Approved / Classified',
            self::Rejected => 'Rejected',
        };
    }
}
