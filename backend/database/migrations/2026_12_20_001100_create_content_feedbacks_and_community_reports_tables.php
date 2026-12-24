<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('content_feedbacks', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('game_id')->constrained('games')->restrictOnDelete();
            $table->foreignId('game_version_id')->nullable()->constrained('game_versions')->nullOnDelete();
            $table->foreignId('user_id')->constrained('users')->restrictOnDelete();
            $table->foreignId('indicator_id')->nullable()->constrained('classification_indicators')->nullOnDelete();
            $table->string('feedback_type', 40);
            $table->string('suggested_severity', 20)->nullable();
            $table->text('description');
            $table->string('evidence_note', 500)->nullable();
            $table->string('status', 30)->default('pending');
            $table->foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('reviewed_at')->nullable();
            $table->text('resolution_notes')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['game_id', 'status', 'deleted_at'], 'idx_feedbacks_game_status');
            $table->index(['user_id', 'deleted_at', 'created_at'], 'idx_feedbacks_user_created');
            $table->index(['status', 'deleted_at', 'created_at'], 'idx_feedbacks_status_created');
        });

        Schema::create('community_reports', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('game_id')->constrained('games')->restrictOnDelete();
            $table->foreignId('reporter_id')->constrained('users')->restrictOnDelete();
            $table->string('target_type', 30);
            $table->unsignedBigInteger('target_id');
            $table->foreignId('reported_rating_id')->nullable()->constrained('community_ratings')->restrictOnDelete();
            $table->string('reason_category', 40);
            $table->text('description');
            $table->string('status', 30)->default('open');
            $table->foreignId('resolved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('resolved_at')->nullable();
            $table->text('resolution_notes')->nullable();
            $table->string('action_taken', 50)->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['status', 'deleted_at', 'created_at'], 'idx_reports_status_created');
            $table->index(['reporter_id', 'deleted_at', 'created_at'], 'idx_reports_reporter_created');
            $table->index(['target_type', 'target_id', 'status', 'deleted_at'], 'idx_reports_target_status');
            $table->index(['game_id', 'deleted_at'], 'idx_reports_game');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('community_reports');
        Schema::dropIfExists('content_feedbacks');
    }
};
