import { create } from "zustand";
import { Platform } from "react-native";
import * as AppleAuthentication from "expo-apple-authentication";
import * as SecureStore from "expo-secure-store";
import type { Profile, ThemeMode, UserRole } from "../types/database.types";
import { supabase } from "../lib/supabase";
import { createLogger } from "../lib/logger";
import { useThemeStore } from "./themeStore";

const log = createLogger("Auth");

// Holds the active onAuthStateChange subscription so a second `initialize()`
// call (HMR, navigation re-mount) doesn't stack listeners and fire duplicate
// SIGNED_IN events that race the profile fetch.
let authStateSubscription: { unsubscribe: () => void } | null = null;

// SecureStore keys used by the biometric hook. We clear these on sign-out so
// a stolen device that was signed-out remotely can't unlock with biometrics.
const BIOMETRIC_KEYS = [
  "hobio_biometric_enabled",
  "hobio_secure_refresh_token",
  "hobio_last_unlock_timestamp",
];

async function clearBiometricCredentials() {
  await Promise.all(
    BIOMETRIC_KEYS.map((k) =>
      SecureStore.deleteItemAsync(k).catch(() => {
        /* key may not exist — non-fatal */
      })
    )
  );
}

export type SignUpResult = "signed_in" | "email_confirmation_required";

interface AuthState {
  session: { user: { id: string; email: string } } | null;
  profile: Profile | null;
  isLoading: boolean;
  isOnboarded: boolean;

  // Actions
  initialize: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signInWithApple: () => Promise<void>;
  signUp: (email: string, password: string, fullName: string) => Promise<SignUpResult>;
  signOut: () => Promise<void>;
  setProfile: (profile: Profile) => void;
  updateRole: (role: UserRole) => Promise<void>;
  fetchProfile: () => Promise<void>;
  ensureProfile: (user: { id: string; email?: string; user_metadata?: Record<string, unknown> }) => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  session: null,
  profile: null,
  isLoading: true,
  isOnboarded: false,

  initialize: async () => {
    // Tear down any previous listener before registering a new one — protects
    // against duplicate handlers on HMR or repeated initialize() calls.
    if (authStateSubscription) {
      authStateSubscription.unsubscribe();
      authStateSubscription = null;
    }

    // Set up the listener FIRST to avoid missing events that fire during getSession()
    const { data } = supabase.auth.onAuthStateChange(async (event, session) => {
      // Token refresh failed → Supabase fires TOKEN_REFRESHED with null session.
      // We must explicitly clear local state, otherwise the UI stays "signed
      // in" with a stale profile but every API call returns 401.
      if (event === "TOKEN_REFRESHED" && !session) {
        log.warn("token_refresh_failed_signing_out");
        await clearBiometricCredentials();
        set({ session: null, profile: null, isOnboarded: false });
        return;
      }

      if (session?.user) {
        set({
          session: {
            user: { id: session.user.id, email: session.user.email ?? "" },
          },
        });
        if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED" || event === "USER_UPDATED") {
          // supabase-js waits for this callback while it holds its auth lock, and
          // every query needs that lock. Awaiting a query here would hang the app
          // on relaunch, so the profile loads after the callback returns.
          const { user } = session;
          setTimeout(async () => {
            await get().ensureProfile(user);
            await get().fetchProfile();
          }, 0);
        }
      } else if (event === "SIGNED_OUT") {
        await clearBiometricCredentials();
        set({ session: null, profile: null, isOnboarded: false });
      }
    });
    authStateSubscription = data.subscription;

    try {
      log.debug("initializing");
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError) {
        log.error("getSession failed", { code: sessionError.name });
      }

      if (session?.user) {
        log.event("session_found");
        set({
          session: {
            user: { id: session.user.id, email: session.user.email ?? "" },
          },
        });
        await get().fetchProfile();
      } else {
        log.event("no_existing_session");
      }
    } catch (error) {
      log.error("initialization error", { name: (error as Error)?.name });
    } finally {
      set({ isLoading: false });
    }
  },

  signIn: async (email, password) => {
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error) throw error;
  },

  signInWithApple: async () => {
    if (Platform.OS !== "ios") return;
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
    });
    if (credential.identityToken) {
      const { error } = await supabase.auth.signInWithIdToken({
        provider: "apple",
        token: credential.identityToken,
      });
      if (error) throw error;
    }
  },

  signUp: async (email, password, fullName): Promise<SignUpResult> => {
    log.event("sign_up_attempt");
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName },
      },
    });
    if (error) {
      log.error("sign_up_failed", { code: error.status ?? error.name });
      throw error;
    }
    log.event("sign_up_success", { hasSession: !!data.session });

    if (data.session && data.user) {
      // Email confirmation is disabled — session is active immediately.
      set({
        session: {
          user: { id: data.user.id, email: data.user.email ?? "" },
        },
      });

      // Upsert with default role. onboarding_completed = false means they must
      // go through the onboarding flow before reaching the main app.
      // Upsert (vs insert-then-catch-23505) handles the multi-device race where
      // two devices sign up simultaneously and both attempt to insert.
      const { error: profileError } = await supabase.from("profiles").upsert(
        {
          id: data.user.id,
          email,
          full_name: fullName,
          role: "participant",
          onboarding_completed: false,
        },
        { onConflict: "id", ignoreDuplicates: true }
      );

      if (profileError) {
        log.error("profile_create_failed", { code: profileError.code });
      }

      await get().fetchProfile();
      return "signed_in";
    }

    // Email confirmation enabled — user must verify before they can sign in.
    return "email_confirmation_required";
  },

  signOut: async () => {
    // Clear biometric credentials FIRST so even if the network sign-out call
    // fails, the local device can no longer unlock with biometrics. This
    // protects against the "stolen device, remote sign-out" scenario.
    await clearBiometricCredentials();
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    set({ session: null, profile: null, isOnboarded: false });
  },

  setProfile: (profile) => {
    set({ profile, isOnboarded: profile.onboarding_completed });
  },

  updateRole: async (role) => {
    const profile = get().profile;
    if (!profile) return;

    const { error } = await supabase
      .from("profiles")
      .update({ role, onboarding_completed: true })
      .eq("id", profile.id);

    if (error) throw error;
    set({ profile: { ...profile, role, onboarding_completed: true }, isOnboarded: true });
  },

  fetchProfile: async () => {
    const session = get().session;
    if (!session) return;

    const { data, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", session.user.id)
      .single();

    if (error) {
      if (error.code === "PGRST116") {
        set({ isOnboarded: false });
        return;
      }
      log.error("fetch_profile_failed", { code: error.code });
      return;
    }

    set({
      profile: data as Profile,
      isOnboarded: (data as Profile).onboarding_completed,
    });

    // Hydrate the local theme store from the user's persisted DB preference.
    // themeStore is AsyncStorage-backed (device-local); on a fresh install or
    // after clearing app data, it defaults to "system" even if the user had
    // previously picked "light" or "dark". Pull the DB value as the source of
    // truth so Appearance stays consistent across devices and reinstalls.
    try {
      const { data: prefs } = await supabase
        .from("user_preferences")
        .select("theme")
        .eq("profile_id", session.user.id)
        .single();

      const dbTheme = (prefs?.theme ?? null) as ThemeMode | null;
      if (dbTheme && dbTheme !== useThemeStore.getState().mode) {
        useThemeStore.getState().setMode(dbTheme);
      }
    } catch (err) {
      // Non-fatal: theme falls back to whatever's in AsyncStorage.
      log.warn("theme_hydrate_failed", { name: (err as Error)?.name });
    }
  },

  ensureProfile: async (user) => {
    // Use upsert with onConflict so two devices that sign-in simultaneously
    // don't race and one of them get a 23505 unique-violation error. The
    // ignoreDuplicates flag means an existing profile is left untouched
    // (we DON'T want to overwrite a user's saved full_name/role on every login).
    const fullName =
      (user.user_metadata?.full_name as string) ||
      (user.user_metadata?.name as string) ||
      "User";
    const { error } = await supabase.from("profiles").upsert(
      {
        id: user.id,
        email: user.email ?? "",
        full_name: fullName,
        role: "participant",
        onboarding_completed: false,
      },
      { onConflict: "id", ignoreDuplicates: true }
    );
    if (error) {
      log.error("ensure_profile_failed", { code: error.code });
    }
  },
}));
