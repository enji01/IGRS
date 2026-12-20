<?php

namespace App\Http\Requests\Api\V1\Public;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class PublicGamesIndexRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $updates = [];

        if (! $this->has('search') && $this->has('q')) {
            $qValue = $this->input('q');
            $updates['search'] = is_string($qValue) ? trim($qValue) : $qValue;
        } elseif ($this->has('search') && is_string($this->input('search'))) {
            $updates['search'] = trim((string) $this->input('search'));
        }

        foreach (['age_category' => true, 'genre' => false, 'platform' => false] as $key => $uppercase) {
            if (! $this->has($key)) {
                continue;
            }

            $raw = $this->input($key);
            if ($raw === null || $raw === '') {
                $updates[$key] = null;

                continue;
            }

            if (is_string($raw)) {
                $tokens = array_values(array_filter(
                    array_map(
                        fn (string $item): string => $uppercase ? Str::upper(trim($item)) : Str::lower(trim($item)),
                        explode(',', $raw),
                    ),
                    fn (string $item): bool => $item !== '',
                ));
                $updates[$key] = $tokens === [] ? null : $tokens;

                continue;
            }

            if (is_array($raw)) {
                $normalized = [];
                foreach ($raw as $item) {
                    if (is_string($item)) {
                        $trimmed = $uppercase ? Str::upper(trim($item)) : Str::lower(trim($item));
                        if ($trimmed !== '') {
                            $normalized[] = $trimmed;
                        }
                    } else {
                        $normalized[] = $item;
                    }
                }
                $updates[$key] = $normalized === [] ? null : $normalized;
            }
        }

        if ($this->has('game_mode') && is_string($this->input('game_mode'))) {
            $trimmed = Str::lower(trim((string) $this->input('game_mode')));
            $updates['game_mode'] = $trimmed === '' ? null : $trimmed;
        }

        if ($this->has('sort') && is_string($this->input('sort'))) {
            $trimmed = Str::lower(trim((string) $this->input('sort')));
            $updates['sort'] = $trimmed === '' ? null : $trimmed;
        }

        if ($this->has('language') && is_string($this->input('language'))) {
            $trimmed = trim((string) $this->input('language'));
            $updates['language'] = $trimmed === '' ? null : $trimmed;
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
            'search' => ['nullable', 'string', 'max:100'],
            'age_category' => ['nullable', 'array', 'max:10'],
            'age_category.*' => ['string', Rule::in(['SU', '3+', '7+', '13+', '15+', '18+'])],
            'genre' => ['nullable', 'array', 'max:20'],
            'genre.*' => ['string', 'max:80', 'regex:/^[a-z0-9-]+$/'],
            'platform' => ['nullable', 'array', 'max:20'],
            'platform.*' => ['string', 'max:80', 'regex:/^[a-z0-9-]+$/'],
            'game_mode' => ['nullable', 'string', Rule::in(['single_player', 'multiplayer', 'both'])],
            'language' => ['nullable', 'string', 'max:50'],
            'sort' => ['nullable', 'string', Rule::in(['latest', 'oldest', 'title_asc', 'title_desc', 'min_age_asc'])],
            'page' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:30'],
        ];
    }
}
