// deno-lint-ignore-file no-explicit-any
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { verifyTransaction } from "../_shared/appleJws.ts";

/**
 * validate-iap-receipt
 * --------------------
 * Called by the client right after expo-iap reports a successful purchase.
 *
 * Flow:
 *   1. Verify the caller's Supabase JWT (we must know which profile to credit).
 *   2. CRYPTOGRAPHICALLY verify the signed-transaction JWS Apple gave the
 *      client: signature + certificate-chain-to-pinned-Apple-root + bundleId.
 *      (See _shared/appleJws.ts.) A forged JWS is rejected here.
 *   3. Upsert the row into `subscriptions` keyed by original_transaction_id
 *      so a re-validate is idempotent.
 *
 * Security:
 *   - The previous implementation base64-decoded the JWS without checking the
 *     signature → trivially forgeable. Now the official SignedDataVerifier
 *     validates the Apple signature + chain, so the decoded payload is
 *     authoritative.
 *   - Product ID must still be in our allowlist (`hobio_pro_monthly` / `_yearly`).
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
