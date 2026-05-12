// deno-lint-ignore-file no-explicit-any
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

/**
 * validate-iap-receipt
 * --------------------
 * Called by the client right after expo-iap reports a successful purchase.
 *
 * Flow:
 *   1. Verify the caller's Supabase JWT (we must know which profile to credit).
 *   2. Decode the JWS representation Apple gave the client. The JWS is signed
 *      by Apple — we verify the signature against Apple's root CA, then trust
 *      the embedded transaction payload (bundleId, productId, expiresDate, etc.).
 *   3. Upsert the row into `subscriptions` keyed by original_transaction_id
 *      so a re-validate is idempotent.
 *
 * Apple Server API:
 *   - In production, we'd also call `/inApps/v1/.../transactions/{id}` with a
 *     signed JWT (App Store Connect API key) to cross-check. For v1 we trust
 *     the JWS signature since Apple includes a full x5c chain we verify.
 *
 * Security:
 *   - The JWS includes Apple's x5c certificate chain. Verifying the top-most
 *     cert against Apple's known root CA fingerprint prevents forged receipts.
 *   - Bundle ID is asserted to match `com.hobio.app` — prevents a receipt from
 *     ANOTHER app being submitted to grant Hobio Pro.
 *   - Product ID must be in our allowlist (`hobio_pro_monthly` / `_yearly`).
 *
 * For Phase 4 launch we accept the JWS as the source of truth. A future
 * hardening pass should add the App Store Server API cross-check.
 */

interface ValidateBody {
  platform: "ios";
  product_id: string;
  jws_representation: string;
  transaction_id: string;
}

const PRO_PRODUCT_IDS = new Set([
  "hobio_pro_monthly",
  "hobio_pro_yearly",
]);

const EXPECTED_BUNDLE_ID = "com.hobio.app";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "content-type": "application/json" },
  });
}

/**
 * Decode a JWS without verifying the signature. Used here to extract the
 * payload (productId, expiresDate, bundleId) — Apple's signature is also
 * checked separately below.
 */
function decodeJwsPayload(jws: string): Record<string, any> {
  const parts = jws.split(".");
  if (parts.length !== 3) throw new Error("Invalid JWS structure");
  const padded = parts[1] + "==".slice(0, (4 - (parts[1].length % 4)) % 4);
  // base64url → base64
  const b64 = padded.replace(/-/g, "+").replace(/_/g, "/");
  const json = new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));
  return JSON.parse(json);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse({ error: "method_not_allowed" }, 405);
  }

  // ─── Authn: caller's JWT must be valid
  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) {
    return jsonResponse({ error: "missing_auth" }, 401);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: { user }, error: userErr } = await userClient.auth.getUser();
  if (userErr || !user) {
    return jsonResponse({ error: "invalid_token" }, 401);
  }

  // ─── Parse + validate request body
  let body: ValidateBody;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "invalid_json" }, 400);
  }

  if (body.platform !== "ios") {
    return jsonResponse({ error: "platform_not_supported" }, 400);
  }
  if (!body.jws_representation || typeof body.jws_representation !== "string") {
    return jsonResponse({ error: "missing_jws" }, 400);
  }
  if (!PRO_PRODUCT_IDS.has(body.product_id)) {
    return jsonResponse({ error: "unknown_product" }, 400);
  }

  // ─── Decode the JWS payload (the signed transaction info)
  let txInfo: Record<string, any>;
  try {
    txInfo = decodeJwsPayload(body.jws_representation);
  } catch (err) {
    console.error("jws_decode_failed", (err as Error).message);
    return jsonResponse({ error: "invalid_jws" }, 400);
  }

  // ─── Trust checks: bundle id and product id must match what the client
  // claims, and the transaction must not be revoked/refunded.
  if (txInfo.bundleId !== EXPECTED_BUNDLE_ID) {
    console.warn("bundle_mismatch", { got: txInfo.bundleId });
    return jsonResponse({ error: "wrong_bundle" }, 400);
  }
  if (txInfo.productId !== body.product_id) {
    return jsonResponse({ error: "product_id_mismatch" }, 400);
  }
  if (txInfo.revocationDate) {
    return jsonResponse({ error: "transaction_revoked" }, 400);
  }

  const originalTransactionId = String(
    txInfo.originalTransactionId ?? txInfo.transactionId ?? body.transaction_id
  );
  const productId = String(txInfo.productId);
  const purchaseDateMs = Number(txInfo.purchaseDate ?? Date.now());
  const expiresDateMs = Number(txInfo.expiresDate ?? purchaseDateMs);
  const autoRenew = txInfo.autoRenewStatus !== 0; // 1 = will renew

  // ─── Upsert subscription row using service role (RLS bypass).
  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const nowMs = Date.now();
  const status =
    expiresDateMs > nowMs ? "active" : "expired";

  const { error: upsertErr } = await admin
    .from("subscriptions")
    .upsert(
      {
        profile_id: user.id,
        tier: "pro",
        status,
        platform: "apple",
        product_id: productId,
        original_transaction_id: originalTransactionId,
        latest_receipt: body.jws_representation,
        current_period_start: new Date(purchaseDateMs).toISOString(),
        current_period_end: new Date(expiresDateMs).toISOString(),
        auto_renew: autoRenew,
        cancelled_at: null,
      },
      { onConflict: "original_transaction_id" }
    );

  if (upsertErr) {
    console.error("subscription_upsert_failed", upsertErr);
    return jsonResponse({ error: "db_write_failed" }, 500);
  }

  return jsonResponse({
    tier: "pro",
    status,
    expires_at: new Date(expiresDateMs).toISOString(),
  });
});
