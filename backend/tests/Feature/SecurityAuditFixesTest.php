<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Product;
use App\Models\Store;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;
use Tests\Traits\CreatesFirebaseTokens;

class SecurityAuditFixesTest extends TestCase
{
    use CreatesFirebaseTokens;
    use RefreshDatabase;

    private function merchantWithStore(string $uid): array
    {
        $user = User::factory()->create(['role' => 'merchant', 'firebase_uid' => $uid, 'email' => "$uid@ordarat.com", 'status' => 'active']);
        $store = Store::factory()->create(['is_active' => true]);
        $store->users()->attach($user->id);

        return [$user, $store, $this->createValidFirebaseToken($uid, "$uid@ordarat.com")];
    }

    public function test_invalid_token_response_does_not_leak_verifier_details(): void
    {
        $this->setupFirebaseMock();
        $res = $this->withHeader('Authorization', 'Bearer not.a.jwt')->getJson('/api/auth/me');
        $res->assertStatus(401);
        $this->assertStringNotContainsString('aud', strtolower($res->json('error.message')));
        $this->assertStringNotContainsString('iss', strtolower(str_replace('غير', '', $res->json('error.message'))));
    }

    public function test_session_exchange_is_rate_limited_per_ip(): void
    {
        $this->setupFirebaseMock();
        $last = null;
        for ($i = 0; $i < 22; $i++) {
            $last = $this->postJson('/api/auth/session', ['id_token' => 'x']);
        }
        $last->assertStatus(429);
    }

    public function test_public_api_is_globally_throttled(): void
    {
        $last = null;
        for ($i = 0; $i < 62; $i++) {
            $last = $this->getJson('/api/stores');
        }
        $last->assertStatus(429);
    }

    public function test_product_update_rejects_category_from_another_store(): void
    {
        $this->setupFirebaseMock();
        [, $storeA, $token] = $this->merchantWithStore('mA');
        [, $storeB] = $this->merchantWithStore('mB');
        $foreign = Category::create(['store_id' => $storeB->id, 'name' => 'x', 'sort_order' => 0]);
        $product = Product::create(['store_id' => $storeA->id, 'name' => 'p', 'price' => '10.00', 'is_available' => true]);

        $this->withHeader('Authorization', "Bearer $token")
            ->putJson("/api/merchant/stores/{$storeA->id}/products/{$product->id}", ['category_id' => $foreign->id])
            ->assertStatus(422);
        $this->assertNotEquals($foreign->id, $product->fresh()->category_id);
    }

    public function test_image_url_must_be_https_or_storage_path(): void
    {
        $this->setupFirebaseMock();
        [, $store, $token] = $this->merchantWithStore('mC');

        foreach (['javascript:alert(1)', 'http://evil.test/x.png', 'data:text/html;base64,AAAA'] as $bad) {
            $this->withHeader('Authorization', "Bearer $token")
                ->putJson("/api/merchant/stores/{$store->id}", ['image_url' => $bad])
                ->assertStatus(422);
        }
        $this->withHeader('Authorization', "Bearer $token")
            ->putJson("/api/merchant/stores/{$store->id}", ['image_url' => 'https://cdn.example.com/a.png'])
            ->assertOk();
    }
}
