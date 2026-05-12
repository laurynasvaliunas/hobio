import { create } from "zustand";
import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * Persists an invite code that a user tapped before they could complete
 * sign-up / onboarding. After auth completes (`app/index.tsx`), the code is
 * consumed and the user is redirected to `/join/[code]` to finalize.
 *
 * Uses AsyncStorage so a cold-start deep link survives the app being
 * suspended while the user verifies their email.
 *
 * Lifecycle:
 *   1. User taps `hobio://join/ABC123` while logged out.
 *   2. `/join/[code]` calls `set("ABC123")` and routes them to sign-up.
 *   3. User signs up, completes onboarding.
 *   4. `app/index.tsx` calls `consume()` → gets "ABC123" + clears it.
 *   5. Router redirects to `/join/ABC123`, this time authenticated.
 */

const STORAGE_KEY = "hobio_pending_invite_code";

interface PendingInviteStore {
  code: string | null;
  hydrated: boolean;
  /** Persist a code (called when logged-out user taps a join link). */
  setCode: (code: string) => Promise<void>;
  /** Returns the code AND clears it. Idempotent — second call returns null. */
  consume: () => Promise<string | null>;
  /** Peek without consuming — useful for select-role to bypass the picker. */
  peek: () => string | null;
  /** Manually clear (e.g. if user cancels mid-flow). */
  clear: () => Promise<void>;
  /** Load persisted state on app start. Idempotent. */
  hydrate: () => Promise<void>;
}

export const usePendingInviteStore = create<PendingInviteStore>((set, get) => ({
  code: null,
  hydrated: false,

  setCode: async (code) => {
    const normalized = code.trim().toUpperCase();
    set({ code: normalized });
    try {
      await AsyncStorage.setItem(STORAGE_KEY, normalized);
    } catch {
      // Non-fatal: in-memory state still works for the rest of this session.
    }
  },

  consume: async () => {
    const current = get().code;
    set({ code: null });
    try {
      await AsyncStorage.removeItem(STORAGE_KEY);
    } catch {
      /* non-fatal */
    }
    return current;
  },

  peek: () => get().code,

  clear: async () => {
    set({ code: null });
    try {
      await AsyncStorage.removeItem(STORAGE_KEY);
    } catch {
      /* non-fatal */
    }
  },

  hydrate: async () => {
    if (get().hydrated) return;
    try {
      const stored = await AsyncStorage.getItem(STORAGE_KEY);
      set({ code: stored ?? null, hydrated: true });
    } catch {
      set({ hydrated: true });
    }
  },
}));
