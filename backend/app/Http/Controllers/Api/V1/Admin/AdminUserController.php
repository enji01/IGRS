<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Enums\AccountStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\UpdateUserRolesRequest;
use App\Http\Requests\Api\V1\Admin\UpdateUserStatusRequest;
use App\Http\Resources\Api\V1\UserResource;
use App\Models\User;
use App\Services\AdminUserRoleService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/**
 * @tags Admin User & RBAC Management
 */
class AdminUserController extends Controller
{
    public function __construct(
        private readonly AdminUserRoleService $adminUserRoleService,
    ) {}

    /**
     * List and filter platform users with pagination.
     *
     * Restricted to active verified Administrators; supports search, role slug, account status, and per-page filters.
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'role' => ['nullable', 'string', 'max:50'],
            'account_status' => ['nullable', 'string', 'in:active,suspended'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        return UserResource::collection(
            $this->adminUserRoleService->listUsers($filters),
        );
    }

    /**
     * Assign or sync multi-role slugs for a target user with self-demotion and last-admin protection.
     *
     * Executes inside a database transaction with deterministic row locks to prevent concurrent last-admin removal.
     *
     * @response array{message: string, data: UserResource}
     */
    public function updateRoles(UpdateUserRolesRequest $request, User $user): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();

        $updatedUser = $this->adminUserRoleService->updateRoles(
            actor: $actor,
            target: $user,
            roleSlugs: $request->validated('role_slugs'),
        );

        return response()->json([
            'message' => 'User roles updated successfully.',
            'data' => new UserResource($updatedUser),
        ]);
    }

    /**
     * Update a target user's account status (active or suspended) and revoke tokens immediately on suspend.
     *
     * Enforces self-suspend and last active verified admin locks while recording the reason in the audit log.
     *
     * @response array{message: string, data: UserResource}
     */
    public function updateStatus(UpdateUserStatusRequest $request, User $user): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $validated = $request->validated();

        $updatedUser = $this->adminUserRoleService->updateStatus(
            actor: $actor,
            target: $user,
            status: AccountStatus::from($validated['account_status']),
            reason: $validated['reason'] ?? null,
        );

        return response()->json([
            'message' => 'User status updated successfully.',
            'data' => new UserResource($updatedUser),
        ]);
    }
}
