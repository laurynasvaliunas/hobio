import { useEffect, useState, useCallback } from "react";
import { supabase } from "../lib/supabase";
import { useAuthStore } from "../stores/authStore";
import { createLogger } from "../lib/logger";

const log = createLogger("Subscription");

export type SubscriptionTier = "free" | "pro";
export type SubscriptionStatus =
  | "active"
  | "expired"
  | "cancelled"
  | "in_grace"
  | "in_billing_retry"
  | "paused";

export interface UserSubscription {
  tier: SubscriptionTier;
  status: SubscriptionStatus;
  platform: "apple" | "google" | "stripe";
  product_id: string;
  current_period_start: string;
  current_period_end: string;
  auto_renew: boolean;
  cancelled_at: string | null;
}

interface UseSubscriptionReturn {
  /** True while we're fetching the user's subscription row. */
  isLoading: boolean;
  /** Current tier. Defaults to "free" if the user has no active subscription. */
  tier: SubscriptionTier;
  /** Convenience: `tier === "pro"` AND status is active/in-grace. */
  isPro: boolean;
  /** Full subscription row (null when the user is on free). */
  subscription: UserSubscription | null;
  /** Period end timestamp, or null. */
  expiresAt: Date | null;
  /** Refetch from the server (e.g. after a fresh IAP purchase). */
  refresh: () => Promise<void>;
}

/**
 * Reads the user's current subscription from `user_subscriptions` (a view that
 * strips Apple's raw receipt / transaction id — those stay server-side).
 *
 * Source of truth is always the database, NOT the device. expo-iap can tell
 * you what the user *purchased*, but only the server (via receipt validation
 * + Apple S2S webhooks) knows whether the subscription is still active.
 */
export function useSubscription(): UseSubscriptionReturn {
  const profileId = useAuthStore((s) => s.profile?.id);
  const [subscription, setSubscription] = useState<UserSubscription | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const fetchSubscription = useCallback(async () => {
    if (!profileId) {
      setSubscription(null);
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const { data, error } = await supabase
        .from("user_subscriptions")
        .select("*")
        .eq("profile_id", profileId)
        .maybeSingle();
      if (error) {
        log.error("fetch_failed", { code: error.code });
        setSubscription(null);
      } else {
        setSubscription((data as UserSubscription | null) ?? null);
      }
    } catch (err) {
      log.error("fetch_threw", { name: (err as Error)?.name });
      setSubscription(null);
    } finally {
      setIsLoading(false);
    }
  }, [profileId]);

  useEffect(() => {
    fetchSubscription();
  }, [fetchSubscription]);

  // Live updates: subscribe to changes on the underlying table so renewals
  // pushed via the apple-iap-webhook propagate to the UI without polling.
  useEffect(() => {
    if (!profileId) return;
    const channel = supabase
      .channel(`subscriptions:${profileId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "subscriptions",
          filter: `profile_id=eq.${profileId}`,
        },
        () => {
          fetchSubscription();
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [profileId, fetchSubscription]);

  const tier: SubscriptionTier = subscription?.tier ?? "free";
  const isPro =
    tier === "pro" &&
    !!subscription &&
    (subscription.status === "active" || subscription.status === "in_grace");
  const expiresAt = subscription ? new Date(subscription.current_period_end) : null;

  return {
    isLoading,
    tier,
    isPro,
    subscription,
    expiresAt,
    refresh: fetchSubscription,
  };
}
