<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('ai_results', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('submission_id')->unique()->constrained('submissions')->restrictOnDelete();
            $table->foreignId('recommended_category_id')
                ->nullable()
                ->constrained('classification_categories')
                ->nullOnDelete();
            $table->string('recommended_age_code', 20)->nullable();
            $table->string('status', 40)->index();
            $table->decimal('overall_confidence', 4, 3)->nullable();
            $table->string('ai_provider', 50);
            $table->string('ai_model_version', 100);
            $table->text('uncertainty_notes')->nullable();
            $table->boolean('requires_human_review')->default(true);
            $table->json('findings')->nullable();
            $table->json('raw_response_meta')->nullable();
            $table->timestamp('analyzed_at')->nullable();
            $table->timestamps();
        });

        Schema::create('ai_job_logs', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('submission_id')->constrained('submissions')->restrictOnDelete();
            $table->string('job_uuid', 64)->nullable()->index();
            $table->unsignedSmallInteger('attempt_number')->default(1);
            $table->string('status', 40)->index();
            $table->string('provider', 50)->nullable();
            $table->string('model_version', 100)->nullable();
            $table->unsignedSmallInteger('http_status')->nullable();
            $table->unsignedInteger('latency_ms')->nullable();
            $table->string('error_code', 80)->nullable();
            $table->text('error_message')->nullable();
            $table->timestamp('started_at')->nullable();
            $table->timestamp('finished_at')->nullable();
            $table->timestamps();

            $table->index(['submission_id', 'attempt_number']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('ai_job_logs');
        Schema::dropIfExists('ai_results');
    }
};
