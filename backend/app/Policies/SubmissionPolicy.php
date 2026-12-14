<?php

namespace App\Policies;

use App\Enums\DeveloperVerificationStatus;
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

    public function submit(User $user, Submission $submission): Response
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
