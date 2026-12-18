<?php

namespace Tests\Feature;

use Tests\TestCase;

final class PushPlusWebhookTest extends TestCase
{
    public function test_callback_verification_does_not_echo_input(): void
    {
        foreach (['message', 'group', 'friend'] as $event) {
            $url = '/api/webhooks/pushplus/'.$event;
            foreach ([$this->get($url), $this->post($url), $this->postJson($url, ['data' => 'verification'])] as $response) {
                $response->assertOk()->assertExactJson(['code' => 200, 'msg' => 'success']);
                $this->assertTrue($response->headers->hasCacheControlDirective('no-store'));
            }
        }
    }

    public function test_only_three_callbacks_are_exposed(): void
    {
        $this->postJson('/api/webhooks/pushplus/other')->assertNotFound();
        $this->putJson('/api/webhooks/pushplus/message')->assertStatus(405);
        $this->postJson('/api/webhooks/pushplus/friend', ['data' => str_repeat('a', 65537)])->assertStatus(413);
    }
}
