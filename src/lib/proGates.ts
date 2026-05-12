import type { SubscriptionTier } from "../hooks/useSubscription";

/**
 * Free vs Pro feature limits.
 *
 * Keep this file as the SINGLE source of truth — UI code reads from here so
 * the paywall's marketing copy and the actual gate enforcement can never
 * drift out of sync.
 *
 * Server-side enforcement (RLS, edge functions) should mirror these limits
 * using the `is_pro(profile_id)` SQL function added in the subscriptions
 * migration. Client gates are convenience, not security.
 */

export interface ProLimits {
  maxGroups: number;            // Infinity for pro
  maxMembersPerGroup: number;   // Infinity for pro
  advancedAnalytics: boolean;
  exportData: boolean;
  customBranding: boolean;
  prioritySupport: boolean;
}

export const PRO_LIMITS: Record<SubscriptionTier, ProLimits> = {
  free: {
    maxGroups: 1,
    maxMembersPerGroup: 20,
    advancedAnalytics: false,
    exportData: false,
    customBranding: false,
    prioritySupport: false,
  },
  pro: {
    maxGroups: Number.POSITIVE_INFINITY,
    maxMembersPerGroup: Number.POSITIVE_INFINITY,
    advancedAnalytics: true,
    exportData: true,
    customBranding: true,
    prioritySupport: true,
  },
};

/** Returns the feature limits for a given tier. */
export function limitsFor(tier: SubscriptionTier): ProLimits {
  return PRO_LIMITS[tier];
}

/** Whether the user can create another group given their current count. */
export function canCreateGroup(tier: SubscriptionTier, currentCount: number): boolean {
  return currentCount < PRO_LIMITS[tier].maxGroups;
}

/** Whether the user can add another member to a group. */
export function canAddMember(tier: SubscriptionTier, currentCount: number): boolean {
  return currentCount < PRO_LIMITS[tier].maxMembersPerGroup;
}
