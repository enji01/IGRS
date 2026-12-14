<?php

namespace Tests\Unit\Services;

use App\Enums\SubmissionStatus;
use App\Services\SubmissionStateMachine;
use Illuminate\Http\Exceptions\HttpResponseException;
use Tests\TestCase;

class SubmissionStateMachineTest extends TestCase
{
    private SubmissionStateMachine $stateMachine;

    protected function setUp(): void
    {
        parent::setUp();

        $this->stateMachine = app(SubmissionStateMachine::class);
    }

    public function test_allows_valid_igrs_lifecycle_transitions(): void
    {
        $validTransitions = [
            [SubmissionStatus::Draft, SubmissionStatus::Submitted],
            [SubmissionStatus::Submitted, SubmissionStatus::Validation],
            [SubmissionStatus::Validation, SubmissionStatus::AiAnalysis],
            [SubmissionStatus::Validation, SubmissionStatus::AiUnavailable],
            [SubmissionStatus::Validation, SubmissionStatus::WaitingForReview],
            [SubmissionStatus::Validation, SubmissionStatus::RevisionRequired],
            [SubmissionStatus::AiAnalysis, SubmissionStatus::WaitingForReview],
            [SubmissionStatus::AiAnalysis, SubmissionStatus::AiUnavailable],
            [SubmissionStatus::AiUnavailable, SubmissionStatus::AiAnalysis],
            [SubmissionStatus::AiUnavailable, SubmissionStatus::UnderEvaluation],
            [SubmissionStatus::WaitingForReview, SubmissionStatus::UnderEvaluation],
            [SubmissionStatus::UnderEvaluation, SubmissionStatus::RevisionRequired],
            [SubmissionStatus::UnderEvaluation, SubmissionStatus::Approved],
            [SubmissionStatus::UnderEvaluation, SubmissionStatus::Rejected],
        ];

        foreach ($validTransitions as [$from, $to]) {
            $this->assertTrue(
                $this->stateMachine->canTransition($from, $to),
                "Expected transition {$from->value} -> {$to->value} to be allowed."
            );

            $this->stateMachine->assertTransition($from, $to);
        }
    }

    public function test_rejects_invalid_or_terminal_transitions_with_conflict_code(): void
    {
        $invalidTransitions = [
            [SubmissionStatus::Draft, SubmissionStatus::Draft],
            [SubmissionStatus::Draft, SubmissionStatus::Approved],
            [SubmissionStatus::Submitted, SubmissionStatus::Draft],
            [SubmissionStatus::Approved, SubmissionStatus::Draft],
            [SubmissionStatus::Approved, SubmissionStatus::Submitted],
            [SubmissionStatus::Rejected, SubmissionStatus::Submitted],
            [SubmissionStatus::WaitingForReview, SubmissionStatus::Approved],
        ];

        foreach ($invalidTransitions as [$from, $to]) {
            $this->assertFalse(
                $this->stateMachine->canTransition($from, $to),
                "Expected transition {$from->value} -> {$to->value} to be disallowed."
            );

            try {
                $this->stateMachine->assertTransition($from, $to);
                $this->fail("Expected HttpResponseException for {$from->value} -> {$to->value}.");
            } catch (HttpResponseException $exception) {
                $response = $exception->getResponse();
                $payload = json_decode((string) $response->getContent(), true);

                $this->assertSame(409, $response->getStatusCode());
                $this->assertSame('INVALID_STATUS_TRANSITION', $payload['code'] ?? null);
            }
        }
    }
}
