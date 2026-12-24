<?php

namespace App\Http\Requests\Api\V1\Community;

use App\Enums\ContentFeedbackStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateContentFeedbackStatusRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        if (is_string($this->input('status'))) {
            $this->merge(['status' => strtolower(trim((string) $this->input('status')))]);
        }
        if (is_string($this->input('resolution_notes'))) {
            $trimmed = trim((string) $this->input('resolution_notes'));
            $this->merge(['resolution_notes' => $trimmed === '' ? null : $trimmed]);
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $requiresNotes = in_array($this->input('status'), [
            ContentFeedbackStatus::Actioned->value,
            ContentFeedbackStatus::Dismissed->value,
        ], true);

        return [
            'status' => [
                'required',
                'string',
                Rule::in([
                    ContentFeedbackStatus::Reviewed->value,
                    ContentFeedbackStatus::Actioned->value,
                    ContentFeedbackStatus::Dismissed->value,
                ]),
            ],
            'resolution_notes' => [
                $requiresNotes ? 'required' : 'nullable',
                'string',
                $requiresNotes ? 'min:5' : 'min:3',
                'max:2000',
            ],
        ];
    }
}
