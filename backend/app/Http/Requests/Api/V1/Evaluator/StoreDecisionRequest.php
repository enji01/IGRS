<?php

namespace App\Http\Requests\Api\V1\Evaluator;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class StoreDecisionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        if ($this->has('decision_reason') && is_string($this->input('decision_reason'))) {
            $this->merge([
                'decision_reason' => trim($this->input('decision_reason')),
            ]);
        }
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'decision' => ['required', 'string', Rule::in(['approved', 'revision_required', 'rejected'])],
            'age_category_id' => [
                'nullable',
                'integer',
                Rule::exists('classification_categories', 'id')->where('is_active', true),
            ],
            'decision_reason' => ['required', 'string', 'min:10', 'max:5000'],
        ];
    }

    public function after(): array
    {
        return [
            function (Validator $validator): void {
                $decision = (string) $this->input('decision', '');
                $categoryId = $this->input('age_category_id');

                if ($decision === 'approved' && ($categoryId === null || $categoryId === '')) {
                    $validator->errors()->add(
                        'age_category_id',
                        'An active IGRS official age category is required when approving a submission.'
                    );
                }

                if ($decision !== '' && $decision !== 'approved' && $categoryId !== null && $categoryId !== '') {
                    $validator->errors()->add(
                        'age_category_id',
                        'Official age category must not be provided for revision_required or rejected decisions.'
                    );
                }
            },
        ];
    }
}
