<?php

namespace App\Services;

use App\Enums\SubmissionStatus;
use Illuminate\Http\Exceptions\HttpResponseException;
use Symfony\Component\HttpFoundation\Response;

/**
 * Enforces deterministic RULE-09 submission lifecycle transitions.
 */
class SubmissionStateMachine
{
    /**
     * @var array<string, list<string>>
     */
    private const ALLOWED_TRANSITIONS = [
        SubmissionStatus::Draft->value => [
            SubmissionStatus::Submitted->value,
        ],
        SubmissionStatus::Submitted->value => [
            SubmissionStatus::Validation->value,
        ],
        SubmissionStatus::Validation->value => [
            SubmissionStatus::AiAnalysis->value,
            SubmissionStatus::AiUnavailable->value,
            SubmissionStatus::WaitingForReview->value,
            SubmissionStatus::RevisionRequired->value,
        ],
        SubmissionStatus::AiAnalysis->value => [
            SubmissionStatus::WaitingForReview->value,
            SubmissionStatus::AiUnavailable->value,
        ],
        SubmissionStatus::AiUnavailable->value => [
            SubmissionStatus::UnderEvaluation->value,
            SubmissionStatus::WaitingForReview->value,
            SubmissionStatus::AiAnalysis->value,
        ],
        SubmissionStatus::WaitingForReview->value => [
            SubmissionStatus::UnderEvaluation->value,
        ],
        SubmissionStatus::UnderEvaluation->value => [
            SubmissionStatus::RevisionRequired->value,
            SubmissionStatus::Approved->value,
            SubmissionStatus::Rejected->value,
        ],
        SubmissionStatus::RevisionRequired->value => [
            SubmissionStatus::Submitted->value,
        ],
        SubmissionStatus::Approved->value => [],
        SubmissionStatus::Rejected->value => [],
    ];

    public function canTransition(SubmissionStatus $from, SubmissionStatus $to): bool
    {
        if ($from === $to) {
            return false;
        }

        return in_array($to->value, self::ALLOWED_TRANSITIONS[$from->value] ?? [], true);
    }

    public function assertTransition(SubmissionStatus $from, SubmissionStatus $to): void
    {
        if ($this->canTransition($from, $to)) {
            return;
        }

        throw new HttpResponseException(response()->json([
            'message' => sprintf(
                'Submission transition from [%s] to [%s] is not allowed.',
                $from->value,
                $to->value,
            ),
            'code' => 'INVALID_STATUS_TRANSITION',
        ], Response::HTTP_CONFLICT));
    }
}
