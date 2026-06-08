// deno-lint-ignore-file no-explicit-any
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { verifyNotification, verifyTransaction, verifyRenewalInfo } from "../_shared/appleJws.ts";

/**
 * apple-iap-webhook
 * -----------------
 * Apple's App Store Server-to-Server v2 notifications.
 *
 * Configured at:
 *   App Store Connect → Apps → Hobio → App Information → App Store Server Notifications
 *   URL: https://<project-ref>.functions.supabase.co/apple-iap-webhook
 *
 * Apple posts a single JSON body: `{ signedPayload: "<JWS>" }`. The payload is
 * a JWS whose payload claims describe the notification type. Inside the
 * payload is `signedTransactionInfo` and `signedRenewalInfo` — also JWSes.
 *
 * SECURITY: the outer notification AND the nested transaction/renewal JWSes are
 * all cryptographically verified against the pinned Apple root (see
 * _shared/appleJws.ts). An unsigned/forged POST to this endpoint is rejected,
 * so an attacker cannot fake a "DID_RENEW" to extend their subscription or a
 * "REFUND" to cancel someone else's.
 *
 * Notification types we handle:
 *   DID_RENEW / SUBSCRIBED    → status='active'; bump current_period_end
 *   DID_FAIL_TO_RENEW         → in_grace or in_billing_retry
 *   GRACE_PERIOD_EXPIRED/EXPIRED → status='expired'
 *   REFUND / REVOKE           → status='cancelled', cancelled_at=NOW()
 *   DID_CHANGE_RENEWAL_STATUS → toggle auto_renew
 *
 * Idempotency: notificationUUID is the primary key of apple_webhook_events.
 */

// No CORS headers: this endpoint is called only by Apple's App Store Server
// (server-to-server). Browsers never invoke it, so advertising cross-origin
// access would only widen the attack surface.
function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

Deno.serve(async (req) => {
  if (req.method !== "POST") return jsonResponse({ error: "method_not_allowed" }, 405);

  let body: { signedPayload?: string };
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "invalid_json" }, 400);
  }

  if (!body.signedPayload || typeof body.signedPayload !== "string") {
    return jsonResponse({ error: "missing_payload" }, 400);
  }

  // Verify the outer notification signature + chain BEFORE trusting anything.
  let outer: Record<string, any>;
  try {
    outer = await verifyNotification(body.signedPayload);
  } catch (err) {
    console.warn("notification_verification_failed", (err as Error)?.message);
    return jsonResponse({ error: "invalid_signature" }, 400);
  }

  const notificationType: string = outer.notificationType ?? "UNKNOWN";
  const subtype: string | undefined = outer.subtype;
  const notificationUUID: string = outer.notificationUUID ?? crypto.randomUUID();

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // ─── Verify + decode nested transaction + renewal info (also signed JWSes)
  // BEFORE recording anything, so a forged/corrupt nested payload is rejected
  // without polluting the idempotency log.
  const data = outer.data ?? {};
  let txInfo: Record<string, any> = {};
  let renewalInfo: Record<string, any> = {};
  try {
    if (data.signedTransactionInfo) txInfo = await verifyTransaction(data.signedTransactionInfo);
    if (data.signedRenewalInfo) renewalInfo = await verifyRenewalInfo(data.signedRenewalInfo);
  } catch (err) {
    console.warn("nested_jws_verification_failed", (err as Error)?.message);
    return jsonResponse({ error: "invalid_nested_signature" }, 400);
  }

  // ─── Idempotency: atomically claim the notification id. Same pattern as the
  // Stripe webhook — INSERT ON CONFLICT DO NOTHING; if we didn't insert and the
  // prior row is already processed, dedupe. Subscription updates below are
  // idempotent (keyed by original_transaction_id), so re-processing an
  // unfinished claim is safe.
  const { data: claimed, error: claimErr } = await admin
    .from("apple_webhook_events")
    .upsert(
      {
        notification_uuid: notificationUUID,
        notification_type: notificationType,
        subtype: subtype ?? null,
        payload: outer,
      },
      { onConflict: "notification_uuid", ignoreDuplicates: true }
    )
    .select("notification_uuid")
    .maybeSingle();

  if (claimErr) {
    console.error("event_claim_failed", { code: claimErr.code });
    return jsonResponse({ error: "claim_failed" }, 500);
  }
  if (!claimed) {
    const { data: prior } = await admin
      .from("apple_webhook_events")
      .select("processed_at")
      .eq("notification_uuid", notificationUUID)
      .maybeSingle();
    if (prior?.processed_at) {
      return jsonResponse({ deduped: true });
    }
  }

  const originalTransactionId =
    txInfo.originalTransactionId ?? renewalInfo.originalTransactionId;
  if (!originalTransactionId) {
    console.warn("no_original_transaction_id", { notificationType });
    // Still return 200 — Apple won't retry useful info on a 4xx.
    return jsonResponse({ ok: true, note: "no_tx_id" });
  }

  const productId = txInfo.productId ?? renewalInfo.productId ?? null;
  const expiresMs = txInfo.expiresDate ? Number(txInfo.expiresDate) : null;
  const purchaseMs = txInfo.purchaseDate ? Number(txInfo.purchaseDate) : null;
  const autoRenew = renewalInfo.autoRenewStatus !== 0;

  // ─── Decide new status based on notification type
  let newStatus: string | null = null;
  let newCancelledAt: string | null = null;

  switch (notificationType) {
    case "DID_RENEW":
    case "SUBSCRIBED":
      newStatus = "active";
      break;

    case "DID_FAIL_TO_RENEW":
      // subtype "GRACE_PERIOD" means we're in grace; otherwise in billing retry
      newStatus = subtype === "GRACE_PERIOD" ? "in_grace" : "in_billing_retry";
      break;

    case "GRACE_PERIOD_EXPIRED":
    case "EXPIRED":
      newStatus = "expired";
      break;

    case "REFUND":
    case "REVOKE":
      newStatus = "cancelled";
      newCancelledAt = new Date().toISOString();
      break;

    case "DID_CHANGE_RENEWAL_STATUS":
      // Auto-renew flipped on/off; status stays as it was.
      break;

    default:
      console.log("unhandled_notification_type", notificationType);
  }

  // ─── Update subscription row keyed by original_transaction_id
  const update: Record<string, unknown> = {};
  if (newStatus) update.status = newStatus;
  if (newCancelledAt) update.cancelled_at = newCancelledAt;
  if (expiresMs) update.current_period_end = new Date(expiresMs).toISOString();
  if (purchaseMs) update.current_period_start = new Date(purchaseMs).toISOString();
  if (productId) update.product_id = productId;
  update.auto_renew = autoRenew;

  if (Object.keys(update).length > 0) {
    const { error: updErr } = await admin
      .from("subscriptions")
      .update(update)
      .eq("original_transaction_id", String(originalTransactionId));
    if (updErr) {
      console.error("subscription_update_failed", { code: updErr.code });
      // Leave processed_at NULL and return 500 so Apple retries — the update is
      // idempotent, so a retry safely re-applies it.
      return jsonResponse({ error: "subscription_update_failed" }, 500);
    }
  }

  // Mark processed only after a successful (or no-op) update.
  await admin
    .from("apple_webhook_events")
    .update({ processed_at: new Date().toISOString() })
    .eq("notification_uuid", notificationUUID);

  return jsonResponse({ ok: true });
});
