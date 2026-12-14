<?php

use App\Enums\ContentSeverity;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('evaluations', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('submission_id')->unique()->constrained('submissions')->restrictOnDelete();
            $table->foreignId('evaluator_id')->constrained('users')->restrictOnDelete();
            $table->foreignId('recommended_category_id')
                ->nullable()
                ->constrained('classification_categories')
                ->nullOnDelete();
            $table->text('assessment_summary')->nullable();
            $table->timestamp('started_at')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->timestamps();
        });

        Schema::create('evaluation_details', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('evaluation_id')->constrained('evaluations')->restrictOnDelete();
            $table->foreignId('indicator_id')->constrained('classification_indicators')->restrictOnDelete();
            $table->boolean('is_present')->default(false);
            $table->string('severity', 50)->default(ContentSeverity::None->value);
            $table->text('evaluator_notes')->nullable();
            $table->timestamps();

            $table->unique(['evaluation_id', 'indicator_id'], 'eval_details_eval_ind_unique');
        });

        Schema::create('rating_decisions', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('submission_id')->constrained('submissions')->restrictOnDelete();
            $table->foreignId('evaluation_id')->nullable()->constrained('evaluations')->nullOnDelete();
            $table->foreignId('decided_by')->constrained('users')->restrictOnDelete();
            $table->string('decision', 40)->index();
            $table->foreignId('age_category_id')
                ->nullable()
                ->constrained('classification_categories')
                ->nullOnDelete();
            $table->text('decision_reason');
            $table->boolean('ai_agreed')->nullable();
            $table->timestamp('decided_at')->index();
            $table->timestamps();

            $table->index(['submission_id', 'decided_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('rating_decisions');
        Schema::dropIfExists('evaluation_details');
        Schema::dropIfExists('evaluations');
    }
};
