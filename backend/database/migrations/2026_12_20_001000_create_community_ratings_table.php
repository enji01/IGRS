<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('community_ratings', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('game_id')->constrained('games')->restrictOnDelete();
            $table->foreignId('user_id')->constrained('users')->restrictOnDelete();
            $table->unsignedTinyInteger('gameplay_rating');
            $table->unsignedTinyInteger('visuals_rating');
            $table->unsignedTinyInteger('audio_rating');
            $table->unsignedTinyInteger('story_rating');
            $table->unsignedTinyInteger('value_rating');
            $table->decimal('overall_rating', 3, 2);
            $table->string('review_title', 150)->nullable();
            $table->text('review_body')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['game_id', 'user_id']);
            $table->index(['game_id', 'deleted_at', 'created_at']);
            $table->index(['game_id', 'deleted_at', 'overall_rating']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('community_ratings');
    }
};
