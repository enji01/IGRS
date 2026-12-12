<?php

namespace App\Models;

use App\Enums\AuditActorType;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\MorphTo;
use JsonSerializable;
use LogicException;

#[Fillable([
    'actor_id',
    'actor_type',
    'actor_email',
    'actor_role',
    'action',
    'auditable_type',
    'auditable_id',
    'old_values',
    'new_values',
    'ip_address',
    'user_agent',
])]
class AuditLog extends Model
{
    public const UPDATED_AT = null;

    /**
     * @var list<string>
     */
    public const SENSITIVE_KEY_FRAGMENTS = [
        'password',
        'token',
        'secret',
        'api_key',
        'authorization',
        'cookie',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'actor_type' => AuditActorType::class,
            'old_values' => 'array',
            'new_values' => 'array',
            'created_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        static::creating(function (self $log): void {
            if (is_array($log->old_values)) {
                $log->old_values = self::sanitizeValues($log->old_values);
            }
            if (is_array($log->new_values)) {
                $log->new_values = self::sanitizeValues($log->new_values);
            }
        });

        static::updating(function (): never {
            throw new LogicException('AuditLog records are immutable and cannot be updated.');
        });

        static::deleting(function (): never {
            throw new LogicException('AuditLog records are immutable and cannot be deleted.');
        });
    }

    /**
     * Redact sensitive credential fields recursively (arrays and nested objects) before persisting snapshots.
     *
     * @param  array<string|int, mixed>  $values
     * @return array<string|int, mixed>
     */
    public static function sanitizeValues(array $values): array
    {
        $sanitized = [];

        foreach ($values as $key => $value) {
            $normalizedKey = strtolower((string) $key);

            if (self::isSensitiveKey($normalizedKey)) {
                $sanitized[$key] = '[REDACTED]';

                continue;
            }

            if ($value instanceof JsonSerializable) {
                $serialized = $value->jsonSerialize();
                $sanitized[$key] = is_array($serialized)
                    ? self::sanitizeValues($serialized)
                    : (is_object($serialized) ? self::sanitizeValues(get_object_vars($serialized)) : $serialized);

                continue;
            }

            if (is_object($value)) {
                $sanitized[$key] = self::sanitizeValues(get_object_vars($value));

                continue;
            }

            $sanitized[$key] = is_array($value) ? self::sanitizeValues($value) : $value;
        }

        return $sanitized;
    }

    private static function isSensitiveKey(string $normalizedKey): bool
    {
        foreach (self::SENSITIVE_KEY_FRAGMENTS as $fragment) {
            if (str_contains($normalizedKey, $fragment)) {
                return true;
            }
        }

        return false;
    }

    public function actor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'actor_id');
    }

    public function auditable(): MorphTo
    {
        return $this->morphTo();
    }
}
