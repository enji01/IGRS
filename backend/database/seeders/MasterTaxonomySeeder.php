<?php

namespace Database\Seeders;

use App\Models\Genre;
use App\Models\Platform;
use Illuminate\Database\Seeder;

class MasterTaxonomySeeder extends Seeder
{
    public function run(): void
    {
        $genres = [
            ['slug' => 'action', 'name' => 'Action'],
            ['slug' => 'adventure', 'name' => 'Adventure'],
            ['slug' => 'rpg', 'name' => 'RPG'],
            ['slug' => 'simulation', 'name' => 'Simulation'],
            ['slug' => 'strategy', 'name' => 'Strategy'],
            ['slug' => 'horror', 'name' => 'Horror'],
            ['slug' => 'casual', 'name' => 'Casual'],
        ];

        foreach ($genres as $genre) {
            Genre::query()->updateOrCreate(
                ['slug' => $genre['slug']],
                ['name' => $genre['name']],
            );
        }

        $platforms = [
            ['slug' => 'pc', 'name' => 'PC (Windows/Linux/macOS)'],
            ['slug' => 'android', 'name' => 'Android'],
            ['slug' => 'ios', 'name' => 'iOS'],
            ['slug' => 'console', 'name' => 'Console'],
            ['slug' => 'web', 'name' => 'Web Browser'],
        ];

        foreach ($platforms as $platform) {
            Platform::query()->updateOrCreate(
                ['slug' => $platform['slug']],
                ['name' => $platform['name']],
            );
        }
    }
}
