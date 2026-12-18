<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class FeedbackPrivacyTest extends TestCase
{
    use DatabaseTransactions;

    public function test_credentials_are_refused_in_all_feedback_fields(): void
    {
        $count = DB::table('feedback_reports')->count();
        foreach (['EP1.', 'EC1.', 'ER1.'] as $prefix) {
            foreach (['title','description','contact','deviceInfo'] as $field) {
                $data = ['category' => 'security', 'title' => '冬枝', 'description' => '误粘贴测试'];
                $data[$field] = '凭证'.$prefix.bin2hex(random_bytes(24));
                $this->withoutMiddleware(\Illuminate\Routing\Middleware\ThrottleRequests::class)
                    ->postJson('/api/feedback', $data)->assertUnprocessable();
            }
        }
        $this->assertSame($count, DB::table('feedback_reports')->count());
    }
}
