<?php

namespace App\Http\Controllers\Api\V1\Auth;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Auth\LoginRequest;
use App\Http\Requests\Api\V1\Auth\RegisterRequest;
use App\Http\Resources\Api\V1\UserResource;
use App\Models\User;
use App\Services\AuthService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * @tags Authentication
 */
class AuthController extends Controller
{
    public function __construct(
        private readonly AuthService $authService,
    ) {}

    /**
     * Register a new Player account and send an email verification callback link.
     *
     * Forces the initial role to `player` server-side regardless of client payload and queues
     * a Frontend-First verification email callback after database commit.
     *
     * @response array{message: string, data: array{user: UserResource}}
     */
    public function register(RegisterRequest $request): JsonResponse
    {
        $user = $this->authService->register($request->validated());

        return response()->json([
            'message' => 'Registration successful. Please verify your email address.',
            'data' => [
                'user' => new UserResource($user),
            ],
        ], Response::HTTP_CREATED);
    }

    /**
     * Authenticate an active verified user and issue a Sanctum Bearer token.
     *
     * Performs constant-time password verification before inspecting account suspension or email verification status.
     *
     * @response array{message: string, data: array{token: string, token_type: string, user: UserResource}}
     */
    public function login(LoginRequest $request): JsonResponse
    {
        $validated = $request->validated();

        $result = $this->authService->login(
            email: $validated['email'],
            password: $validated['password'],
            deviceName: $validated['device_name'] ?? 'api-token',
        );

        return response()->json([
            'message' => 'Login successful.',
            'data' => [
                'token' => $result['token'],
                'token_type' => $result['token_type'],
                'user' => new UserResource($result['user']),
            ],
        ]);
    }

    /**
     * Retrieve the currently authenticated, active, and verified user profile.
     *
     * Returns the authenticated user alongside loaded role slugs and optional developer profile summary.
     *
     * @response array{message: string, data: UserResource}
     */
    public function me(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $user->load(['roles:id,slug,name', 'developerProfile']);

        return response()->json([
            'message' => 'Authenticated user retrieved.',
            'data' => new UserResource($user),
        ]);
    }

    /**
     * Revoke the current Sanctum Bearer token.
     *
     * Invalidates only the active bearer token used for this request while preserving other device sessions.
     *
     * @response array{message: string}
     */
    public function logout(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $this->authService->logout($user);

        return response()->json([
            'message' => 'Logged out successfully.',
        ]);
    }
}
