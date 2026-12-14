<?php

namespace App\Exceptions;

use RuntimeException;

/**
 * Thrown when the AI pipeline encounters a permanent auth, configuration, or schema error.
 */
class NonRetryableAiException extends RuntimeException
{
    public function __construct(
        string $message,
        public readonly string $errorCode = 'AI_NON_RETRYABLE_ERROR',
        public readonly ?int $httpStatus = null,
    ) {
        parent::__construct($message);
    }
}
