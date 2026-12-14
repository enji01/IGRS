<?php

namespace App\Policies;

use App\Models\InAppNotification;
use App\Models\User;
use Illuminate\Auth\Access\Response;

/**
 * Enforces strict per-user ownership on in-app notification reads and mutations.
 */
class InAppNotificationPolicy
{
    public function view(User $user, InAppNotification $notification): Response
    {
        return $this->ownsNotification($user, $notification);
    }

    public function markRead(User $user, InAppNotification $notification): Response
    {
        return $this->ownsNotification($user, $notification);
    }

    private function ownsNotification(User $user, InAppNotification $notification): Response
    {
        if ((int) $notification->user_id !== (int) $user->id) {
            return Response::deny(
                'You do not have permission to access this notification.',
                'NOTIFICATION_ACCESS_FORBIDDEN',
            );
        }

        return Response::allow();
    }
}
