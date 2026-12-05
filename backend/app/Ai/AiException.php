<?php

namespace App\Ai;

use RuntimeException;

// An AI request that could not be answered; `code` is the error code the browser translates (`errors.<code>`).
class AiException extends RuntimeException
{
    public function __construct(public readonly string $errorCode, public readonly int $status)
    {
        parent::__construct($errorCode);
    }
}
