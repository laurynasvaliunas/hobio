-- =============================================================================
-- subscriptions — Hobio Pro paid plan tracking
-- =============================================================================
-- Source of truth for "is this user Pro?". Populated by:
--   * validate-iap-receipt edge function (called by the client after a fresh
--     Apple IAP purchase)
--   * apple-iap-webhook edge function (Apple server-to-server notifications
--     for renewals, cancellations, refunds)
--
-- Why a dedicated table and not a column on profiles?
--   * Audit trail: keep historical periods for revenue analysis.
--   * Multi-platform: future Stripe / Google subscriptions slot in cleanly.
--   * Refund handling: an active-now subscription can be marked cancelled
--     without dropping the row.
--
-- The client reads through `user_subscriptions` (a view that strips the raw
-- receipt) — never the underlying table.
-- =============================================================================

-- Enums (idempotent: DO blocks guard against re-runs in case of re-deploys).
DO $$ BEGIN
  CREATE TYPE public.subscription_tier AS ENUM ('free', 'pro');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.subscription_status AS ENUM (
    'active',
    'expired',
    'cancelled',
    'in_grace',
    'in_billing_retry',
    'paused'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.subscription_platform AS ENUM ('apple', 'google', 'stripe');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.subscriptions (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id               UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  tier                     public.subscription_tier NOT NULL DEFAULT 'free',
  status                   public.subscription_status NOT NULL DEFAULT 'active',
  platform                 public.subscription_platform NOT NULL,
  product_id               TEXT NOT NULL,            -- e.g. "hobio_pro_monthly"
  original_transaction_id  TEXT UNIQUE,              -- Apple's stable per-purchase id
  latest_receipt           TEXT,                     -- raw receipt for re-validation; never exposed to client
  current_period_start     TIMESTAMPTZ NOT NULL,
  current_period_end       TIMESTAMPTZ NOT NULL,
  auto_renew               BOOLEAN NOT NULL DEFAULT TRUE,
  cancelled_at             TIMESTAMPTZ,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- A user can have only ONE active or in-grace subscription at a time.
-- (If they switch plans, the previous row is marked cancelled/expired.)
CREATE UNIQUE INDEX IF NOT EXISTS idx_subscriptions_profile_active
  ON public.subscriptions (profile_id)
  WHERE status IN ('active', 'in_grace', 'in_billing_retry');

CREATE INDEX IF NOT EXISTS idx_subscriptions_profile_recent
  ON public.subscriptions (profile_id, created_at DESC);

-- updated_at trigger.
CREATE OR REPLACE FUNCTION public._touch_subscriptions_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_subscriptions_updated_at ON public.subscriptions;
CREATE TRIGGER trg_subscriptions_updated_at
  BEFORE UPDATE ON public.subscriptions
  FOR EACH ROW EXECUTE FUNCTION public._touch_subscriptions_updated_at();

-- =============================================================================
-- Client-facing view: hides raw receipt + Apple identifiers, exposes only what
-- the app needs to render gates and the paywall.
--
-- SECURITY: A plain view runs with the view OWNER's privileges and bypasses the
-- underlying table's RLS — that would expose every user's subscription to any
-- authenticated caller. Two safeguards:
--   1. `security_invoker = true` makes the view run as the querying user, so the
--      `subscriptions_select_own` RLS policy (profile_id = auth.uid()) applies.
--   2. An explicit `profile_id = auth.uid()` filter in the body, which holds
--      even on older Postgres without security_invoker support.
-- =============================================================================
CREATE OR REPLACE VIEW public.user_subscriptions
  WITH (security_invoker = true) AS
SELECT
  s.profile_id,
  s.tier,
  s.status,
  s.platform,
  s.product_id,
  s.current_period_start,
  s.current_period_end,
  s.auto_renew,
  s.cancelled_at
FROM public.subscriptions s
WHERE s.profile_id = auth.uid()
  AND s.status IN ('active', 'in_grace', 'in_billing_retry');

GRANT SELECT ON public.user_subscriptions TO authenticated;

-- =============================================================================
-- RLS
-- =============================================================================
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;

-- Users see only their own subscription rows.
CREATE POLICY subscriptions_select_own
  ON public.subscriptions FOR SELECT
  TO authenticated
  USING (profile_id = auth.uid());

-- All writes happen via edge functions using the service role; clients
-- cannot insert or update directly.
CREATE POLICY subscriptions_no_direct_write
  ON public.subscriptions FOR ALL
  TO authenticated
  USING (FALSE)
  WITH CHECK (FALSE);

-- =============================================================================
-- apple_webhook_events — same idempotency pattern as stripe_webhook_events
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.apple_webhook_events (
  notification_uuid  TEXT PRIMARY KEY,
  notification_type  TEXT NOT NULL,
  subtype            TEXT,
  received_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at       TIMESTAMPTZ,           -- set only after successful handling
  payload            JSONB NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_apple_webhook_events_type_received
  ON public.apple_webhook_events (notification_type, received_at DESC);

ALTER TABLE public.apple_webhook_events ENABLE ROW LEVEL SECURITY;
-- No policies = service-role only.

-- =============================================================================
-- Helper: is_pro(profile_id) — convenience function for RLS policies that
-- want to gate access to "pro-only" features at the database layer.
-- =============================================================================
-- SECURITY: callers may only probe their OWN Pro status. Without this guard a
-- SECURITY DEFINER function lets any authenticated user enumerate every other
-- user's subscription state by passing an arbitrary UUID.
CREATE OR REPLACE FUNCTION public.is_pro(p_profile_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  -- Deny cross-user probing. The only legitimate caller is the user asking
  -- about themselves; server-side code that needs another user's status uses
  -- the service role (which bypasses this function entirely).
  IF p_profile_id IS DISTINCT FROM auth.uid() THEN
    RETURN FALSE;
  END IF;

  RETURN EXISTS (
    SELECT 1 FROM public.subscriptions
    WHERE profile_id = p_profile_id
      AND tier = 'pro'
      AND status IN ('active', 'in_grace')
      AND current_period_end > NOW()
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.is_pro(UUID) TO authenticated;

-- Convenience: argless self-check so callers don't have to pass their own id.
CREATE OR REPLACE FUNCTION public.is_pro()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.subscriptions
    WHERE profile_id = auth.uid()
      AND tier = 'pro'
      AND status IN ('active', 'in_grace')
      AND current_period_end > NOW()
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_pro() TO authenticated;
