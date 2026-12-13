<?php

namespace App\Http\Requests\Api\V1\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class VerifyDeveloperProfileRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $merged = [];

        if (is_string($this->input('verification_status'))) {
            $merged['verification_status'] = Str::lower(trim($this->input('verification_status')));
        }

        if ($this->exists('rejection_reason') && is_string($this->input('rejection_reason'))) {
            $trimmedReason = trim($this->input('rejection_reason'));
            $merged['rejection_reason'] = $trimmedReason === '' ? null : $trimmedReason;
        }

        if ($merged !== []) {
            $this->merge($merged);
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'verification_status' => ['required', 'string', Rule::in(['verified', 'rejected'])],
            'rejection_reason' => [
                'exclude_unless:verification_status,rejected',
                'required_if:verification_status,rejected',
                'nullable',
                'string',
                'min:10',
                'max:1000',
            ],
        ];
    }
}
