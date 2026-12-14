<?php

namespace App\Policies;

use App\Enums\SubmissionStatus;
use App\Models\DeveloperProfile;
use App\Models\Game;
use App\Models\GameAsset;
use App\Models\Submission;
use App\Models\User;
use Illuminate\Auth\Access\Response;

/**
 * Authorizes private asset streaming for studio owners, Admins, and non-Draft Evaluators (Opsi 10A).
 */
class GameAssetPolicy
{
    public function stream(User $user, GameAsset $gameAsset): Response
    {
        $user->loadMissing(['developerProfile', 'roles']);
        $gameAsset->loadMissing('submission.gameVersion.game');

        $submission = $gameAsset->submission;
        $game = $submission?->gameVersion?->game;

        if (! $submission instanceof Submission || ! $game instanceof Game) {
            return Response::deny(
                'You do not have permission to access this asset.',
                'ASSET_ACCESS_FORBIDDEN',
            );
        }

        $profile = $user->developerProfile;
        if (
            $profile instanceof DeveloperProfile
            && ! $profile->trashed()
            && (int) $game->developer_profile_id === (int) $profile->id
        ) {
            return Response::allow();
        }

        if ($user->hasRole('admin')) {
            return Response::allow();
        }

        // Opsi 10A: Evaluators may inspect assets only once a submission leaves Draft status.
        if ($user->hasRole('evaluator') && $submission->status !== SubmissionStatus::Draft) {
            return Response::allow();
        }

        return Response::deny(
            'You do not have permission to access this asset.',
            'ASSET_ACCESS_FORBIDDEN',
        );
    }
}
