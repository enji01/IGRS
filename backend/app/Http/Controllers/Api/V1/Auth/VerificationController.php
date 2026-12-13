<?php

namespace App\Http\Controllers\Api\V1\Auth;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Auth\ResendVerificationRequest;
use App\Services\AuthService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * @tags Email Verification
 */
class VerificationController extends Controller
{
    public function __construct(
        private readonly AuthService $authService,
    ) {}

    /**
     * Verify a user's email address via relative signed callback URL.
     *
     * Validates host-agnostic relative signatures, matches the verification email hash, and rejects suspended users.
     *
     * @response array{message: string, data: array{verified: bool}}
     */
    public function verify(Request $request, int $id, string $hash): JsonResponse
    {
        $result = $this->authService->verifyEmail($id, $hash);

        return response()->json([
            'message' => $result['already_verified']
                ? 'Email address is already verified.'
                : 'Email address verified successfully.',
            'data' => [
                'verified' => $result['verified'],
            ],
        ]);
    }

    /**
     * Request a fresh email verification link (anti-enumeration generic response).
     *
     * Dispatches a verification callback email only if an active, unverified account exists for the supplied email.
     *
     * @response array{message: string}
     */
    public function resend(ResendVerificationRequest $request): JsonResponse
    {
        $this->authService->resendVerification($request->validated('email'));

        return response()->json([
            'message' => 'If your account exists and is pending verification, a verification link has been sent.',
        ]);
    }
}
