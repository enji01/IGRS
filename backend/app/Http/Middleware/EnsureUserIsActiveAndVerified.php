<?php

namespace App\Http\Middleware;

use App\Enums\AccountStatus;
use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Blocks suspended or email-unverified users from accessing authenticated endpoints.
 */
class EnsureUserIsActiveAndVerified
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if (! $user instanceof User) {
            return response()->json([
                'message' => 'Unauthenticated.',
                'code' => 'UNAUTHENTICATED',
            ], Response::HTTP_UNAUTHORIZED);
        }

        if ($user->trashed()) {
            return response()->json([
                'message' => 'Your account is no longer active.',
                'code' => 'ACCOUNT_UNAVAILABLE',
            ], Response::HTTP_FORBIDDEN);
        }

        if ($user->account_status === AccountStatus::Suspended) {
            return response()->json([
                'message' => 'Your account has been suspended.',
                'code' => 'ACCOUNT_SUSPENDED',
            ], Response::HTTP_FORBIDDEN);
        }

        if (! $user->hasVerifiedEmail()) {
            return response()->json([
                'message' => 'Your email address is not verified.',
                'code' => 'EMAIL_NOT_VERIFIED',
            ], Response::HTTP_FORBIDDEN);
        }

        return $next($request);
    }
}
