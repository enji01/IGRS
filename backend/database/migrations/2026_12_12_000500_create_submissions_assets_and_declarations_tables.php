<?php

use App\Enums\AssetVisibility;
use App\Enums\ContentSeverity;
use App\Enums\SubmissionStatus;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('submissions', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('game_version_id')->constrained('game_versions')->restrictOnDelete();
            $table->foreignId('parent_submission_id')->nullable()->constrained('submissions')->nullOnDelete();
            $table->foreignId('submitted_by')->constrained('users')->restrictOnDelete();
            $table->unsignedInteger('attempt_number')->default(1);
            $table->string('status', 50)->default(SubmissionStatus::Draft->value)->index();
            $table->timestamp('submitted_at')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['game_version_id', 'attempt_number']);
            $table->index(['status', 'created_at']);
        });

        Schema::create('game_assets', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('submission_id')->constrained('submissions')->restrictOnDelete();
            $table->foreignId('uploaded_by')->constrained('users')->restrictOnDelete();
            $table->string('asset_type', 50)->index();
            $table->string('visibility', 50)->default(AssetVisibility::Private->value)->index();
            $table->string('storage_disk', 50)->default('private');
            $table->string('storage_key', 500);
            $table->string('original_filename', 255);
            $table->string('mime_type', 120);
            $table->unsignedBigInteger('file_size_bytes');
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('content_declarations', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('submission_id')->unique()->constrained('submissions')->restrictOnDelete();
            $table->foreignId('declared_by')->constrained('users')->restrictOnDelete();
            $table->text('additional_notes')->nullable();
            $table->boolean('confirmed_accurate')->default(false);
            $table->timestamp('declared_at')->nullable();
            $table->timestamps();
        });

        Schema::create('declaration_details', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('content_declaration_id')
                ->constrained('content_declarations')
                ->restrictOnDelete();
            $table->foreignId('indicator_id')
                ->constrained('classification_indicators')
                ->restrictOnDelete();
            $table->boolean('is_present')->default(false);
            $table->string('severity', 50)->default(ContentSeverity::None->value);
            $table->text('developer_notes')->nullable();
            $table->timestamps();

            $table->unique(['content_declaration_id', 'indicator_id'], 'decl_details_decl_ind_unique');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('declaration_details');
        Schema::dropIfExists('content_declarations');
        Schema::dropIfExists('game_assets');
        Schema::dropIfExists('submissions');
    }
};
