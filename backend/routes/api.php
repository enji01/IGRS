<?php

use App\Http\Controllers\Api\V1\Admin\AdminDeveloperVerificationController;
use App\Http\Controllers\Api\V1\Admin\AdminGovernanceController;
use App\Http\Controllers\Api\V1\Admin\AdminReportController;
use App\Http\Controllers\Api\V1\Admin\AdminSettingsController;
use App\Http\Controllers\Api\V1\Admin\AdminUserController;
use App\Http\Controllers\Api\V1\AiResultController;
use App\Http\Controllers\Api\V1\AssetStreamController;
use App\Http\Controllers\Api\V1\Auth\AuthController;
use App\Http\Controllers\Api\V1\Auth\PasswordResetController;
use App\Http\Controllers\Api\V1\Auth\VerificationController;
use App\Http\Controllers\Api\V1\CommunityFeedbackController;
use App\Http\Controllers\Api\V1\CommunityRatingController;
use App\Http\Controllers\Api\V1\Developer\DeveloperAssetController;
use App\Http\Controllers\Api\V1\Developer\DeveloperGameController;
use App\Http\Controllers\Api\V1\Developer\DeveloperProfileController;
use App\Http\Controllers\Api\V1\Developer\DeveloperSubmissionController;
use App\Http\Controllers\Api\V1\Developer\TaxonomyController;
use App\Http\Controllers\Api\V1\Evaluator\EvaluatorFeedbackController;
use App\Http\Controllers\Api\V1\Evaluator\EvaluatorReviewController;
use App\Http\Controllers\Api\V1\NotificationController;
use App\Http\Controllers\Api\V1\PlayerActivityController;
use App\Http\Controllers\Api\V1\Profile\ProfileController;
use App\Http\Controllers\Api\V1\PublicCatalogController;
use App\Models\Game;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function (): void {
    Route::get('/health', function (): JsonResponse {
        return response()->json([
            'status' => 'ok',
            'service' => 'igrs-api',
        ]);
    })->name('api.v1.health');

    Route::prefix('public')
        ->middleware('throttle:api-public')
        ->group(function (): void {
            Route::get('/games', [PublicCatalogController::class, 'games'])
                ->name('api.v1.public.games.index');

            Route::get('/games/{slug}', [PublicCatalogController::class, 'show'])
                ->name('api.v1.public.games.show');

            Route::get('/games/{slug}/reviews', [PublicCatalogController::class, 'reviews'])
                ->name('api.v1.public.games.reviews');

            Route::get('/rating-guide', [PublicCatalogController::class, 'ratingGuide'])
                ->name('api.v1.public.rating-guide');

            Route::get('/assets/{gameAsset}', [PublicCatalogController::class, 'streamAsset'])
                ->whereNumber('gameAsset')
                ->name('api.v1.public.assets.stream');
        });

    Route::prefix('games/{slug}')
        ->middleware(['auth:sanctum', 'active_verified', 'throttle:api-authenticated'])
        ->group(function (): void {
            Route::get('/community-rating/me', [CommunityRatingController::class, 'me'])
                ->name('api.v1.games.community-rating.me');

            Route::put('/community-rating', [CommunityRatingController::class, 'upsert'])
                ->name('api.v1.games.community-rating.upsert');

            Route::delete('/community-rating', [CommunityRatingController::class, 'destroy'])
                ->name('api.v1.games.community-rating.destroy');

            Route::get('/feedback-context', [CommunityFeedbackController::class, 'context'])
                ->name('api.v1.games.feedback-context');

            Route::post('/content-feedback', [CommunityFeedbackController::class, 'storeFeedback'])
                ->name('api.v1.games.content-feedback.store');

            Route::post('/reports', [CommunityFeedbackController::class, 'storeReport'])
                ->name('api.v1.games.reports.store');
        });

    Route::get('/player/activity', [PlayerActivityController::class, 'index'])
        ->middleware(['auth:sanctum', 'active_verified', 'throttle:api-authenticated'])
        ->name('api.v1.player.activity.index');

    Route::prefix('auth')->group(function (): void {
        Route::post('/register', [AuthController::class, 'register'])
            ->middleware('throttle:auth-public')
            ->name('api.v1.auth.register');

        Route::post('/login', [AuthController::class, 'login'])
            ->middleware('throttle:auth-login')
            ->name('api.v1.auth.login');

        Route::get('/verify-email/{id}/{hash}', [VerificationController::class, 'verify'])
            ->middleware(['signed:relative', 'throttle:auth-public'])
            ->whereNumber('id')
            ->name('api.v1.auth.verify-email');

        Route::post('/email/verification-notification', [VerificationController::class, 'resend'])
            ->middleware('throttle:auth-public')
            ->name('api.v1.auth.verification.send');

        Route::post('/forgot-password', [PasswordResetController::class, 'forgotPassword'])
            ->middleware('throttle:auth-public')
            ->name('api.v1.auth.password.email');

        Route::post('/reset-password', [PasswordResetController::class, 'resetPassword'])
            ->middleware('throttle:auth-reset')
            ->name('api.v1.auth.password.reset');

        Route::middleware('auth:sanctum')->group(function (): void {
            Route::post('/logout', [AuthController::class, 'logout'])
                ->name('api.v1.auth.logout');

            Route::get('/me', [AuthController::class, 'me'])
                ->middleware('active_verified')
                ->name('api.v1.auth.me');
        });
    });

    Route::prefix('profile')
        ->middleware(['auth:sanctum', 'active_verified'])
        ->group(function (): void {
            Route::patch('/', [ProfileController::class, 'update'])
                ->name('api.v1.profile.update');

            Route::put('/password', [ProfileController::class, 'updatePassword'])
                ->name('api.v1.profile.password.update');
        });

    Route::prefix('developer/profile')
        ->middleware(['auth:sanctum', 'active_verified', 'throttle:api-authenticated'])
        ->group(function (): void {
            Route::get('/', [DeveloperProfileController::class, 'show'])
                ->name('api.v1.developer.profile.show');

            Route::post('/', [DeveloperProfileController::class, 'store'])
                ->name('api.v1.developer.profile.store');

            Route::patch('/', [DeveloperProfileController::class, 'update'])
                ->name('api.v1.developer.profile.update');
        });

    Route::prefix('developer')
        ->middleware(['auth:sanctum', 'active_verified', 'throttle:api-authenticated'])
        ->group(function (): void {
            Route::get('/taxonomies', [TaxonomyController::class, 'index'])
                ->name('api.v1.developer.taxonomies.index');

            Route::get('/dashboard', [DeveloperGameController::class, 'dashboard'])
                ->name('api.v1.developer.dashboard');

            Route::get('/games', [DeveloperSubmissionController::class, 'index'])
                ->name('api.v1.developer.games.index');

            Route::post('/games', [DeveloperSubmissionController::class, 'store'])
                ->can('create', Game::class)
                ->name('api.v1.developer.games.store');

            Route::prefix('games/{game}')
                ->whereNumber('game')
                ->group(function (): void {
                    Route::get('/', [DeveloperGameController::class, 'show'])
                        ->can('view', 'game')
                        ->name('api.v1.developer.games.show');

                    Route::post('/versions', [DeveloperGameController::class, 'storeVersion'])
                        ->can('createVersion', 'game')
                        ->name('api.v1.developer.games.versions.store');

                    Route::patch('/release-status', [DeveloperGameController::class, 'updateReleaseStatus'])
                        ->can('updateReleaseStatus', 'game')
                        ->name('api.v1.developer.games.release-status.update');
                });

            Route::prefix('submissions/{submission}')
                ->whereNumber('submission')
                ->group(function (): void {
                    Route::get('/', [DeveloperSubmissionController::class, 'show'])
                        ->can('view', 'submission')
                        ->name('api.v1.developer.submissions.show');

                    Route::patch('/', [DeveloperSubmissionController::class, 'update'])
                        ->can('update', 'submission')
                        ->name('api.v1.developer.submissions.update');

                    Route::delete('/', [DeveloperSubmissionController::class, 'destroy'])
                        ->can('delete', 'submission')
                        ->name('api.v1.developer.submissions.destroy');

                    Route::post('/assets', [DeveloperAssetController::class, 'store'])
                        ->can('update', 'submission')
                        ->name('api.v1.developer.submissions.assets.store');

                    Route::delete('/assets/{asset}', [DeveloperAssetController::class, 'destroy'])
                        ->whereNumber('asset')
                        ->scopeBindings()
                        ->can('update', 'submission')
                        ->name('api.v1.developer.submissions.assets.destroy');

                    Route::put('/declaration', [DeveloperSubmissionController::class, 'upsertDeclaration'])
                        ->can('update', 'submission')
                        ->name('api.v1.developer.submissions.declaration.upsert');

                    Route::post('/submit', [DeveloperSubmissionController::class, 'submit'])
                        ->can('submit', 'submission')
                        ->name('api.v1.developer.submissions.submit');

                    Route::post('/revisions', [DeveloperSubmissionController::class, 'storeRevision'])
                        ->name('api.v1.developer.submissions.revisions.store');

                    Route::get('/tracker', [DeveloperSubmissionController::class, 'tracker'])
                        ->name('api.v1.developer.submissions.tracker');
                });
        });

    Route::prefix('notifications')
        ->middleware(['auth:sanctum', 'active_verified', 'throttle:api-authenticated'])
        ->group(function (): void {
            Route::get('/', [NotificationController::class, 'index'])
                ->name('api.v1.notifications.index');

            Route::post('/read-all', [NotificationController::class, 'markAllRead'])
                ->name('api.v1.notifications.read-all');

            Route::patch('/{notification}/read', [NotificationController::class, 'markRead'])
                ->whereNumber('notification')
                ->name('api.v1.notifications.read');
        });

    Route::get('/assets/{gameAsset}', AssetStreamController::class)
        ->middleware(['auth:sanctum', 'active_verified', 'throttle:api-authenticated'])
        ->whereNumber('gameAsset')
        ->can('stream', 'gameAsset')
        ->name('api.v1.assets.stream');

    Route::prefix('submissions/{submission}')
        ->middleware(['auth:sanctum', 'active_verified', 'throttle:api-authenticated'])
        ->whereNumber('submission')
        ->group(function (): void {
            Route::get('/ai-result', [AiResultController::class, 'show'])
                ->can('viewAiResult', 'submission')
                ->name('api.v1.submissions.ai-result.show');

            Route::post('/ai-retry', [AiResultController::class, 'retry'])
                ->can('retryAi', 'submission')
                ->name('api.v1.submissions.ai-result.retry');
        });

    Route::prefix('evaluator')
        ->middleware(['auth:sanctum', 'active_verified', 'role:evaluator', 'throttle:api-authenticated'])
        ->group(function (): void {
            Route::get('/queue', [EvaluatorReviewController::class, 'queue'])
                ->name('api.v1.evaluator.queue.index');

            Route::get('/content-feedbacks', [EvaluatorFeedbackController::class, 'index'])
                ->name('api.v1.evaluator.content-feedbacks.index');

            Route::patch('/content-feedbacks/{contentFeedback}', [EvaluatorFeedbackController::class, 'update'])
                ->whereNumber('contentFeedback')
                ->name('api.v1.evaluator.content-feedbacks.update');

            Route::prefix('reviews/{submission}')
                ->whereNumber('submission')
                ->group(function (): void {
                    Route::get('/', [EvaluatorReviewController::class, 'show'])
                        ->name('api.v1.evaluator.reviews.show');

                    Route::post('/start', [EvaluatorReviewController::class, 'start'])
                        ->name('api.v1.evaluator.reviews.start');

                    Route::put('/assessment', [EvaluatorReviewController::class, 'upsertAssessment'])
                        ->name('api.v1.evaluator.reviews.assessment.upsert');

                    Route::post('/decision', [EvaluatorReviewController::class, 'storeDecision'])
                        ->name('api.v1.evaluator.reviews.decision.store');
                });
        });

    Route::prefix('admin/developers')
        ->middleware(['auth:sanctum', 'active_verified', 'role:admin', 'throttle:api-authenticated'])
        ->group(function (): void {
            Route::get('/', [AdminDeveloperVerificationController::class, 'index'])
                ->name('api.v1.admin.developers.index');

            Route::patch('/{developerProfile}/verification', [AdminDeveloperVerificationController::class, 'verify'])
                ->whereNumber('developerProfile')
                ->name('api.v1.admin.developers.verify');
        });

    Route::prefix('admin/users')
        ->middleware(['auth:sanctum', 'active_verified', 'role:admin', 'throttle:api-authenticated'])
        ->group(function (): void {
            Route::get('/', [AdminUserController::class, 'index'])
                ->name('api.v1.admin.users.index');

            Route::patch('/{user}/roles', [AdminUserController::class, 'updateRoles'])
                ->whereNumber('user')
                ->name('api.v1.admin.users.roles.update');

            Route::patch('/{user}/status', [AdminUserController::class, 'updateStatus'])
                ->whereNumber('user')
                ->name('api.v1.admin.users.status.update');

            Route::delete('/{user}', [AdminUserController::class, 'destroy'])
                ->whereNumber('user')
                ->name('api.v1.admin.users.destroy');

            Route::post('/{userId}/restore', [AdminUserController::class, 'restore'])
                ->whereNumber('userId')
                ->name('api.v1.admin.users.restore');
        });

    Route::prefix('admin')
        ->middleware(['auth:sanctum', 'active_verified', 'role:admin', 'throttle:api-authenticated'])
        ->group(function (): void {
            Route::get('/dashboard', [AdminGovernanceController::class, 'dashboard'])
                ->name('api.v1.admin.dashboard');

            Route::get('/audit-logs', [AdminGovernanceController::class, 'auditLogs'])
                ->name('api.v1.admin.audit-logs.index');

            Route::get('/reports', [AdminReportController::class, 'index'])
                ->name('api.v1.admin.reports.index');

            Route::patch('/reports/{communityReport}', [AdminReportController::class, 'update'])
                ->whereNumber('communityReport')
                ->name('api.v1.admin.reports.update');

            Route::prefix('settings')->group(function (): void {
                Route::get('/', [AdminSettingsController::class, 'index'])
                    ->name('api.v1.admin.settings.index');

                Route::patch('/categories/{category}', [AdminSettingsController::class, 'updateCategory'])
                    ->whereNumber('category')
                    ->name('api.v1.admin.settings.categories.update');

                Route::post('/indicators', [AdminSettingsController::class, 'storeIndicator'])
                    ->name('api.v1.admin.settings.indicators.store');

                Route::patch('/indicators/{indicator}', [AdminSettingsController::class, 'updateIndicator'])
                    ->whereNumber('indicator')
                    ->name('api.v1.admin.settings.indicators.update');
            });
        });
});
