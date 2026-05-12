import { useEffect, useState, useCallback, useRef } from "react";
import { Platform } from "react-native";
import {
  initConnection,
  endConnection,
  fetchProducts,
  requestPurchase,
  finishTransaction,
  getAvailablePurchases,
  purchaseUpdatedListener,
  purchaseErrorListener,
  type Purchase,
  type Product,
} from "expo-iap";
import { supabase } from "../lib/supabase";
import { createLogger } from "../lib/logger";

const log = createLogger("IAP");

// =============================================================================
// Product configuration
// =============================================================================
// Product IDs must match what's configured in App Store Connect under the
// "Hobio Pro" subscription group. They are intentionally readable.
export const HOBIO_PRO_PRODUCT_IDS = {
  monthly: "hobio_pro_monthly",
  yearly: "hobio_pro_yearly",
} as const;

export type HobioProPlan = keyof typeof HOBIO_PRO_PRODUCT_IDS;

const ALL_PRODUCT_IDS = Object.values(HOBIO_PRO_PRODUCT_IDS);

interface UseIAPReturn {
  /** True while expo-iap is initializing or fetching products. */
  isLoading: boolean;
  /** True iff this device can transact (iOS + connected). Android: false until Phase 5. */
  isAvailable: boolean;
  /** Localized product details fetched from StoreKit. */
  products: Product[];
  /** Last purchase error message, if any. */
  error: string | null;
  /** Initiate a purchase. Resolves when StoreKit returns (success OR cancel). */
  purchase: (plan: HobioProPlan) => Promise<{ success: boolean; error?: string }>;
  /** Re-validate any existing purchases (post-reinstall, "Restore Purchases" button). */
  restorePurchases: () => Promise<void>;
}

/**
 * Wraps expo-iap with Hobio-specific glue:
 *   1. Connects to StoreKit on mount.
 *   2. Listens for purchase updates and validates them server-side
 *      (`validate-iap-receipt` edge function) before calling finishTransaction.
 *   3. Exposes a single `purchase(plan)` that triggers the native sheet.
 *
 * IMPORTANT: never finish a transaction before the server has validated and
 * upserted the subscription row. If we finish first and the server call fails,
 * the user is charged but our DB doesn't know about it.
 */
export function useIAP(): UseIAPReturn {
  const [isLoading, setIsLoading] = useState(true);
  const [isAvailable, setIsAvailable] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [error, setError] = useState<string | null>(null);

  // Track whether we've successfully connected so handlers can guard early
  // exits when the user backgrounds the app mid-purchase.
  const connectedRef = useRef(false);
  // Resolver for the in-flight purchase() call, so the purchaseUpdated listener
  // can complete the promise when StoreKit fires.
  const inFlightPurchaseResolverRef = useRef<((r: { success: boolean; error?: string }) => void) | null>(null);

  // Server-side receipt validation. Called every time expo-iap reports a
  // successful purchase, INCLUDING on restorePurchases.
  const validateAndFinish = useCallback(async (purchase: Purchase) => {
    try {
      // The receipt payload differs by platform. expo-iap normalizes the most
      // commonly needed bits; on iOS we send the JWS representation (`jwsRepresentationIos`).
      // The edge function knows how to verify it against Apple's servers.
      const jws = (purchase as unknown as { jwsRepresentationIos?: string }).jwsRepresentationIos;
      const { error: invokeErr } = await supabase.functions.invoke("validate-iap-receipt", {
        body: {
          platform: Platform.OS, // "ios" — the edge fn rejects others for now
          product_id: purchase.productId,
          jws_representation: jws,
          transaction_id: purchase.transactionId,
        },
      });
      if (invokeErr) throw invokeErr;

      // Mark the transaction finished only after the server has confirmed the
      // subscription row. Subscriptions are NOT consumable.
      await finishTransaction({ purchase, isConsumable: false });

      inFlightPurchaseResolverRef.current?.({ success: true });
      inFlightPurchaseResolverRef.current = null;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Receipt validation failed";
      log.error("validate_failed", { name: (err as Error)?.name });
      setError(message);
      inFlightPurchaseResolverRef.current?.({ success: false, error: message });
      inFlightPurchaseResolverRef.current = null;
      // Don't call finishTransaction — StoreKit will retry delivering this
      // purchase on next app launch, giving us another shot at validation.
    }
  }, []);

  // Initialize the StoreKit connection + register listeners on mount.
  useEffect(() => {
    if (Platform.OS !== "ios") {
      // Android / web — no IAP for v1.
      setIsLoading(false);
      setIsAvailable(false);
      return;
    }

    let unmounted = false;
    let purchaseSub: { remove: () => void } | null = null;
    let errorSub: { remove: () => void } | null = null;

    (async () => {
      try {
        await initConnection();
        if (unmounted) return;
        connectedRef.current = true;

        const fetched = await fetchProducts({
          skus: ALL_PRODUCT_IDS,
          type: "subs",
        });
        if (unmounted) return;
        setProducts((fetched as unknown as Product[]) ?? []);
        setIsAvailable(true);

        purchaseSub = purchaseUpdatedListener((p) => {
          // Process every purchase — fresh, restored, deferred renewal.
          validateAndFinish(p);
        });
        // The exported PurchaseError type from expo-iap has subtly different
        // shapes between submodules. Typing as `any` here keeps us decoupled
        // from those internal type changes — we only read `.message` and `.code`.
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        errorSub = purchaseErrorListener((e: any) => {
          log.warn("purchase_error", { code: e?.code });
          const message = e?.message ?? "Purchase failed";
          setError(message);
          inFlightPurchaseResolverRef.current?.({ success: false, error: message });
          inFlightPurchaseResolverRef.current = null;
        });
      } catch (err) {
        log.error("init_failed", { name: (err as Error)?.name });
        if (!unmounted) {
          setIsAvailable(false);
          setError((err as Error).message);
        }
      } finally {
        if (!unmounted) setIsLoading(false);
      }
    })();

    return () => {
      unmounted = true;
      purchaseSub?.remove();
      errorSub?.remove();
      if (connectedRef.current) {
        endConnection().catch(() => { /* non-fatal */ });
        connectedRef.current = false;
      }
    };
  }, [validateAndFinish]);

  const purchase = useCallback(
    async (plan: HobioProPlan): Promise<{ success: boolean; error?: string }> => {
      if (Platform.OS !== "ios") {
        return { success: false, error: "IAP only available on iOS" };
      }
      if (!connectedRef.current) {
        return { success: false, error: "StoreKit not connected" };
      }
      const sku = HOBIO_PRO_PRODUCT_IDS[plan];
      setError(null);

      return new Promise<{ success: boolean; error?: string }>((resolve) => {
        // Stash the resolver so the purchaseUpdated / purchaseError listener
        // can complete this call.
        inFlightPurchaseResolverRef.current = resolve;
        requestPurchase({
          request: { ios: { sku } },
          type: "subs",
        }).catch((err) => {
          // requestPurchase rejects only on programmer errors. User cancels and
          // payment failures come through the error listener.
          const message = err instanceof Error ? err.message : "Purchase initiation failed";
          setError(message);
          inFlightPurchaseResolverRef.current = null;
          resolve({ success: false, error: message });
        });
      });
    },
    []
  );

  const restorePurchases = useCallback(async () => {
    if (Platform.OS !== "ios" || !connectedRef.current) return;
    try {
      // Pulls the user's purchase history. The purchaseUpdated listener fires
      // for each restored purchase, which re-validates them server-side.
      const purchases = await getAvailablePurchases();
      for (const p of purchases ?? []) {
        await validateAndFinish(p as Purchase);
      }
    } catch (err) {
      log.error("restore_failed", { name: (err as Error)?.name });
      setError((err as Error).message);
    }
  }, [validateAndFinish]);

  return {
    isLoading,
    isAvailable,
    products,
    error,
    purchase,
    restorePurchases,
  };
}
