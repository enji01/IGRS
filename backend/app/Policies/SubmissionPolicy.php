<?php

namespace App\Policies;

use App\Enums\DeveloperVerificationStatus;
use App\Enums\SubmissionStatus;
use App\Models\DeveloperProfile;
use App\Models\Game;
use App\Models\Submission;
use App\Models\User;
use Illuminate\Auth\Access\Response;

/**
 * Authorizes studio ownership (RULE-07 drafts) and verified-developer submission privileges.
 */
class SubmissionPolicy
{
    public function view(User $user, Submission $submission): Response
    {
        return $this->ownsSubmission($user, $submission);
    }

    public function update(User $user, Submission $submission): Response
    {
        return $this->ownsSubmission($user, $submission);
    }

    public function delete(User $user, Submission $submission): Response
    {
        return $this->ownsSubmission($user, $submission);
    }

    public function viewAiResult(User $user, Submission $submission): Response
    {
        $user->loadMissing('roles');

        if ($user->hasRole('admin')) {
            return Response::allow();
        }

        if ($user->hasRole('evaluator') && $submission->status !== SubmissionStatus::Draft) {
            return Response::allow();
        }

        return $this->ownsSubmission($user, $submission);
    }

    public function retryAi(User $user, Submission $submission): Response
    {
        $user->loadMissing('roles');

        if ($user->hasRole('admin')) {
            return Response::allow();
        }

        if ($user->hasRole('evaluator') && $submission->status !== SubmissionStatus::Draft) {
            return Response::allow();
        }

        return Response::deny(
            'Only evaluators or administrators may retry AI analysis for submitted games.',
            'AI_RETRY_FORBIDDEN',
        );
    }

    public function viewForEvaluation(User $user, Submission $submission): Response
    {
        return $this->authorizeEvaluatorAccess($user, $submission);
    }

    public function evaluate(User $user, Submission $submission): Response
    {
        return $this->authorizeEvaluatorAccess($user, $submission);
    }

    private function authorizeEvaluatorAccess(User $user, Submission $submission): Response
    {
        $user->loadMissing('roles');

        if (! $user->hasRole('evaluator')) {
            return Response::deny(
                'Only users with the evaluator role may review game submissions.',
                'EVALUATOR_ROLE_REQUIRED',
            );
        }

        if ($submission->status === SubmissionStatus::Draft) {
            return Response::deny(
                'Draft submissions cannot be accessed in the Evaluator Workbench.',
                'DRAFT_NOT_EVALUABLE',
            );
        }

        $submission->loadMissing('gameVersion.game');
        $game = $submission->gameVersion?->game;
        $userStudioId = DeveloperProfile::withTrashed()
            ->where('user_id', $user->id)
            ->value('id');

        if (
            (int) $submission->submitted_by === (int) $user->id
            || ($game instanceof Game && $userStudioId !== null && (int) $game->developer_profile_id === (int) $userStudioId)
        ) {
            return Response::deny(
                'Evaluators cannot review or classify games submitted by themselves or their own studio.',
                'SELF_EVALUATION_FORBIDDEN',
            );
        }

        return Response::allow();
    }

    public function submit(User $user, Submission $submission): Response
    {
        return $this->verifiedDeveloperOwnsSubmission($user, $submission);
    }

    public function createRevision(User $user, Submission $submission): Response
    {
        return $this->verifiedDeveloperOwnsSubmission($user, $submission);
    }

    private function verifiedDeveloperOwnsSubmission(User $user, Submission $submission): Response
    {
        $ownership = $this->ownsSubmission($user, $submission);
        if ($ownership->denied()) {
            return $ownership;
        }

        $user->loadMissing(['developerProfile', 'roles']);
        $profile = $user->developerProfile;

        if (
            ! $profile instanceof DeveloperProfile
            || $profile->verification_status !== DeveloperVerificationStatus::Verified
            || ! $user->hasRole('developer')
        ) {
            return Response::deny(
                'Only verified developer studios may submit a game for IGRS rating.',
                'DEVELOPER_NOT_VERIFIED',
            );
        }

        return Response::allow();
    }

    private function ownsSubmission(User $user, Submission $submission): Response
    {
        $user->loadMissing('developerProfile');
        $submission->loadMissing('gameVersion.game');

        $profile = $user->developerProfile;
        if (! $profile instanceof DeveloperProfile || $profile->trashed()) {
            return Response::deny(
                'A registered developer studio profile is required.',
                'DEVELOPER_PROFILE_REQUIRED',
            );
        }

        $game = $submission->gameVersion?->game;
        if (! $game instanceof Game || (int) $game->developer_profile_id !== (int) $profile->id) {
            return Response::deny(
                'You do not have permission to access this submission.',
                'SUBMISSION_ACCESS_FORBIDDEN',
            );
        }

        return Response::allow();
    }
}
