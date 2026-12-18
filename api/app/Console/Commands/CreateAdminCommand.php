<?php

namespace App\Console\Commands;

use App\Services\TotpService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class CreateAdminCommand extends Command
{
    protected $signature = 'everpine:create-admin
        {username : Unique admin login username}
        {--role=superadmin : Admin role (superadmin|admin|viewer)}
        {--password= : Optional password (min 12 chars); if omitted, prompts securely or generates a random password}
        {--with-totp : Enable TOTP 2FA immediately and print secret/URI}';

    protected $description = 'Create an initial Everpine Control Center administrator via CLI (no public registration).';

    public function handle(TotpService $totp): int
    {
        $username = trim((string) $this->argument('username'));
        $role = (string) $this->option('role');
        if (!preg_match('/^[a-zA-Z0-9._-]{3,64}$/', $username)) {
            $this->error('Username must be 3–64 characters (letters, digits, ., _, -).');
            return self::FAILURE;
        }
        if (!in_array($role, ['superadmin', 'admin', 'viewer'], true)) {
            $this->error('Role must be one of: superadmin, admin, viewer.');
            return self::FAILURE;
        }
        if (DB::table('admins')->where('username', $username)->exists()) {
            $this->error("Admin '{$username}' already exists.");
            return self::FAILURE;
        }

        $password = $this->option('password');
        $generated = false;
        if (!is_string($password) || $password === '') {
            if ($this->input->isInteractive()) {
                $password = (string) $this->secret('Enter a strong password (min 12 chars, leave blank to auto-generate)');
            }
            if (!is_string($password) || $password === '') {
                $password = bin2hex(random_bytes(12));
                $generated = true;
            }
        }

        if (strlen($password) < 12) {
            $this->error('Password must be at least 12 characters.');
            return self::FAILURE;
        }

        $totpSecret = null;
        $totpEnabled = (bool) $this->option('with-totp');
        if ($totpEnabled) {
            $totpSecret = $totp->generateSecret();
        }

        $id = (string) Str::uuid();
        $now = now()->utc();
        DB::table('admins')->insert([
            'id' => $id,
            'username' => $username,
            'password_hash' => Hash::make($password),
            'role' => $role,
            'totp_secret' => $totpSecret ? Crypt::encryptString($totpSecret) : null,
            'totp_enabled' => $totpEnabled,
            'active' => true,
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        DB::table('admin_audit_logs')->insert([
            'admin_id' => $id,
            'admin_username' => $username,
            'action' => 'admin.created_cli',
            'target_type' => 'admin',
            'target_id' => $id,
            'meta' => json_encode(['role' => $role, 'totp_enabled' => $totpEnabled]),
            'ip' => '127.0.0.1',
            'created_at' => $now,
        ]);

        $this->info("Admin '{$username}' ({$role}) created.");
        if ($generated) {
            $this->warn("Generated password (save immediately, never shown again): {$password}");
        }
        if ($totpSecret) {
            $this->line("TOTP Secret: {$totpSecret}");
            $this->line('TOTP URI: ' . $totp->provisioningUri($totpSecret, $username));
        } else {
            $this->comment('Tip: enable TOTP 2FA immediately after first login in Control Center -> Security.');
        }

        return self::SUCCESS;
    }
}
