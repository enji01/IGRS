<?php

namespace App\Policies;

use App\Models\DeveloperProfile;
use App\Models\Game;
use App\Models\User;
use Illuminate\Auth\Access\Response;

/**
 * Authorizes developer studio ownership over Game records.
 */
class GamePolicy
{
    public function create(User $user): Response
    {
        return $this->resolveActiveProfile($user) instanceof DeveloperProfile
            ? Response::allow()
            : Response::deny(
                'A registered developer studio profile is required to create a game draft.',
                'DEVELOPER_PROFILE_REQUIRED',
            );
    }

    public function view(User $user, Game $game): Response
    {
        return $this->ownsGame($user, $game);
    }

    public function update(User $user, Game $game): Response
    {
        return $this->ownsGame($user, $game);
    }

    public function delete(User $user, Game $game): Response
    {
        return $this->ownsGame($user, $game);
    }

    private function ownsGame(User $user, Game $game): Response
    {
        $profile = $this->resolveActiveProfile($user);
        if (! $profile instanceof DeveloperProfile) {
            return Response::deny(
                'A registered developer studio profile is required.',
                'DEVELOPER_PROFILE_REQUIRED',
            );
        }

        if ((int) $game->developer_profile_id !== (int) $profile->id) {
            return Response::deny(
                'You do not have permission to access this game.',
                'GAME_ACCESS_FORBIDDEN',
            );
        }

        return Response::allow();
    }

    private function resolveActiveProfile(User $user): ?DeveloperProfile
    {
        $user->loadMissing('developerProfile');
        $profile = $user->developerProfile;

        if (! $profile instanceof DeveloperProfile || $profile->trashed()) {
            return null;
        }

        return $profile;
    }
}
