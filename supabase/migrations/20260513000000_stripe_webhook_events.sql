-- =============================================================================
-- stripe_webhook_events
-- =============================================================================
-- Idempotency table for the stripe-webhook Edge Function. Stripe retries
-- webhooks on any non-2xx response (and sometimes even on 2xx). We persist
-- every event.id so a re-delivery is a no-op.
--
-- Only the service-role can read/write this table — clients have no business
-- looking at raw Stripe payloads.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.stripe_webhook_events (
  id            TEXT PRIMARY KEY,            -- Stripe event id (evt_xxx)
  type          TEXT NOT NULL,               -- event.type, e.g. payment_intent.succeeded
  received_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at  TIMESTAMPTZ,                 -- set only after successful handling
  payload       JSONB NOT NULL               -- full event for audit/debugging
);

CREATE INDEX IF NOT EXISTS idx_stripe_webhook_events_type_received
  ON public.stripe_webhook_events (type, received_at DESC);

ALTER TABLE public.stripe_webhook_events ENABLE ROW LEVEL SECURITY;
-- No SELECT / INSERT / UPDATE / DELETE policies = effectively service-role only.
-- The Edge Function uses the service role key which bypasses RLS by design.

COMMENT ON TABLE public.stripe_webhook_events IS
  'Idempotency log for Stripe webhook deliveries. Service-role only.';
