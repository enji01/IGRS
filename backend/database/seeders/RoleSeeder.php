<?php

namespace Database\Seeders;

use App\Models\Role;
use Illuminate\Database\Seeder;

class RoleSeeder extends Seeder
{
    public function run(): void
    {
        $roles = [
            [
                'slug' => 'player',
                'name' => 'Player',
                'description' => 'Pengguna terverifikasi yang dapat memberi rating aspek, ulasan, dan laporan konten.',
            ],
            [
                'slug' => 'developer',
                'name' => 'Developer',
                'description' => 'Pengembang atau studio terverifikasi Admin yang dapat mengajukan game dan mengelola versi.',
            ],
            [
                'slug' => 'evaluator',
                'name' => 'Evaluator',
                'description' => 'Penilai berwenang yang memeriksa bukti aset, hasil AI, dan menetapkan klasifikasi resmi IGRS.',
            ],
            [
                'slug' => 'admin',
                'name' => 'Administrator',
                'description' => 'Pengelola platform, verifikasi developer, moderasi laporan, konfigurasi IGRS, dan audit log.',
            ],
        ];

        foreach ($roles as $role) {
            Role::query()->updateOrCreate(
                ['slug' => $role['slug']],
                [
                    'name' => $role['name'],
                    'description' => $role['description'],
                ],
            );
        }
    }
}
