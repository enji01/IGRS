<?php

namespace App\Http\Requests\Api\V1\Community;

use App\Enums\ContentFeedbackType;
use App\Enums\ContentSeverity;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreContentFeedbackRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        foreach (['feedback_type', 'suggested_severity'] as $enumField) {
            $value = $this->input($enumField);
            if (is_string($value)) {
                $trimmed = strtolower(trim($value));
                $this->merge([$enumField => $trimmed === '' ? null : $trimmed]);
            }
        }

        foreach (['description', 'evidence_note'] as $field) {
            $value = $this->input($field);
            if (is_string($value)) {
                $trimmed = trim($value);
                $this->merge([$field => $trimmed === '' ? null : $trimmed]);
            }
        }
    }

    /**
     * Intentionally omits Rule::exists on indicator_id so RULE-03 anti-oracle 404 runs before indicator probing.
     *
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'feedback_type' => ['required', 'string', Rule::enum(ContentFeedbackType::class)],
            'indicator_id' => ['nullable', 'integer', 'min:1'],
            'suggested_severity' => ['nullable', 'string', Rule::enum(ContentSeverity::class)],
            'description' => ['required', 'string', 'min:10', 'max:2000'],
            'evidence_note' => ['nullable', 'string', 'max:500'],
        ];
    }
}
