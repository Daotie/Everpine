<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class FeedbackPrivacyTest extends TestCase
{
    use DatabaseTransactions;

    private function admin(): string
    {
        $name = 'ep_test_'.bin2hex(random_bytes(6));
        $pass = 'Aa#5'.bin2hex(random_bytes(16));
        $this->artisan('everpine:create-admin', ['username'=>$name, '--role'=>'admin', '--password'=>$pass])->assertSuccessful();
        return $this->postJson('/api/ops/auth/login', ['username'=>$name, 'password'=>$pass])->assertOk()->json('token');
    }

    public function test_feedback_and_screenshot_are_only_available_for_admin_review(): void
    {
        $form = ['category'=>'defaults', 'title'=>'选项', 'description'=>'希望先看到可见范围'];
        $id = $this->postJson('/api/feedback', $form)->assertOk()->json('id');
        $this->assertDatabaseHas('feedback_reports', ['id'=>$id,'device_info'=>null,'screenshot'=>null]);
        $this->postJson('/api/feedback', $form + ['screenshot'=>'data:image/jpeg;base64,ZW1wdHk='])->assertUnprocessable();
        $this->postJson('/api/feedback', $form + ['screenshot'=>str_repeat('a',460001)])->assertUnprocessable();
        $this->getJson('/api/ops/feedback')->assertUnauthorized();
        $this->getJson("/api/ops/feedback/$id/image")->assertUnauthorized();
        $this->patchJson("/api/ops/feedback/$id", ['status'=>'resolved'])->assertUnauthorized();
        $form['category'] = 'experience';
        if (function_exists('imagejpeg')) {
            ob_start();
            imagejpeg(imagecreatetruecolor(5, 6));
            $data = ob_get_clean().'unused-data';
            $id = $this->postJson('/api/feedback', $form + ['screenshot'=>'data:image/jpeg;base64,'.base64_encode($data)])->assertOk()->json('id');
        }
        $this->withToken($this->admin());
        $entry = collect($this->getJson('/api/ops/feedback')->assertOk()->json('feedback'))->firstWhere('id',$id);
        $this->assertArrayNotHasKey('screenshot',$entry);
        if (function_exists('imagejpeg')) {
            $this->assertTrue((bool) $entry['has_image']);
            $url = $this->getJson("/api/ops/feedback/$id/image")->assertOk()->json('image');
            $this->assertStringNotContainsString('unused-data',base64_decode(explode(',', $url)[1]));
        }
        $this->patchJson("/api/ops/feedback/$id",['status'=>'reviewing'])->assertOk();
        $this->patchJson("/api/ops/feedback/$id",['status'=>'removed'])->assertUnprocessable();
        $this->patchJson("/api/ops/feedback/$id",['status'=>'resolved'])->assertOk();
        $this->assertDatabaseHas('feedback_reports', ['id'=>$id,'status'=>'resolved']);
    }

    public function test_report_permission_explicit_evidence_retry_and_status(): void
    {
        $owner = bin2hex(random_bytes(32));
        $pub = base64_encode(hex2bin('046b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296'
            .'4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5'));
        $tree = $this->postJson('/api/trees', [
            'style'=>0,'scene'=>0,'lights'=>0,'opensAt'=>null,'publicKey'=>$pub,'ownerHash'=>hash('sha256',$owner),
        ])->assertOk()->json();
        $id = $this->postJson('/api/t/'.$tree['share'].'/wishes', [
            'ornament'=>1, 'private'=>true, 'box'=>[
                'v'=>2, 'epk'=>$pub, 'salt'=>base64_encode(random_bytes(16)), 'wrapped'=>base64_encode(random_bytes(40)),
                'iv'=>base64_encode(random_bytes(12)), 'cipher'=>base64_encode(random_bytes(32)),
            ],
        ])->assertOk()->json('id');
        $uri = '/api/mine/'.$tree['id'].'/wishes/'.$id.'/report';
        $data = ['category'=>'abusive', 'includePlaintext'=>false, 'plaintext'=>'未授权的文字'];
        $this->assertFalse($this->postJson($uri, $data)->isSuccessful());
        $this->withToken($owner);
        $report = $this->postJson($uri, $data)->assertOk()->json('id');
        $this->postJson($uri, $data)->assertOk()->assertJsonPath('id', $report);
        $this->assertDatabaseHas('wish_reports',['id'=>$report,'reported_content'=>null]);
        $this->getJson($uri)->assertOk()->assertJsonPath('status','open');
        $this->getJson('/api/ops/reports')->assertUnauthorized();
        $this->flushHeaders()->withToken($this->admin());
        $this->getJson('/api/ops/reports')->assertOk()->assertDontSee('未授权的文字',false);
        foreach (['reviewing','resolved'] as $status) {
            $this->patchJson('/api/ops/reports/'.$report,compact('status'))->assertOk();
        }
        $this->withToken($owner)->getJson($uri)->assertOk()->assertJsonPath('status','resolved');
        $this->postJson($uri,['category'=>'privacy','includePlaintext'=>true])->assertUnprocessable();
        $other = $this->postJson($uri,['category'=>'privacy','includePlaintext'=>true,'plaintext'=>'自愿附文'])->assertOk()->json('id');
        $this->assertDatabaseHas('wish_reports',['id'=>$other,'reported_content'=>'自愿附文']);
    }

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
