<?php

namespace Tests\Feature\Api\V1\Developer;

use App\Enums\DeveloperVerificationStatus;
use App\Models\AuditLog;
use App\Models\DeveloperProfile;
use App\Models\User;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class DeveloperProfileRegistrationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(RoleSeeder::class);
    }

    public function test_developer_profile_endpoints_require_active_verified_users(): void
    {
        $this->getJson('/api/v1/developer/profile')->assertUnauthorized();
        $this->postJson('/api/v1/developer/profile', [])->assertUnauthorized();
        $this->patchJson('/api/v1/developer/profile', [])->assertUnauthorized();

        $blockedUsers = [
            User::factory()->player()->unverified()->create(),
            User::factory()->player()->suspended()->create(),
        ];

        foreach ($blockedUsers as $actor) {
            app('auth')->forgetGuards();
            $token = $actor->createToken('web')->plainTextToken;

            $this->withToken($token)->getJson('/api/v1/developer/profile')->assertForbidden();
            $this->withToken($token)->postJson('/api/v1/developer/profile', [
                'studio_name' => 'Blocked Studio',
                'country' => 'Indonesia',
                'contact_email' => 'studio@example.com',
            ])->assertForbidden();
            $this->withToken($token)->patchJson('/api/v1/developer/profile', [
                'contact_email' => 'studio@example.com',
            ])->assertForbidden();
        }
    }

    public function test_user_without_developer_profile_receives_uniform_404_on_get_and_patch(): void
    {
        $player = User::factory()->player()->create();
        $token = $player->createToken('web')->plainTextToken;

        $this->withToken($token)
            ->getJson('/api/v1/developer/profile')
            ->assertNotFound()
            ->assertJsonPath('code', 'DEVELOPER_PROFILE_NOT_FOUND');

        $this->withToken($token)
            ->patchJson('/api/v1/developer/profile', ['contact_email' => 'new@example.com'])
            ->assertNotFound()
            ->assertJsonPath('code', 'DEVELOPER_PROFILE_NOT_FOUND');
    }

    public function test_active_verified_player_can_register_studio_without_spoofing_status_or_role_and_hides_verifier(): void
    {
        $player = User::factory()->player()->create();
        $anotherUser = User::factory()->player()->create();
        $token = $player->createToken('web')->plainTextToken;

        $response = $this->withToken($token)->postJson('/api/v1/developer/profile', [
            'user_id' => $anotherUser->id,
            'studio_name' => '  Nusantara Pixel Works  ',
            'country' => ' Indonesia ',
            'website_url' => '   ',
            'contact_email' => '  STUDIO@NUSANTARA.DEV ',
            'contact_phone' => ' +62-812-3456-7890 ',
            'supporting_document_note' => 'Akta pendirian studio indie 2026.',
            'verification_status' => 'verified',
            'verified_by' => $anotherUser->id,
            'verified_at' => '2026-12-12T00:00:00Z',
            'rejection_reason' => 'Spoofed text',
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.user_id', $player->id)
            ->assertJsonPath('data.studio_name', 'Nusantara Pixel Works')
            ->assertJsonPath('data.country', 'Indonesia')
            ->assertJsonPath('data.website_url', null)
            ->assertJsonPath('data.contact_email', 'studio@nusantara.dev')
            ->assertJsonPath('data.verification_status', 'pending')
            ->assertJsonPath('data.rejection_reason', null)
            ->assertJsonMissingPath('data.verified_by')
            ->assertJsonMissingPath('data.verifier');

        $this->assertSame(['player'], $player->fresh()->roles()->pluck('slug')->all());
        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $player->id,
            'action' => 'developer.profile_registered',
        ]);
    }

    public function test_register_rejects_unsafe_website_url_schemes_and_duplicate_or_pending_mutations(): void
    {
        $player = User::factory()->player()->create();
        $token = $player->createToken('web')->plainTextToken;

        foreach (['javascript:alert(1)', 'data:text/html,xss', 'ftp://files.example.com'] as $badUrl) {
            $this->withToken($token)->postJson('/api/v1/developer/profile', [
                'studio_name' => 'Garuda Interactive',
                'country' => 'Indonesia',
                'website_url' => $badUrl,
                'contact_email' => 'contact@garuda.dev',
            ])->assertUnprocessable()->assertJsonValidationErrors(['website_url']);
        }

        $this->withToken($token)->postJson('/api/v1/developer/profile', [
            'studio_name' => 'Garuda Interactive',
            'country' => 'Indonesia',
            'website_url' => 'https://garuda.example.com',
            'contact_email' => 'contact@garuda.dev',
        ])->assertCreated();

        // Duplicate registration must return deterministic 409
        $this->withToken($token)->postJson('/api/v1/developer/profile', [
            'studio_name' => 'Garuda Two',
            'country' => 'Indonesia',
            'contact_email' => 'two@garuda.dev',
        ])->assertConflict()->assertJsonPath('code', 'DEVELOPER_PROFILE_ALREADY_EXISTS');

        // Locked while pending
        $this->withToken($token)->patchJson('/api/v1/developer/profile', [
            'website_url' => 'https://new.example.com',
        ])->assertConflict()->assertJsonPath('code', 'DEVELOPER_PROFILE_LOCKED');

        // Soft-deleted existing row returns consistent 409 on GET, PATCH (archived), and POST (already exists)
        DeveloperProfile::query()->where('user_id', $player->id)->delete();

        $this->withToken($token)
            ->getJson('/api/v1/developer/profile')
            ->assertConflict()
            ->assertJsonPath('code', 'DEVELOPER_PROFILE_ARCHIVED');

        $this->withToken($token)
            ->patchJson('/api/v1/developer/profile', ['contact_email' => 'new@garuda.dev'])
            ->assertConflict()
            ->assertJsonPath('code', 'DEVELOPER_PROFILE_ARCHIVED');

        $this->withToken($token)->postJson('/api/v1/developer/profile', [
            'studio_name' => 'Garuda Three',
            'country' => 'Indonesia',
            'contact_email' => 'three@garuda.dev',
        ])->assertConflict()->assertJsonPath('code', 'DEVELOPER_PROFILE_ALREADY_EXISTS');
    }

    public function test_rejected_profile_hides_verifier_and_supports_partial_patch_resubmission(): void
    {
        $admin = User::factory()->admin()->create(['full_name' => 'Secret Admin']);
        $player = User::factory()->player()->create();
        $profile = DeveloperProfile::factory()->create([
            'user_id' => $player->id,
            'studio_name' => 'Studio Lama',
            'country' => 'Indonesia',
            'website_url' => 'https://lama.example.com',
            'contact_email' => 'lama@example.com',
            'verification_status' => DeveloperVerificationStatus::Rejected,
            'verified_by' => $admin->id,
            'verified_at' => null,
            'rejection_reason' => 'Website studio tidak dapat diakses oleh tim verifikasi.',
        ]);

        $token = $player->createToken('web')->plainTextToken;

        $this->withToken($token)
            ->getJson('/api/v1/developer/profile')
            ->assertOk()
            ->assertJsonPath('data.verification_status', 'rejected')
            ->assertJsonPath('data.rejection_reason', 'Website studio tidak dapat diakses oleh tim verifikasi.')
            ->assertJsonMissingPath('data.verified_by')
            ->assertJsonMissingPath('data.verifier');

        // Empty or whitespace-only NOT NULL columns must be rejected cleanly with 422 before hitting DB NOT NULL
        $this->withToken($token)->patchJson('/api/v1/developer/profile', [
            'studio_name' => null,
            'country' => '   ',
        ])->assertUnprocessable()->assertJsonValidationErrors(['studio_name', 'country']);

        // Partial PATCH updates only sent fields, keeps omitted NOT NULL fields & resets status to pending
        $resubmit = $this->withToken($token)->patchJson('/api/v1/developer/profile', [
            'website_url' => 'https://resmi.example.com',
            'supporting_document_note' => 'Domain resmi sudah aktif dan terverifikasi DNS.',
        ]);

        $resubmit->assertOk()
            ->assertJsonPath('data.studio_name', 'Studio Lama')
            ->assertJsonPath('data.country', 'Indonesia')
            ->assertJsonPath('data.contact_email', 'lama@example.com')
            ->assertJsonPath('data.website_url', 'https://resmi.example.com')
            ->assertJsonPath('data.verification_status', 'pending')
            ->assertJsonPath('data.rejection_reason', null)
            ->assertJsonMissingPath('data.verified_by')
            ->assertJsonMissingPath('data.verifier');

        $profile->refresh();
        $this->assertSame(DeveloperVerificationStatus::Pending, $profile->verification_status);
        $this->assertNull($profile->verified_by);
        $this->assertNull($profile->rejection_reason);

        $resubmitAudit = AuditLog::query()
            ->where('actor_id', $player->id)
            ->where('action', 'developer.profile_resubmitted')
            ->where('auditable_id', $profile->id)
            ->latest('id')
            ->firstOrFail();

        $this->assertSame($admin->id, $resubmitAudit->old_values['verified_by'] ?? null);
        $this->assertArrayHasKey('verified_by', $resubmitAudit->new_values);
        $this->assertNull($resubmitAudit->new_values['verified_by']);
        $this->assertArrayNotHasKey('studio_name', $resubmitAudit->new_values);

        // Empty {} resubmission after another rejection resets cleanly to pending (Opsi 2A)
        $profile->forceFill([
            'verification_status' => DeveloperVerificationStatus::Rejected,
            'verified_by' => $admin->id,
            'rejection_reason' => 'Link eksternal sempat timeout saat pengecekan ulang.',
        ])->save();

        $this->withToken($token)->patchJson('/api/v1/developer/profile', [])
            ->assertOk()
            ->assertJsonPath('data.verification_status', 'pending')
            ->assertJsonPath('data.rejection_reason', null);
    }

    public function test_verified_profile_enforces_value_diff_immutability_and_skips_noop_audit_logs(): void
    {
        $admin = User::factory()->admin()->create();
        $developer = User::factory()->verifiedDeveloper()->create();
        $profile = $developer->developerProfile()->firstOrFail();
        $profile->forceFill([
            'studio_name' => 'Verified Studio',
            'country' => 'Indonesia',
            'website_url' => 'https://verified.example.com',
            'contact_email' => 'team@verified.example.com',
            'verified_by' => $admin->id,
        ])->save();

        $token = $developer->createToken('web')->plainTextToken;

        // Mutating studio_name or country after Verified must fail 422
        $this->withToken($token)->patchJson('/api/v1/developer/profile', [
            'studio_name' => 'Renamed Studio',
            'country' => 'Indonesia',
        ])->assertUnprocessable()->assertJsonValidationErrors(['studio_name']);

        $this->withToken($token)->patchJson('/api/v1/developer/profile', [
            'country' => 'Singapore',
        ])->assertUnprocessable()->assertJsonValidationErrors(['country']);

        // No-op PATCH with identical values returns 200 OK without adding audit log noise
        $beforeCount = AuditLog::query()->where('action', 'developer.profile_contacts_updated')->count();

        $this->withToken($token)->patchJson('/api/v1/developer/profile', [
            'studio_name' => 'Verified Studio',
            'country' => 'Indonesia',
            'website_url' => 'https://verified.example.com',
            'contact_email' => 'team@verified.example.com',
        ])->assertOk()->assertJsonPath('data.verification_status', 'verified');

        $this->assertSame(
            $beforeCount,
            AuditLog::query()->where('action', 'developer.profile_contacts_updated')->count(),
        );

        // Sending identical studio_name/country with changed contact fields succeeds and writes audit log
        $this->withToken($token)->patchJson('/api/v1/developer/profile', [
            'studio_name' => 'Verified Studio',
            'country' => 'Indonesia',
            'contact_email' => 'support@verified.example.com',
            'website_url' => '',
        ])->assertOk()
            ->assertJsonPath('data.contact_email', 'support@verified.example.com')
            ->assertJsonPath('data.website_url', null)
            ->assertJsonPath('data.verification_status', 'verified');

        $this->assertSame(
            $beforeCount + 1,
            AuditLog::query()->where('action', 'developer.profile_contacts_updated')->count(),
        );
    }
}
