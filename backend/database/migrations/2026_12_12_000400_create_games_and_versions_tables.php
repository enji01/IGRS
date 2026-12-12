<?php

use App\Enums\GameReleaseStatus;
use App\Enums\VersionUpdateType;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('games', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('developer_profile_id')->constrained('developer_profiles')->restrictOnDelete();
            $table->foreignId('official_age_category_id')
                ->nullable()
                ->constrained('classification_categories')
                ->nullOnDelete();
            $table->string('title', 200);
            $table->string('slug', 220)->unique();
            $table->text('description');
            $table->string('publisher_name', 150)->nullable();
            $table->string('game_mode', 50)->default('single_player');
            $table->string('primary_language', 50)->default('Indonesian');
            $table->string('release_status', 50)
                ->default(GameReleaseStatus::Unreleased->value)
                ->index();
            $table->date('release_date')->nullable();
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('game_genre', function (Blueprint $table): void {
            $table->foreignId('game_id')->constrained('games')->cascadeOnDelete();
            $table->foreignId('genre_id')->constrained('genres')->cascadeOnDelete();

            $table->primary(['game_id', 'genre_id']);
        });

        Schema::create('game_platform', function (Blueprint $table): void {
            $table->foreignId('game_id')->constrained('games')->cascadeOnDelete();
            $table->foreignId('platform_id')->constrained('platforms')->cascadeOnDelete();

            $table->primary(['game_id', 'platform_id']);
        });

        Schema::create('game_versions', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('game_id')->constrained('games')->restrictOnDelete();
            $table->string('version_number', 50);
            $table->string('update_type', 50)->default(VersionUpdateType::InitialRelease->value);
            $table->text('changelog')->nullable();
            $table->boolean('is_published_version')->default(false)->index();
            $table->timestamp('published_at')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['game_id', 'version_number']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('game_versions');
        Schema::dropIfExists('game_platform');
        Schema::dropIfExists('game_genre');
        Schema::dropIfExists('games');
    }
};
