<?php

namespace App\Http\Requests\Api\V1\Developer;

use App\Enums\ContentSeverity;
use App\Models\ClassificationIndicator;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class UpsertContentDeclarationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $normalized = [];

        if ($this->has('additional_notes') && is_string($this->input('additional_notes'))) {
            $trimmed = trim($this->input('additional_notes'));
            $normalized['additional_notes'] = $trimmed === '' ? null : $trimmed;
        }

        if ($this->has('details') && is_array($this->input('details'))) {
            $details = [];
            foreach ($this->input('details') as $index => $detail) {
                if (! is_array($detail)) {
                    $details[$index] = $detail;

                    continue;
                }

                if (isset($detail['developer_notes']) && is_string($detail['developer_notes'])) {
                    $trimmedNotes = trim($detail['developer_notes']);
                    $detail['developer_notes'] = $trimmedNotes === '' ? null : $trimmedNotes;
                }

                $details[$index] = $detail;
            }

            $normalized['details'] = $details;
        }

        if ($normalized !== []) {
            $this->merge($normalized);
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'additional_notes' => ['nullable', 'string', 'max:2000'],
            'confirmed_accurate' => ['required', 'boolean'],
            'details' => ['required', 'array', 'min:1'],
            'details.*.indicator_id' => [
                'required',
                'integer',
                'distinct',
                Rule::exists('classification_indicators', 'id')->where('is_active', true),
            ],
            'details.*.is_present' => ['required', 'boolean'],
            'details.*.severity' => ['required', 'string', Rule::enum(ContentSeverity::class)],
            'details.*.developer_notes' => ['nullable', 'string', 'max:1000'],
        ];
    }

    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->isNotEmpty()) {
                    return;
                }

                $details = $this->input('details', []);
                foreach ($details as $index => $detail) {
                    $isPresent = filter_var($detail['is_present'] ?? false, FILTER_VALIDATE_BOOLEAN);
                    $severity = (string) ($detail['severity'] ?? '');

                    if ($isPresent && $severity === ContentSeverity::None->value) {
                        $validator->errors()->add(
                            "details.{$index}.severity",
                            'Severity cannot be [none] when the content indicator is marked as present.',
                        );
                    }
                }

                $confirmedAccurate = filter_var($this->input('confirmed_accurate', false), FILTER_VALIDATE_BOOLEAN);
                if (! $confirmedAccurate) {
                    return;
                }

                $activeIndicatorIds = ClassificationIndicator::query()
                    ->where('is_active', true)
                    ->pluck('id')
                    ->map(fn (mixed $id): int => (int) $id)
                    ->all();

                $submittedIndicatorIds = collect($details)
                    ->pluck('indicator_id')
                    ->map(fn (mixed $id): int => (int) $id)
                    ->all();

                $missingIndicatorIds = array_diff($activeIndicatorIds, $submittedIndicatorIds);
                if ($missingIndicatorIds !== []) {
                    $validator->errors()->add(
                        'details',
                        'All active IGRS classification indicators must be evaluated before confirming accuracy.',
                    );
                }
            },
        ];
    }
}
