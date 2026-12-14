<?php

namespace App\Http\Requests\Api\V1\Evaluator;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class ListEvaluatorQueueRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $merge = [];

        if ($this->has('status') && is_string($this->input('status'))) {
            $merge['status'] = Str::lower(trim($this->input('status')));
        }

        if ($this->has('search') && is_string($this->input('search'))) {
            $merge['search'] = trim($this->input('search'));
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
            'status' => [
                'nullable',
                'string',
                Rule::in([
                    'active',
                    'waiting_for_review',
                    'ai_unavailable',
                    'under_evaluation',
                    'revision_required',
                    'approved',
                    'rejected',
                    'all',
                ]),
            ],
            'search' => ['nullable', 'string', 'max:100'],
            'page' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:50'],
        ];
    }
}
