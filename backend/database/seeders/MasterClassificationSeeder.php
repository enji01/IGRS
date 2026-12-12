<?php

namespace Database\Seeders;

use App\Models\ClassificationCategory;
use App\Models\ClassificationIndicator;
use Illuminate\Database\Seeder;

class MasterClassificationSeeder extends Seeder
{
    public function run(): void
    {
        $categories = [
            [
                'code' => 'SU',
                'name' => 'Semua Umur',
                'min_age' => 0,
                'sort_order' => 1,
                'description' => 'Sesuai untuk seluruh kelompok usia; bebas kekerasan, bahasa kasar, horor, maupun konten dewasa.',
            ],
            [
                'code' => '3+',
                'name' => 'Usia 3 Tahun Ke Atas',
                'min_age' => 3,
                'sort_order' => 2,
                'description' => 'Ditujukan untuk anak usia 3 tahun ke atas dengan unsur konflik sangat ringan atau edukatif.',
            ],
            [
                'code' => '7+',
                'name' => 'Usia 7 Tahun Ke Atas',
                'min_age' => 7,
                'sort_order' => 3,
                'description' => 'Dapat memuat adegan fantasi ringan atau ketakutan ringan yang tidak menakutkan secara realistis.',
            ],
            [
                'code' => '13+',
                'name' => 'Usia 13 Tahun Ke Atas',
                'min_age' => 13,
                'sort_order' => 4,
                'description' => 'Dapat memuat kekerasan ringan/fantasi, humor agak kasar, atau interaksi daring terbatas.',
            ],
            [
                'code' => '15+',
                'name' => 'Usia 15 Tahun Ke Atas',
                'min_age' => 15,
                'sort_order' => 5,
                'description' => 'Dapat memuat tema lebih matang, kekerasan realistis sedang, bahasa kasar, atau tema horor intens.',
            ],
            [
                'code' => '18+',
                'name' => 'Usia 18 Tahun Ke Atas',
                'min_age' => 18,
                'sort_order' => 6,
                'description' => 'Khusus dewasa; dapat memuat kekerasan berat, perjudian simulasi, narkotika, atau konten seksual dewasa.',
            ],
        ];

        $categoryIdsByCode = [];
        foreach ($categories as $category) {
            $record = ClassificationCategory::query()->updateOrCreate(
                ['code' => $category['code']],
                [
                    'name' => $category['name'],
                    'min_age' => $category['min_age'],
                    'sort_order' => $category['sort_order'],
                    'description' => $category['description'],
                    'is_active' => true,
                ],
            );

            $categoryIdsByCode[$record->code] = $record->id;
        }

        $indicators = [
            [
                'code' => 'violence',
                'name' => 'Kekerasan (Violence)',
                'description' => 'Pertarungan, penggunaan senjata, atau tindakan melukai karakter dalam permainan.',
                'default_min_age_code' => '13+',
                'sort_order' => 1,
            ],
            [
                'code' => 'blood_gore',
                'name' => 'Darah & Kekerasan Ekstrem (Blood/Gore)',
                'description' => 'Penampakan darah realistis, luka terbuka, atau mutilasi visual.',
                'default_min_age_code' => '15+',
                'sort_order' => 2,
            ],
            [
                'code' => 'strong_language',
                'name' => 'Bahasa Kasar (Strong Language)',
                'description' => 'Umpatan, makian, atau dialog bernada kasar pada teks maupun audio.',
                'default_min_age_code' => '13+',
                'sort_order' => 3,
            ],
            [
                'code' => 'horror_fear',
                'name' => 'Horor & Tema Mencekam (Horror/Fear)',
                'description' => 'Atmosfer menakutkan, jumpscare, atau tema psikologis mencekam.',
                'default_min_age_code' => '13+',
                'sort_order' => 4,
            ],
            [
                'code' => 'sexual_content',
                'name' => 'Konten Seksual (Sexual Content)',
                'description' => 'Busana terbuka sugestif, ketelanjangan, atau adegan bernuansa seksual.',
                'default_min_age_code' => '18+',
                'sort_order' => 5,
            ],
            [
                'code' => 'gambling',
                'name' => 'Unsur Perjudian (Gambling)',
                'description' => 'Simulasi taruhan, kasino, atau mekanik peluang menyerupai perjudian.',
                'default_min_age_code' => '18+',
                'sort_order' => 6,
            ],
            [
                'code' => 'drugs_tobacco_alcohol',
                'name' => 'Rokok, Alkohol & Narkotika',
                'description' => 'Penggunaan atau referensi konsumsi rokok, minuman beralkohol, atau zat terlarang.',
                'default_min_age_code' => '15+',
                'sort_order' => 7,
            ],
            [
                'code' => 'online_interaction_iap',
                'name' => 'Interaksi Daring & Transaksi Dalam Game',
                'description' => 'Fitur obrolan antar pemain, multiplayer online, atau pembelian item virtual.',
                'default_min_age_code' => '7+',
                'sort_order' => 8,
            ],
        ];

        foreach ($indicators as $indicator) {
            ClassificationIndicator::query()->updateOrCreate(
                ['code' => $indicator['code']],
                [
                    'name' => $indicator['name'],
                    'description' => $indicator['description'],
                    'default_min_age_category_id' => $categoryIdsByCode[$indicator['default_min_age_code']] ?? null,
                    'sort_order' => $indicator['sort_order'],
                    'is_active' => true,
                ],
            );
        }
    }
}
