<?php

namespace App\Http\Requests\Api\V1\Public;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class PublicReviewsIndexRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $updates = [];

        if ($this->has('sort') && is_string($this->input('sort'))) {
            $trimmed = Str::lower(trim((string) $this->input('sort')));
            $updates['sort'] = $trimmed === '' ? null : $trimmed;
        }

        if ($this->has('has_review') && is_string($this->input('has_review'))) {
            $raw = Str::lower(trim((string) $this->input('has_review')));
            if ($raw === 'true' || $raw === '1') {
                $updates['has_review'] = true;
            } elseif ($raw === 'false' || $raw === '0') {
                $updates['has_review'] = false;
            }
        }

        if ($updates !== []) {
            $this->merge($updates);
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'sort' => ['nullable', 'string', Rule::in(['latest', 'highest', 'lowest'])],
            'has_review' => ['nullable', 'boolean'],
            'page' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:20'],
        ];
    }
}
