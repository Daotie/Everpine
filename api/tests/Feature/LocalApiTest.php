<?php
namespace Tests\Feature;

use Tests\TestCase;

class LocalApiTest extends TestCase
{
    public function test_local_mysql_is_ready(): void
    {
        $this->getJson('/api/health')->assertOk()->assertJson(['ready'=>true,'service'=>'Everpine']);
    }

    public function test_no_identity_required_but_management_requires_a_key(): void
    {
        $this->getJson('/api/mine/00000000-0000-0000-0000-000000000000')->assertForbidden();
        $this->getJson('/api/t/unknown')->assertNotFound();
        $this->postJson('/api/trees', ['style'=>23,'scene'=>3,'lights'=>6])
            ->assertUnprocessable()->assertJsonMissingValidationErrors(['style','scene','lights'])
            ->assertJsonValidationErrors(['ownerHash','publicKey']);
        $this->postJson('/api/trees', ['style'=>24,'scene'=>4,'lights'=>7])
            ->assertUnprocessable()->assertJsonValidationErrors(['style','scene','lights','ownerHash','publicKey']);
    }
}
