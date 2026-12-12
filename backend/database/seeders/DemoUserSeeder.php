<?php

namespace Database\Seeders;

use App\Enums\AccountStatus;
use App\Enums\DeveloperVerificationStatus;
use App\Models\DeveloperProfile;
use App\Models\Role;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DemoUserSeeder extends Seeder
{
    public function run(): void
    {
        if (app()->environment('production')) {
            return;
        }

        $roles = Role::query()->pluck('id', 'slug');

        $demoAccounts = [
            [
                'email' => 'player@igrs.test',
                'username' => 'demo_player',
                'full_name' => 'Dimas Player Demo',
                'role_slugs' => ['player'],
            ],
            [
                'email' => 'developer@igrs.test',
                'username' => 'demo_developer',
                'full_name' => 'Raka Nusantara Studio',
                'role_slugs' => ['player', 'developer'],
            ],
            [
                'email' => 'evaluator@igrs.test',
                'username' => 'demo_evaluator',
                'full_name' => 'Nadia Evaluator IGRS',
                'role_slugs' => ['evaluator'],
            ],
            [
                'email' => 'admin@igrs.test',
                'username' => 'demo_admin',
                'full_name' => 'Sari Administrator IGRS',
                'role_slugs' => ['admin'],
            ],
        ];

        $usersByEmail = [];

        foreach ($demoAccounts as $account) {
            $user = User::withTrashed()->firstOrNew(['email' => $account['email']]);
            $user->forceFill([
                'username' => $account['username'],
                'full_name' => $account['full_name'],
                'password' => Hash::make('Password123!'),
                'account_status' => AccountStatus::Active,
                'email_verified_at' => $user->email_verified_at ?? now(),
                'deleted_at' => null,
            ])->save();

            $roleIds = collect($account['role_slugs'])
                ->map(fn (string $slug) => $roles->get($slug))
                ->filter()
                ->values()
                ->all();

            if ($roleIds !== []) {
                $user->roles()->syncWithoutDetaching($roleIds);
            }

            $usersByEmail[$account['email']] = $user;
        }

        $developerUser = $usersByEmail['developer@igrs.test'] ?? null;
        $adminUser = $usersByEmail['admin@igrs.test'] ?? null;

        if ($developerUser !== null) {
            $profile = DeveloperProfile::withTrashed()->firstOrNew([
                'user_id' => $developerUser->id,
            ]);

            $profile->forceFill([
                'studio_name' => 'Nusantara Indie Studio',
                'country' => 'Indonesia',
                'website_url' => 'https://nusantarastudio.example.test',
                'contact_email' => $developerUser->email,
                'contact_phone' => '+6281234567890',
                'supporting_document_note' => 'Akun demo studio terverifikasi untuk pengujian portofolio IGRS.',
                'verification_status' => DeveloperVerificationStatus::Verified,
                'verified_by' => $adminUser?->id,
                'verified_at' => $profile->verified_at ?? now(),
                'deleted_at' => null,
            ])->save();
        }
    }
}
