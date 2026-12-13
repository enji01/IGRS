<?php

namespace App\Http\Requests\Api\V1\Developer;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;

class StoreDeveloperProfileRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $merged = [];

        foreach (['studio_name', 'country'] as $field) {
            if (is_string($this->input($field))) {
                $merged[$field] = trim($this->input($field));
            }
        }

        if (is_string($this->input('contact_email'))) {
            $merged['contact_email'] = Str::lower(trim($this->input('contact_email')));
        }

        foreach (['website_url', 'contact_phone', 'supporting_document_note'] as $optionalField) {
            if (is_string($this->input($optionalField))) {
                $trimmed = trim($this->input($optionalField));
                $merged[$optionalField] = $trimmed === '' ? null : $trimmed;
            }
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
            'studio_name' => ['required', 'string', 'min:2', 'max:150'],
            'country' => ['required', 'string', 'min:2', 'max:100'],
            'website_url' => ['nullable', 'string', 'url:http,https', 'max:255'],
            'contact_email' => ['required', 'string', 'email', 'max:255'],
            'contact_phone' => ['nullable', 'string', 'max:50'],
            'supporting_document_note' => ['nullable', 'string', 'max:2000'],
        ];
    }
}
