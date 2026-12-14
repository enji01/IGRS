<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\GameAsset;
use App\Services\PrivateAssetStorageService;
use Illuminate\Support\Facades\Gate;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * @tags Private Assets
 */
class AssetStreamController extends Controller
{
    public function __construct(
        private readonly PrivateAssetStorageService $assetStorageService,
    ) {}

    /**
     * Stream an authorized private submission asset with Range support and anti-sniffing security headers.
     */
    public function __invoke(GameAsset $gameAsset): BinaryFileResponse|StreamedResponse|Response
    {
        Gate::authorize('stream', $gameAsset);

        return $this->assetStorageService->stream($gameAsset);
    }
}
