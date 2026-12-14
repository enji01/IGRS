<?php

namespace App\Http\Requests\Api\V1\Evaluator;

use App\Enums\ContentSeverity;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class SaveAssessmentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $merge = [];

        if ($this->has('assessment_summary') && is_string($this->input('assessment_summary'))) {
            $trimmed = trim($this->input('assessment_summary'));
            $merge['assessment_summary'] = $trimmed === '' ? null : $trimmed;
        }

        if (is_array($this->input('details'))) {
            $normalizedDetails = [];
            foreach ($this->input('details') as $index => $detail) {
                if (! is_array($detail)) {
                    $normalizedDetails[$index] = $detail;

                    continue;
                }

                $isPresent = filter_var($detail['is_present'] ?? false, FILTER_VALIDATE_BOOLEAN);
                $notes = array_key_exists('evaluator_notes', $detail) && is_string($detail['evaluator_notes'])
                    ? trim($detail['evaluator_notes'])
                    : ($detail['evaluator_notes'] ?? null);

                $normalizedDetails[$index] = [
                    ...$detail,
                    'severity' => $isPresent ? ($detail['severity'] ?? null) : ContentSeverity::None->value,
                    'evaluator_notes' => $notes === '' ? null : $notes,
                ];
            }

            $merge['details'] = $normalizedDetails;
        }

        if ($merge !== []) {
            $this->merge($merge);
        }
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'recommended_category_id' => [
                'nullable',
                'integer',
                Rule::exists('classification_categories', 'id')->where('is_active', true),
            ],
            'assessment_summary' => ['nullable', 'string', 'max:5000'],
            'details' => ['required', 'array', 'min:1'],
            'details.*.indicator_id' => [
                'required',
                'integer',
                'distinct',
                Rule::exists('classification_indicators', 'id')->where('is_active', true),
            ],
            'details.*.is_present' => ['required', 'boolean'],
            'details.*.severity' => ['required', 'string', Rule::in(['none', 'mild', 'moderate', 'strong'])],
            'details.*.evaluator_notes' => ['nullable', 'string', 'max:1000'],
        ];
    }

    public function after(): array
    {
        return [
            function (Validator $validator): void {
                $details = $this->input('details');
                if (! is_array($details)) {
                    return;
                }

                foreach ($details as $index => $detail) {
                    if (! is_array($detail)) {
                        continue;
                    }

                    $isPresent = filter_var($detail['is_present'] ?? false, FILTER_VALIDATE_BOOLEAN);
                    $severity = (string) ($detail['severity'] ?? ContentSeverity::None->value);

                    if ($isPresent && $severity === ContentSeverity::None->value) {
                        $validator->errors()->add(
                            "details.{$index}.severity",
                            'Severity cannot be "none" when an indicator is marked as present.'
                        );
                    }
                }
            },
        ];
    }
}
