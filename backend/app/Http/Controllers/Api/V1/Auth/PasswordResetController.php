<?php

namespace App\Http\Controllers\Api\V1\Auth;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Auth\ForgotPasswordRequest;
use App\Http\Requests\Api\V1\Auth\ResetPasswordRequest;
use App\Services\AuthService;
use Illuminate\Http\JsonResponse;

/**
 * @tags Password Reset
 */
class PasswordResetController extends Controller
{
    public function __construct(
        private readonly AuthService $authService,
    ) {}

    /**
     * Send a password reset callback link if an active account exists (anti-enumeration).
     *
     * Always returns HTTP 200 without leaking whether an email exists or sending tokens in the JSON payload.
     *
     * @response array{message: string}
     */
    public function forgotPassword(ForgotPasswordRequest $request): JsonResponse
    {
        $this->authService->sendResetLink($request->validated('email'));

        return response()->json([
            'message' => 'If an active account matches that email, a password reset link has been sent.',
        ]);
    }

    /**
     * Reset account password using the emailed token and revoke all existing Sanctum tokens.
     *
     * Rejects suspended accounts with 403 and invalidates every active token immediately upon password reset.
     *
     * @response array{message: string}
     */
    public function resetPassword(ResetPasswordRequest $request): JsonResponse
    {
        $this->authService->resetPassword($request->validated());

        return response()->json([
            'message' => 'Your password has been reset successfully.',
        ]);
    }
}
