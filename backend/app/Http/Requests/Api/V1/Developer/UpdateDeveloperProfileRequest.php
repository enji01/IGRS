<?php

namespace App\Http\Requests\Api\V1\Developer;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;

class UpdateDeveloperProfileRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $merged = [];

        foreach (['studio_name', 'country'] as $field) {
            if ($this->exists($field) && is_string($this->input($field))) {
                $merged[$field] = trim($this->input($field));
            }
        }

        if ($this->exists('contact_email') && is_string($this->input('contact_email'))) {
            $merged['contact_email'] = Str::lower(trim($this->input('contact_email')));
        }

        foreach (['website_url', 'contact_phone', 'supporting_document_note'] as $optionalField) {
            if ($this->exists($optionalField) && is_string($this->input($optionalField))) {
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
            'studio_name' => ['sometimes', 'required', 'string', 'min:2', 'max:150'],
            'country' => ['sometimes', 'required', 'string', 'min:2', 'max:100'],
            'website_url' => ['sometimes', 'nullable', 'string', 'url:http,https', 'max:255'],
            'contact_email' => ['sometimes', 'required', 'string', 'email', 'max:255'],
            'contact_phone' => ['sometimes', 'nullable', 'string', 'max:50'],
            'supporting_document_note' => ['sometimes', 'nullable', 'string', 'max:2000'],
        ];
    }
}
