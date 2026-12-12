<?php

use App\Enums\AccountStatus;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->renameColumn('name', 'full_name');
        });

        Schema::table('users', function (Blueprint $table): void {
            $table->string('username', 100)->unique()->after('full_name');
            $table->string('profile_picture')->nullable()->after('password');
            $table->string('account_status', 50)
                ->default(AccountStatus::Active->value)
                ->index()
                ->after('profile_picture');
            $table->softDeletes();
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->dropSoftDeletes();
            $table->dropIndex(['account_status']);
            $table->dropUnique(['username']);
            $table->dropColumn(['username', 'profile_picture', 'account_status']);
        });

        Schema::table('users', function (Blueprint $table): void {
            $table->renameColumn('full_name', 'name');
        });
    }
};
