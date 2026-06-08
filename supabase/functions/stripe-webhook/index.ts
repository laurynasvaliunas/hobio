// deno-lint-ignore-file no-explicit-any
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import Stripe from "npm:stripe@17";

/**
 * stripe-webhook
 * --------------
 * Receives Stripe events and flips Hobio invoice rows to their final state.
 * The mobile app's `usePaymentSheet.recordPayment()` writes an invoice with
 * status='pending_confirmation' immediately after a successful Payment Sheet,
 * but the authoritative confirmation has to come from Stripe via this webhook.
 *
 * Subscribed events:
 *   - payment_intent.succeeded     → invoice.status = 'paid', paid_at = NOW()
 *   - payment_intent.payment_failed → invoice.status = 'unpaid' (let client retry)
 *   - charge.refunded              → invoice.status = 'refunded'
 *
 * Idempotency:
 *   - Stripe retries on non-2xx responses, sometimes within seconds.
 *   - We persist every event.id in `stripe_webhook_events` and short-circuit
 *     if we've already processed it.
 *
 * Security:
 *   - Signature verified via `Stripe.webhooks.constructEventAsync` using
 *     STRIPE_WEBHOOK_SECRET. Without a matching signature the request is
 *     rejected with 400, before any DB write.
 *   - The function uses the service-role key (necessary to write across RLS).
 *     It is NEVER called from the client — only by Stripe's servers.
 */

const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") ?? "", {
  apiVersion: "2025-03-31.basil" as Stripe.LatestApiVersion,
});

const webhookSecret = Deno.env.get("STRIPE_WEBHOOK_SECRET") ?? "";

const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method !== "POST") {
    return jsonResponse({ error: "method_not_allowed" }, 405);
  }
  if (!webhookSecret) {
    console.error("stripe_webhook_secret_missing");
    return jsonResponse({ error: "misconfigured" }, 500);
  }

  const signature = req.headers.get("stripe-signature");
  if (!signature) {
    return jsonResponse({ error: "missing_signature" }, 400);
  }

  const rawBody = await req.text();

  let event: Stripe.Event;
  try {
    // constructEventAsync (vs constructEvent) is required in Deno because
    // Stripe's sync version uses Node's crypto, which is unavailable here.
    event = await stripe.webhooks.constructEventAsync(rawBody, signature, webhookSecret);
  } catch (err) {
    console.warn("signature_verification_failed", (err as Error).message);
    return jsonResponse({ error: "invalid_signature" }, 400);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // ─── Idempotency: atomic claim of the event id.
  // INSERT ... ON CONFLICT DO NOTHING returns the row only if WE inserted it.
  // If nothing comes back, another delivery already claimed this event id —
  // we then inspect whether it finished. This avoids the SELECT-then-INSERT
  // race where two concurrent deliveries both pass the check.
  const { data: claimed, error: claimErr } = await admin
    .from("stripe_webhook_events")
    .upsert(
      {
        id: event.id,
        type: event.type,
        payload: event as unknown as Record<string, unknown>,
      },
      { onConflict: "id", ignoreDuplicates: true }
    )
    .select("id")
    .maybeSingle();

  if (claimErr) {
    console.error("event_claim_failed", { code: claimErr.code });
    // Could not record the event — return 500 so Stripe retries rather than
    // silently dropping a real payment confirmation.
    return jsonResponse({ error: "claim_failed" }, 500);
  }

  if (!claimed) {
    // We did NOT insert → another delivery already claimed this id. If it has
    // already been processed, dedupe. If it's still in flight / previously
    // failed (processed_at IS NULL), fall through and re-process: every
    // handler below is idempotent (keyed by stripe_payment_intent_id), so
    // re-running a SET status=... is a safe no-op.
    const { data: prior } = await admin
      .from("stripe_webhook_events")
      .select("processed_at")
      .eq("id", event.id)
      .maybeSingle();
    if (prior?.processed_at) {
      return jsonResponse({ received: true, deduped: true });
    }
  }

  try {
    switch (event.type) {
      case "payment_intent.succeeded": {
        const pi = event.data.object as Stripe.PaymentIntent;
        const { error } = await admin
          .from("invoices")
          .update({
            status: "paid",
            paid_at: new Date().toISOString(),
          })
          .eq("stripe_payment_intent_id", pi.id);
        if (error) {
          console.error("invoice_mark_paid_failed", { piId: pi.id, code: error.code });
        }
        break;
      }

      case "payment_intent.payment_failed": {
        const pi = event.data.object as Stripe.PaymentIntent;
        const { error } = await admin
          .from("invoices")
          .update({ status: "unpaid" })
          .eq("stripe_payment_intent_id", pi.id);
        if (error) {
          console.error("invoice_mark_unpaid_failed", { piId: pi.id, code: error.code });
        }
        break;
      }

      case "charge.refunded": {
        const ch = event.data.object as Stripe.Charge;
        // A charge can refer back to a PaymentIntent.
        const piId = typeof ch.payment_intent === "string" ? ch.payment_intent : ch.payment_intent?.id;
        if (piId) {
          const { error } = await admin
            .from("invoices")
            .update({ status: "refunded" })
            .eq("stripe_payment_intent_id", piId);
          if (error) {
            console.error("invoice_mark_refunded_failed", { piId, code: error.code });
          }
        }
        break;
      }

      default:
        // Unhandled events still return 200 so Stripe doesn't retry indefinitely.
        console.log("unhandled_event_type", event.type);
    }
  } catch (err) {
    console.error("webhook_processing_error", (err as Error).message);
    // Return 500 so Stripe retries. We deliberately do NOT delete the event
    // row: processed_at stays NULL, so the retry re-processes (handlers are
    // idempotent) rather than being wrongly deduped. Deleting here was the old
    // bug — it opened a window where a retry could re-run non-idempotent work.
    return jsonResponse({ error: "processing_failed" }, 500);
  }

  // Mark processed only after successful handling. A crash before this point
  // leaves processed_at NULL → a Stripe retry safely re-runs the handler.
  await admin
    .from("stripe_webhook_events")
    .update({ processed_at: new Date().toISOString() })
    .eq("id", event.id);

  return jsonResponse({ received: true });
});
