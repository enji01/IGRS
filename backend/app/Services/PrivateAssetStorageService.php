<?php

namespace App\Services;

use App\Models\GameAsset;
use App\Models\Submission;
use finfo;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Manages configurable private disk storage and driver-aware authorized asset streaming.
 */
class PrivateAssetStorageService
{
    private const DEFAULT_DISK = 'private';

    /**
     * Strict server-side MIME-to-extension map derived solely from finfo magic bytes.
     *
     * @var array<string, string>
     */
    private const MIME_EXTENSION_MAP = [
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
        'application/pdf' => 'pdf',
        'video/mp4' => 'mp4',
        'video/webm' => 'webm',
        'audio/mpeg' => 'mp3',
        'audio/ogg' => 'ogg',
        'application/ogg' => 'ogg',
        'audio/wav' => 'wav',
        'audio/x-wav' => 'wav',
    ];

    /**
     * @return array{
     *     storage_disk: string,
     *     storage_key: string,
     *     mime_type: string,
     *     original_filename: string,
     *     file_size_bytes: int
     * }
     */
    public function store(Submission $submission, UploadedFile $file): array
    {
        $realPath = $file->getRealPath();
        if ($realPath === false || ! is_file($realPath)) {
            throw new RuntimeException('Uploaded temporary asset file is unavailable.');
        }

        $finfo = new finfo(FILEINFO_MIME_TYPE);
        $detectedMime = $finfo->file($realPath);
        if (! is_string($detectedMime) || ! isset(self::MIME_EXTENSION_MAP[$detectedMime])) {
            throw new RuntimeException(sprintf('Unsupported server-detected MIME type [%s].', (string) $detectedMime));
        }

        $extension = self::MIME_EXTENSION_MAP[$detectedMime];
        $filename = sprintf('%s.%s', Str::uuid()->toString(), $extension);
        $directory = sprintf('submissions/%d', $submission->id);

        $storedKey = Storage::disk(self::DEFAULT_DISK)->putFileAs($directory, $file, $filename);
        if (! is_string($storedKey) || $storedKey === '') {
            throw new RuntimeException('Failed to persist asset to private storage.');
        }

        return [
            'storage_disk' => self::DEFAULT_DISK,
            'storage_key' => $storedKey,
            'mime_type' => $detectedMime,
            'original_filename' => $this->sanitizeFilename($file->getClientOriginalName(), $extension),
            'file_size_bytes' => max(0, (int) ($file->getSize() ?? 0)),
        ];
    }

    /**
     * Copy an existing private asset file to a new submission directory cleanly.
     *
     * @return array{storage_disk: string, storage_key: string}
     */
    public function copyToSubmission(GameAsset $sourceAsset, Submission $targetSubmission): array
    {
        $sourceDiskName = $sourceAsset->storage_disk ?: self::DEFAULT_DISK;
        $sourceDisk = Storage::disk($sourceDiskName);

        if (! $sourceDisk->exists($sourceAsset->storage_key)) {
            throw new HttpResponseException(response()->json([
                'message' => 'A source asset file could not be found in storage.',
                'code' => 'ASSET_SOURCE_MISSING',
            ], Response::HTTP_CONFLICT));
        }

        $extension = self::MIME_EXTENSION_MAP[$sourceAsset->mime_type]
            ?? (strtolower((string) pathinfo($sourceAsset->storage_key, PATHINFO_EXTENSION)) ?: 'bin');

        $targetKey = sprintf('submissions/%d/%s.%s', $targetSubmission->id, Str::uuid()->toString(), $extension);
        $targetDisk = Storage::disk(self::DEFAULT_DISK);

        if ($sourceDiskName === self::DEFAULT_DISK) {
            $copied = $targetDisk->copy($sourceAsset->storage_key, $targetKey);
        } else {
            $stream = $sourceDisk->readStream($sourceAsset->storage_key);
            if (! is_resource($stream)) {
                throw new RuntimeException('Failed to open source asset stream for cloning.');
            }
            try {
                $copied = $targetDisk->writeStream($targetKey, $stream);
            } finally {
                fclose($stream);
            }
        }

        if ($copied !== true) {
            throw new RuntimeException('Failed to duplicate asset in private storage.');
        }

        return [
            'storage_disk' => self::DEFAULT_DISK,
            'storage_key' => $targetKey,
        ];
    }

    public function delete(?string $disk, ?string $storageKey): void
    {
        if (! is_string($storageKey) || $storageKey === '') {
            return;
        }

        $resolvedDisk = is_string($disk) && $disk !== '' ? $disk : self::DEFAULT_DISK;
        $adapter = Storage::disk($resolvedDisk);

        if ($adapter->exists($storageKey)) {
            $adapter->delete($storageKey);
        }
    }

    public function stream(GameAsset $asset): BinaryFileResponse|StreamedResponse|Response
    {
        $diskName = $asset->storage_disk ?: self::DEFAULT_DISK;
        $disk = Storage::disk($diskName);

        if (! $disk->exists($asset->storage_key)) {
            throw new HttpResponseException(response()->json([
                'message' => 'Requested asset file could not be found in storage.',
                'code' => 'ASSET_FILE_MISSING',
            ], Response::HTTP_NOT_FOUND));
        }

        $headers = [
            'Content-Type' => $asset->mime_type ?: 'application/octet-stream',
            'Content-Disposition' => 'inline',
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, no-store, must-revalidate',
        ];

        $driver = config("filesystems.disks.{$diskName}.driver", 'local');

        if ($driver === 'local' && method_exists($disk, 'path')) {
            $absolutePath = $disk->path($asset->storage_key);
            if (is_file($absolutePath)) {
                return response()->file($absolutePath, $headers);
            }
        }

        return $disk->response($asset->storage_key, $asset->original_filename, $headers);
    }

    private function sanitizeFilename(string $rawFilename, string $fallbackExtension): string
    {
        $base = basename(str_replace('\\', '/', $rawFilename));
        $cleaned = preg_replace('/[\x00-\x1F\x7F]/u', '', $base);
        $trimmed = trim(is_string($cleaned) ? $cleaned : '');

        if ($trimmed === '' || $trimmed === '.' || $trimmed === '..') {
            return "asset.{$fallbackExtension}";
        }

        return mb_substr($trimmed, 0, 255);
    }
}
