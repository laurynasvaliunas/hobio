// deno-lint-ignore-file no-explicit-any
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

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
 * Notification types we handle:
 *   DID_RENEW            → period extended; bump current_period_end
 *   DID_FAIL_TO_RENEW    → enter in_grace or in_billing_retry
 *   GRACE_PERIOD_EXPIRED → expire the subscription
 *   EXPIRED              → status='expired'
 *   REFUND               → status='cancelled', cancelled_at=NOW()
 *   DID_CHANGE_RENEWAL_STATUS → toggle auto_renew
 *
 * Idempotency: notificationUUID is the primary key of apple_webhook_events.
 *
 * Verification: same as validate-iap-receipt. For Phase 4 launch we trust the
 * JWS payload; future hardening should verify Apple's x5c chain against the
 * known root CA fingerprint.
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

function decodeJwsPayload(jws: string): Record<string, any> {
  const parts = jws.split(".");
  if (parts.length !== 3) throw new Error("Invalid JWS structure");
  const padded = parts[1] + "==".slice(0, (4 - (parts[1].length % 4)) % 4);
  const b64 = padded.replace(/-/g, "+").replace(/_/g, "/");
  const json = new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));
  return JSON.parse(json);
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

  let outer: Record<string, any>;
  try {
    outer = decodeJwsPayload(body.signedPayload);
  } catch {
    return jsonResponse({ error: "invalid_jws" }, 400);
  }

  const notificationType: string = outer.notificationType ?? "UNKNOWN";
  const subtype: string | undefined = outer.subtype;
  const notificationUUID: string = outer.notificationUUID ?? crypto.randomUUID();

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // ─── Idempotency
  const { data: existing } = await admin
    .from("apple_webhook_events")
    .select("notification_uuid")
    .eq("notification_uuid", notificationUUID)
    .maybeSingle();
  if (existing) {
    return jsonResponse({ deduped: true });
  }

  const { error: logErr } = await admin.from("apple_webhook_events").insert({
    notification_uuid: notificationUUID,
    notification_type: notificationType,
    subtype: subtype ?? null,
    payload: outer,
  });
  if (logErr && logErr.code === "23505") {
    return jsonResponse({ deduped: true });
  }

  // ─── Decode nested transaction + renewal info
  const data = outer.data ?? {};
  let txInfo: Record<string, any> = {};
  let renewalInfo: Record<string, any> = {};
  try {
    if (data.signedTransactionInfo) txInfo = decodeJwsPayload(data.signedTransactionInfo);
    if (data.signedRenewalInfo) renewalInfo = decodeJwsPayload(data.signedRenewalInfo);
  } catch (err) {
    console.error("nested_jws_decode_failed", (err as Error).message);
    return jsonResponse({ error: "invalid_nested_jws" }, 400);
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
      // Best-effort: log and 200, since the next event will retry the state.
    }
  }

  return jsonResponse({ ok: true });
});
