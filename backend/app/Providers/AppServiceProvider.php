<?php

namespace App\Providers;

use App\Models\InAppNotification;
use App\Policies\InAppNotificationPolicy;
use Dedoc\Scramble\Scramble;
use Dedoc\Scramble\Support\Generator\Contact;
use Dedoc\Scramble\Support\Generator\License;
use Dedoc\Scramble\Support\Generator\OpenApi;
use Dedoc\Scramble\Support\Generator\Operation;
use Dedoc\Scramble\Support\Generator\Parameter;
use Dedoc\Scramble\Support\Generator\Response as OpenApiResponse;
use Dedoc\Scramble\Support\Generator\Schema;
use Dedoc\Scramble\Support\Generator\SecurityRequirement;
use Dedoc\Scramble\Support\Generator\SecurityScheme;
use Dedoc\Scramble\Support\Generator\Types\IntegerType;
use Dedoc\Scramble\Support\Generator\Types\ObjectType;
use Dedoc\Scramble\Support\Generator\Types\StringType;
use Dedoc\Scramble\Support\RouteInfo;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Str;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        Model::preventLazyLoading(! app()->isProduction());
        Gate::policy(InAppNotification::class, InAppNotificationPolicy::class);

        $this->configureRateLimiters();
        $this->configureNotificationUrls();
        $this->configureOpenApi();
    }

    private function configureRateLimiters(): void
    {
        RateLimiter::for('auth-public', fn (Request $request): Limit => Limit::perMinute(5)
            ->by('public|'.$request->ip()));

        RateLimiter::for('auth-login', function (Request $request): Limit {
            $email = Str::lower(trim((string) $request->input('email', '')));

            return Limit::perMinute(5)->by('login|'.$email.'|'.$request->ip());
        });

        RateLimiter::for('auth-reset', function (Request $request): Limit {
            $email = Str::lower(trim((string) $request->input('email', '')));

            return Limit::perMinute(5)->by('reset|'.$email.'|'.$request->ip());
        });

        RateLimiter::for('api-authenticated', fn (Request $request): Limit => Limit::perMinute(60)
            ->by('api-auth|'.($request->user()?->getKey() ?? $request->ip())));

        RateLimiter::for('api-public', fn (Request $request): Limit => Limit::perMinute(120)
            ->by('api-public|'.$request->ip()));
    }

    private function configureNotificationUrls(): void
    {
        VerifyEmail::createUrlUsing(function (object $notifiable): string {
            $hash = sha1($notifiable->getEmailForVerification());
            $relativeSignedUrl = URL::temporarySignedRoute(
                'api.v1.auth.verify-email',
                now()->addMinutes((int) config('auth.verification.expire', 60)),
                [
                    'id' => $notifiable->getKey(),
                    'hash' => $hash,
                ],
                absolute: false,
            );

            $query = parse_url($relativeSignedUrl, PHP_URL_QUERY);
            $frontendBase = rtrim((string) config('app.frontend_url'), '/');

            return sprintf(
                '%s/verify-email?id=%s&hash=%s&%s',
                $frontendBase,
                urlencode((string) $notifiable->getKey()),
                urlencode($hash),
                (string) $query,
            );
        });

        ResetPassword::createUrlUsing(function (object $notifiable, string $token): string {
            $frontendBase = rtrim((string) config('app.frontend_url'), '/');

            return sprintf(
                '%s/reset-password?%s',
                $frontendBase,
                http_build_query([
                    'token' => $token,
                    'email' => $notifiable->getEmailForPasswordReset(),
                ]),
            );
        });
    }

    private function configureOpenApi(): void
    {
        Scramble::configure()
            ->withDocumentTransformers(function (OpenApi $openApi): void {
                $openApi->info
                    ->setContact(new Contact(
                        name: 'IGRS Engineering Team',
                        email: 'igrs-support@example.com',
                    ))
                    ->setLicense(new License(
                        name: 'MIT',
                        identifier: 'MIT',
                    ));

                $openApi->components->addSecurityScheme(
                    'BearerAuth',
                    SecurityScheme::http('bearer', 'Sanctum')
                        ->as('BearerAuth')
                        ->setDescription('Laravel Sanctum Bearer Token authentication.'),
                );

                $detailSchema = $openApi->components->schemas['PublicGameDetailResource'] ?? null;
                if ($detailSchema instanceof Schema && $detailSchema->type instanceof ObjectType) {
                    $summaryProp = $detailSchema->type->properties['community_rating_summary'] ?? null;
                    if ($summaryProp instanceof ObjectType) {
                        $summaryProp->addProperty('distribution', $this->communityRatingDistributionSchema());
                    }
                }
            })
            ->withOperationTransformers(function (Operation $operation, RouteInfo $routeInfo): void {
                $routeName = $routeInfo->route->getName();

                if ($routeName === 'api.v1.health') {
                    $operation
                        ->summary('Health check endpoint')
                        ->description('Verify IGRS REST API availability and operational service readiness.');

                    return;
                }

                $middleware = $routeInfo->route->gatherMiddleware();

                $errorSchema = Schema::fromType(
                    (new ObjectType)
                        ->addProperty('message', new StringType)
                        ->addProperty('code', new StringType)
                        ->setRequired(['message']),
                );

                if ($routeName === 'api.v1.auth.register' && is_array($operation->responses)) {
                    foreach ($operation->responses as $response) {
                        if ($response instanceof OpenApiResponse && (int) $response->code === 200) {
                            $response
                                ->setCode(201)
                                ->setDescription('Player account registered. Verification link sent via email.');
                        }
                    }
                }

                if ($routeName === 'api.v1.auth.login') {
                    $operation
                        ->addResponse(
                            OpenApiResponse::make(401)
                                ->setDescription('Invalid email or password.')
                                ->setContent('application/json', $errorSchema),
                        )
                        ->addResponse(
                            OpenApiResponse::make(403)
                                ->setDescription('Account suspended (ACCOUNT_SUSPENDED) or email not verified (EMAIL_NOT_VERIFIED).')
                                ->setContent('application/json', $errorSchema),
                        );
                }

                if ($routeName === 'api.v1.auth.verify-email') {
                    $operation
                        ->addParameters([
                            Parameter::make('expires', 'query')
                                ->required(true)
                                ->setSchema(Schema::fromType(new IntegerType))
                                ->description('Unix timestamp expiration for the relative signed verification URL.'),
                            Parameter::make('signature', 'query')
                                ->required(true)
                                ->setSchema(Schema::fromType(new StringType))
                                ->description('HMAC signature validating the verification URL parameters.'),
                        ])
                        ->addResponse(
                            OpenApiResponse::make(403)
                                ->setDescription('Invalid/expired signature, mismatched hash, or suspended account.')
                                ->setContent('application/json', $errorSchema),
                        )
                        ->addResponse(
                            OpenApiResponse::make(404)
                                ->setDescription('Target user record not found.')
                                ->setContent('application/json', $errorSchema),
                        );
                }

                if ($routeName === 'api.v1.auth.password.reset') {
                    $operation->addResponse(
                        OpenApiResponse::make(403)
                            ->setDescription('Suspended accounts cannot reset passwords (ACCOUNT_SUSPENDED).')
                            ->setContent('application/json', $errorSchema),
                    );
                }

                if ($routeName === 'api.v1.developer.profile.store' && is_array($operation->responses)) {
                    foreach ($operation->responses as $response) {
                        if ($response instanceof OpenApiResponse && (int) $response->code === 200) {
                            $response
                                ->setCode(201)
                                ->setDescription('Developer studio profile registered with initial pending status.');
                        }
                    }

                    $operation->addResponse(
                        OpenApiResponse::make(409)
                            ->setDescription('Developer profile already exists for this account (DEVELOPER_PROFILE_ALREADY_EXISTS).')
                            ->setContent('application/json', $errorSchema),
                    );
                }

                if (in_array($routeName, ['api.v1.developer.profile.show', 'api.v1.developer.profile.update'], true)) {
                    $operation
                        ->addResponse(
                            OpenApiResponse::make(404)
                                ->setDescription('Developer profile has not been registered yet (DEVELOPER_PROFILE_NOT_FOUND).')
                                ->setContent('application/json', $errorSchema),
                        )
                        ->addResponse(
                            OpenApiResponse::make(409)
                                ->setDescription('Developer profile is archived (DEVELOPER_PROFILE_ARCHIVED) or locked while pending verification (DEVELOPER_PROFILE_LOCKED).')
                                ->setContent('application/json', $errorSchema),
                        );
                }

                if ($routeName === 'api.v1.admin.developers.verify') {
                    $operation
                        ->addResponse(
                            OpenApiResponse::make(404)
                                ->setDescription('Developer profile record not found.')
                                ->setContent('application/json', $errorSchema),
                        )
                        ->addResponse(
                            OpenApiResponse::make(409)
                                ->setDescription('Non-pending state transition, suspended target account, or deleted target user.')
                                ->setContent('application/json', $errorSchema),
                        );
                }

                if (in_array($routeName, [
                    'api.v1.developer.games.store',
                    'api.v1.developer.games.versions.store',
                    'api.v1.developer.submissions.assets.store',
                    'api.v1.developer.submissions.revisions.store',
                    'api.v1.admin.settings.indicators.store',
                    'api.v1.games.content-feedback.store',
                    'api.v1.games.reports.store',
                ], true) && is_array($operation->responses)) {
                    $description201 = match ($routeName) {
                        'api.v1.developer.games.store' => 'Game metadata, initial v1.0.0 version, and Draft submission created.',
                        'api.v1.developer.games.versions.store' => 'New game version (Minor Patch or Content Update) and Draft submission created.',
                        'api.v1.developer.submissions.revisions.store' => 'Editable Draft revision attempt created from revision_required parent.',
                        'api.v1.admin.settings.indicators.store' => 'Classification indicator registered in IGRS master settings.',
                        'api.v1.games.content-feedback.store' => 'Community content feedback submitted for Evaluator review.',
                        'api.v1.games.reports.store' => 'Community moderation report submitted for Administrator review.',
                        default => 'Private submission asset uploaded and persisted.',
                    };
                    foreach ($operation->responses as $response) {
                        if ($response instanceof OpenApiResponse && (int) $response->code === 200) {
                            $response
                                ->setCode(201)
                                ->setDescription($description201);
                        }
                    }
                }

                if (in_array($routeName, [
                    'api.v1.developer.games.show',
                    'api.v1.developer.games.versions.store',
                    'api.v1.developer.games.release-status.update',
                    'api.v1.developer.submissions.show',
                    'api.v1.developer.submissions.update',
                    'api.v1.developer.submissions.destroy',
                    'api.v1.developer.submissions.assets.store',
                    'api.v1.developer.submissions.assets.destroy',
                    'api.v1.developer.submissions.declaration.upsert',
                    'api.v1.developer.submissions.submit',
                    'api.v1.developer.submissions.revisions.store',
                    'api.v1.developer.submissions.tracker',
                    'api.v1.notifications.read',
                    'api.v1.submissions.ai-result.show',
                    'api.v1.submissions.ai-result.retry',
                    'api.v1.evaluator.reviews.show',
                    'api.v1.evaluator.reviews.start',
                    'api.v1.evaluator.reviews.assessment.upsert',
                    'api.v1.evaluator.reviews.decision.store',
                    'api.v1.admin.settings.categories.update',
                    'api.v1.admin.settings.indicators.update',
                    'api.v1.admin.users.destroy',
                    'api.v1.admin.users.restore',
                    'api.v1.public.games.show',
                    'api.v1.public.games.reviews',
                    'api.v1.games.community-rating.me',
                    'api.v1.games.community-rating.upsert',
                    'api.v1.games.community-rating.destroy',
                    'api.v1.games.feedback-context',
                    'api.v1.games.content-feedback.store',
                    'api.v1.games.reports.store',
                    'api.v1.evaluator.content-feedbacks.update',
                    'api.v1.admin.reports.update',
                ], true)) {
                    $description404 = match ($routeName) {
                        'api.v1.admin.users.destroy', 'api.v1.admin.users.restore' => 'Target user account not found or already archived (USER_NOT_FOUND).',
                        'api.v1.admin.settings.categories.update' => 'IGRS classification category not found.',
                        'api.v1.admin.settings.indicators.update' => 'Classification indicator not found (INDICATOR_NOT_FOUND).',
                        'api.v1.notifications.read' => 'Notification record not found.',
                        'api.v1.evaluator.content-feedbacks.update' => 'Content feedback record not found (CONTENT_FEEDBACK_NOT_FOUND).',
                        'api.v1.admin.reports.update' => 'Community report record not found (COMMUNITY_REPORT_NOT_FOUND).',
                        'api.v1.games.reports.store' => 'Public released game not found (PUBLIC_GAME_NOT_FOUND) or active target review missing (REPORTED_TARGET_NOT_FOUND).',
                        'api.v1.games.community-rating.destroy' => 'Public game not found (PUBLIC_GAME_NOT_FOUND) or active user rating missing (COMMUNITY_RATING_NOT_FOUND).',
                        'api.v1.public.games.show', 'api.v1.public.games.reviews', 'api.v1.games.community-rating.me', 'api.v1.games.community-rating.upsert', 'api.v1.games.feedback-context', 'api.v1.games.content-feedback.store' => 'Public released game not found (PUBLIC_GAME_NOT_FOUND).',
                        default => 'Game, submission, or scoped asset record not found.',
                    };

                    $operation->addResponse(
                        OpenApiResponse::make(404)
                            ->setDescription($description404)
                            ->setContent('application/json', $errorSchema),
                    );
                }

                if (in_array($routeName, [
                    'api.v1.developer.games.versions.store',
                    'api.v1.developer.games.release-status.update',
                    'api.v1.developer.submissions.update',
                    'api.v1.developer.submissions.destroy',
                    'api.v1.developer.submissions.assets.store',
                    'api.v1.developer.submissions.assets.destroy',
                    'api.v1.developer.submissions.declaration.upsert',
                    'api.v1.developer.submissions.submit',
                    'api.v1.developer.submissions.revisions.store',
                    'api.v1.submissions.ai-result.retry',
                    'api.v1.evaluator.reviews.start',
                    'api.v1.evaluator.reviews.assessment.upsert',
                    'api.v1.evaluator.reviews.decision.store',
                    'api.v1.admin.settings.indicators.update',
                    'api.v1.admin.users.restore',
                    'api.v1.games.content-feedback.store',
                    'api.v1.games.reports.store',
                    'api.v1.evaluator.content-feedbacks.update',
                    'api.v1.admin.reports.update',
                ], true)) {
                    $description409 = match ($routeName) {
                        'api.v1.admin.settings.indicators.update' => 'Cannot deactivate the last active classification indicator (CANNOT_DEACTIVATE_LAST_INDICATOR).',
                        'api.v1.admin.users.restore' => 'Target user account is not archived (USER_NOT_ARCHIVED).',
                        'api.v1.games.content-feedback.store' => 'Pending content feedback already exists for this game and indicator (FEEDBACK_ALREADY_PENDING).',
                        'api.v1.games.reports.store' => 'Open moderation report already exists for this target (REPORT_ALREADY_OPEN).',
                        'api.v1.evaluator.content-feedbacks.update' => 'Content feedback is closed or status transition is invalid (FEEDBACK_ALREADY_CLOSED / INVALID_STATUS_TRANSITION).',
                        'api.v1.admin.reports.update' => 'Community report is closed or status transition is invalid (REPORT_ALREADY_CLOSED / INVALID_STATUS_TRANSITION).',
                        default => 'Workflow state conflict (SUBMISSION_LOCKED, PUBLISHED_GAME_TITLE_LOCKED, ACTIVE_SUBMISSION_IN_PROGRESS, REVISION_ALREADY_EXISTS, GAME_NOT_CLASSIFIED, MINOR_PATCH_REQUIRES_APPROVED_VERSION, DRAFT_DELETE_FORBIDDEN, ASSET_LIMIT_REACHED, ASSET_SOURCE_MISSING, AI_RETRY_LIMIT_REACHED, EVALUATION_CLAIMED_BY_OTHER, SUBMISSION_NOT_UNDER_EVALUATION, or INVALID_STATUS_TRANSITION).',
                    };

                    $operation->addResponse(
                        OpenApiResponse::make(409)
                            ->setDescription($description409)
                            ->setContent('application/json', $errorSchema),
                    );
                }

                if ($routeName === 'api.v1.submissions.ai-result.retry') {
                    $operation->addResponse(
                        OpenApiResponse::make(429)
                            ->setDescription('Manual AI retry cooldown active (AI_RETRY_COOLDOWN).')
                            ->setContent('application/json', $errorSchema),
                    );
                }

                if ($routeName === 'api.v1.developer.submissions.submit') {
                    $validationErrorsSchema = Schema::fromType(
                        (new ObjectType)
                            ->addProperty('message', new StringType)
                            ->addProperty('errors', new ObjectType)
                            ->setRequired(['message', 'errors']),
                    );

                    $operation->addResponse(
                        OpenApiResponse::make(422)
                            ->setDescription('Minimum submission completeness or active content declaration requirements not met.')
                            ->setContent('application/json', $validationErrorsSchema),
                    );
                }

                if (in_array($routeName, ['api.v1.notifications.index', 'api.v1.admin.users.destroy'], true)) {
                    $validationErrorsSchema = Schema::fromType(
                        (new ObjectType)
                            ->addProperty('message', new StringType)
                            ->addProperty('errors', new ObjectType)
                            ->setRequired(['message', 'errors']),
                    );

                    $description422 = $routeName === 'api.v1.admin.users.destroy'
                        ? 'Self-archive or archiving the last active verified Administrator is blocked.'
                        : 'Invalid notification filter or pagination query parameters.';

                    $operation->addResponse(
                        OpenApiResponse::make(422)
                            ->setDescription($description422)
                            ->setContent('application/json', $validationErrorsSchema),
                    );
                }

                if ($routeName === 'api.v1.public.assets.stream') {
                    foreach ($operation->parameters as $parameter) {
                        if ($parameter->name === 'gameAsset' && $parameter->in === 'path') {
                            $parameter->setSchema(Schema::fromType(new IntegerType));
                        }
                    }
                }

                if (in_array($routeName, ['api.v1.assets.stream', 'api.v1.public.assets.stream'], true)) {
                    $operation
                        ->addResponse(
                            OpenApiResponse::make(200)
                                ->setDescription('Binary asset stream with nosniff and cache headers.')
                                ->setContent('application/octet-stream', Schema::fromType((new StringType)->format('binary'))),
                        )
                        ->addResponse(
                            OpenApiResponse::make(206)
                                ->setDescription('Partial binary asset content stream for HTTP Range requests.')
                                ->setContent('application/octet-stream', Schema::fromType((new StringType)->format('binary'))),
                        )
                        ->addResponse(
                            OpenApiResponse::make(404)
                                ->setDescription('Asset metadata or underlying storage file not found.')
                                ->setContent('application/json', $errorSchema),
                        );
                }

                if (in_array('auth:sanctum', $middleware, true)) {
                    $operation->addSecurity(new SecurityRequirement(['BearerAuth' => []]));

                    $operation->addResponse(
                        OpenApiResponse::make(401)
                            ->setDescription('Unauthenticated or revoked Sanctum Bearer token.')
                            ->setContent('application/json', $errorSchema),
                    );
                }

                $hasRbacOrVerified = collect($middleware)->contains(
                    fn (string $item): bool => $item === 'active_verified' || str_starts_with($item, 'role:'),
                );

                if (in_array($routeName, [
                    'api.v1.games.community-rating.upsert',
                    'api.v1.games.community-rating.destroy',
                ], true) && is_array($operation->responses)) {
                    foreach ($operation->responses as $response) {
                        if (! $response instanceof OpenApiResponse || (int) $response->code !== 200) {
                            continue;
                        }
                        $jsonSchema = $response->content['application/json'] ?? null;
                        if ($jsonSchema instanceof Schema && $jsonSchema->type instanceof ObjectType) {
                            $dataObj = $jsonSchema->type->properties['data'] ?? null;
                            if ($dataObj instanceof ObjectType) {
                                $summaryObj = $dataObj->properties['summary'] ?? null;
                                if ($summaryObj instanceof ObjectType) {
                                    $summaryObj->addProperty('distribution', $this->communityRatingDistributionSchema());
                                }
                            }
                        }
                    }
                }

                if ($hasRbacOrVerified || in_array($routeName, [
                    'api.v1.games.community-rating.upsert',
                    'api.v1.games.community-rating.destroy',
                    'api.v1.games.content-feedback.store',
                    'api.v1.games.reports.store',
                    'api.v1.evaluator.content-feedbacks.update',
                    'api.v1.admin.reports.update',
                ], true)) {
                    $description403 = match ($routeName) {
                        'api.v1.games.community-rating.upsert', 'api.v1.games.community-rating.destroy' => 'Forbidden due to RULE-06 COI guard (COI_SELF_RATING_FORBIDDEN / COI_EVALUATOR_CONFLICT_FORBIDDEN) or missing Player role (PLAYER_ROLE_REQUIRED).',
                        'api.v1.games.content-feedback.store' => 'Forbidden due to RULE-06 COI guard (COI_SELF_FEEDBACK_FORBIDDEN / COI_EVALUATOR_CONFLICT_FORBIDDEN) or missing Player role (PLAYER_ROLE_REQUIRED).',
                        'api.v1.games.reports.store' => 'Forbidden due to self-review report (SELF_REPORT_FORBIDDEN) or missing Player role (PLAYER_ROLE_REQUIRED).',
                        'api.v1.evaluator.content-feedbacks.update' => 'Forbidden due to Evaluator RULE-06 COI guard (COI_SELF_REVIEW_FORBIDDEN) or missing Evaluator role.',
                        'api.v1.admin.reports.update' => 'Forbidden due to Admin RULE-06 self-moderation guard (COI_SELF_MODERATION_FORBIDDEN) or missing Admin role.',
                        default => 'Forbidden due to suspended account, unverified email, or insufficient role permissions.',
                    };

                    $operation->addResponse(
                        OpenApiResponse::make(403)
                            ->setDescription($description403)
                            ->setContent('application/json', $errorSchema),
                    );
                }
            });
    }

    private function communityRatingDistributionSchema(): ObjectType
    {
        return (new ObjectType)
            ->addProperty('5', new IntegerType)
            ->addProperty('4', new IntegerType)
            ->addProperty('3', new IntegerType)
            ->addProperty('2', new IntegerType)
            ->addProperty('1', new IntegerType)
            ->setRequired(['5', '4', '3', '2', '1']);
    }
}
