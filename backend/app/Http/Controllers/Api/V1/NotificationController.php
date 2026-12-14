<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\InAppNotificationResource;
use App\Models\InAppNotification;
use App\Models\User;
use App\Services\InAppNotificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Gate;

/**
 * @tags In-App Notifications
 */
class NotificationController extends Controller
{
    public function __construct(
        private readonly InAppNotificationService $inAppNotificationService,
    ) {}

    /**
     * List the authenticated user's in-app notifications ordered newest-first with unread metadata.
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        if ($request->has('unread_only') && is_string($request->query('unread_only'))) {
            $rawUnreadOnly = strtolower($request->query('unread_only'));
            if (in_array($rawUnreadOnly, ['true', 'false'], true)) {
                $request->merge(['unread_only' => $rawUnreadOnly === 'true']);
            }
        }

        $validated = $request->validate([
            'unread_only' => ['nullable', 'boolean'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:50'],
        ]);

        /** @var User $user */
        $user = $request->user();
        $result = $this->inAppNotificationService->listForUser(
            user: $user,
            unreadOnly: (bool) ($validated['unread_only'] ?? false),
            perPage: (int) ($validated['per_page'] ?? 15),
        );

        return InAppNotificationResource::collection($result['paginator'])
            ->additional([
                'meta' => [
                    'unread_count' => $result['unread_count'],
                ],
            ]);
    }

    /**
     * Mark a single owned in-app notification as read (idempotent).
     *
     * @response array{message: string, data: InAppNotificationResource}
     */
    public function markRead(InAppNotification $notification): JsonResponse
    {
        Gate::authorize('markRead', $notification);

        $updated = $this->inAppNotificationService->markRead($notification);

        return response()->json([
            'message' => 'Notification marked as read.',
            'data' => new InAppNotificationResource($updated),
        ]);
    }

    /**
     * Mark all unread in-app notifications belonging to the authenticated user as read.
     *
     * @response array{message: string, data: array{updated_count: int, unread_count: int}}
     */
    public function markAllRead(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $updatedCount = $this->inAppNotificationService->markAllRead($user);

        return response()->json([
            'message' => 'All notifications marked as read.',
            'data' => [
                'updated_count' => $updatedCount,
                'unread_count' => 0,
            ],
        ]);
    }
}
