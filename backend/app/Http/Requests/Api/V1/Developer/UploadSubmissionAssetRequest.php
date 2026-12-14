<?php

namespace App\Http\Requests\Api\V1\Developer;

use App\Enums\AssetType;
use finfo;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\UploadedFile;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class UploadSubmissionAssetRequest extends FormRequest
{
    /**
     * @var array<string, array{mimes: list<string>, max_kb: int}>
     */
    private const TYPE_CONSTRAINTS = [
        AssetType::Cover->value => [
            'mimes' => ['image/jpeg', 'image/png', 'image/webp'],
            'max_kb' => 5120,
        ],
        AssetType::Screenshot->value => [
            'mimes' => ['image/jpeg', 'image/png', 'image/webp'],
            'max_kb' => 5120,
        ],
        AssetType::Document->value => [
            'mimes' => ['application/pdf'],
            'max_kb' => 10240,
        ],
        AssetType::GameplayVideo->value => [
            'mimes' => ['video/mp4', 'video/webm'],
            'max_kb' => 51200,
        ],
        AssetType::StoryVideo->value => [
            'mimes' => ['video/mp4', 'video/webm'],
            'max_kb' => 51200,
        ],
        AssetType::Trailer->value => [
            'mimes' => ['video/mp4', 'video/webm'],
            'max_kb' => 51200,
        ],
        AssetType::Audio->value => [
            'mimes' => ['audio/mpeg', 'audio/ogg', 'application/ogg', 'audio/wav', 'audio/x-wav'],
            'max_kb' => 15360,
        ],
    ];

    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'asset_type' => ['required', Rule::enum(AssetType::class)],
            'sort_order' => ['nullable', 'integer', 'min:0', 'max:100'],
            'file' => ['required', 'file', 'max:51200'],
        ];
    }

    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->has('asset_type') || $validator->errors()->has('file')) {
                    return;
                }

                $assetType = AssetType::tryFrom((string) $this->input('asset_type'));
                $file = $this->file('file');

                if (! $assetType instanceof AssetType || ! $file instanceof UploadedFile) {
                    return;
                }

                $constraint = self::TYPE_CONSTRAINTS[$assetType->value] ?? null;
                if ($constraint === null) {
                    return;
                }

                $maxBytes = $constraint['max_kb'] * 1024;
                if (($file->getSize() ?? 0) > $maxBytes) {
                    $validator->errors()->add(
                        'file',
                        sprintf('The file may not exceed %d KB for asset type [%s].', $constraint['max_kb'], $assetType->value),
                    );

                    return;
                }

                $realPath = $file->getRealPath();
                if ($realPath === false || ! is_file($realPath)) {
                    $validator->errors()->add('file', 'Uploaded file could not be inspected.');

                    return;
                }

                $finfo = new finfo(FILEINFO_MIME_TYPE);
                $detectedMime = $finfo->file($realPath);

                if (! is_string($detectedMime) || ! in_array($detectedMime, $constraint['mimes'], true)) {
                    $validator->errors()->add(
                        'file',
                        sprintf('Invalid file MIME type [%s] for asset type [%s].', (string) $detectedMime, $assetType->value),
                    );

                    return;
                }

                if (in_array($assetType, [AssetType::Cover, AssetType::Screenshot], true)) {
                    $imageInfo = @getimagesize($realPath);
                    if ($imageInfo === false || empty($imageInfo[0]) || empty($imageInfo[1])) {
                        $validator->errors()->add('file', 'Raster image dimensions could not be verified.');
                    }
                }
            },
        ];
    }
}
