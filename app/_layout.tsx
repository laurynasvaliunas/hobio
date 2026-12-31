import "../global.css";
import "../src/i18n";
import i18n from "../src/i18n";
import { useLanguageStore } from "../src/stores/languageStore";
import React, { useEffect, useState } from "react";
import { View, ActivityIndicator } from "react-native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useFonts } from "expo-font";
import {
  Nunito_400Regular,
  Nunito_500Medium,
  Nunito_600SemiBold,
  Nunito_700Bold,
  Nunito_800ExtraBold,
} from "@expo-google-fonts/nunito";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "../src/lib/queryClient";
import { PaperProvider } from "react-native-paper";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { useAuthStore } from "../src/stores/authStore";
import { useThemeStore } from "../src/stores/themeStore";
import { usePendingInviteStore } from "../src/stores/pendingInviteStore";
import { ToastContainer } from "../src/components/ui/Toast";
import { usePushNotifications } from "../src/hooks/usePushNotifications";
import { StripeProvider } from "@stripe/stripe-react-native";
import { ErrorBoundary } from "../src/components/ErrorBoundary";
import { createLogger } from "../src/lib/logger";
import * as Linking from "expo-linking";
import { normalizeInviteCode } from "../src/lib/authGuards";

const log = createLogger("Root");

// Redact common PII shapes from free-text strings before they leave the device
// via Sentry. Mirrors the patterns in src/lib/logger.ts (kept local so the
// Sentry init block has no import-time dependency on the RN logger).
function scrubSentryString(input: string): string {
  return input
    .replace(/([\w.+-]+)@([\w-]+\.[\w.-]+)/g, "<redacted:email>")
    .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]+\b/g, "<redacted:jwt>")
    .replace(/\b(sk|pk|rk)_(live|test)_[A-Za-z0-9]{10,}\b/g, "<redacted:stripe-key>")
    .replace(/\bwhsec_[A-Za-z0-9]{10,}\b/g, "<redacted:stripe-whsec>")
    .replace(/(?<!\d)(\+?\d[\d\s\-().]{7,}\d)(?!\d)/g, "<redacted:phone>");
}

// Sentry is only active in production builds (not in Expo Go / dev)
let Sentry: typeof import("@sentry/react-native") | null = null;
if (!__DEV__) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  Sentry = require("@sentry/react-native");
  Sentry!.init({
    dsn: process.env.EXPO_PUBLIC_SENTRY_DSN,
    tracesSampleRate: 0.5,
    enableNative: true,
    enableNativeCrashHandling: true,
    enableAutoSessionTracking: true,
    // Strip PII before sending events to Sentry.
    beforeSend(event) {
      if (event.user) {
        delete event.user.email;
        delete (event.user as { phone?: unknown }).phone;
      }
      if (event.request?.headers) {
        delete event.request.headers["Authorization"];
        delete event.request.headers["Cookie"];
      }
      // Scrub PII that can ride along inside exception messages, values, and
      // breadcrumb text (e.g. an error like "User user@x.com not found" or a
      // leaked JWT/receipt). Header + user stripping above doesn't cover these.
      const scrub = (s: unknown): string | undefined =>
        typeof s === "string" ? scrubSentryString(s) : (s as undefined);

      if (event.message) event.message = scrub(event.message) as string;

      for (const ex of event.exception?.values ?? []) {
        if (ex.value) ex.value = scrub(ex.value) as string;
      }

      if (Array.isArray(event.breadcrumbs)) {
        for (const bc of event.breadcrumbs) {
          if (bc.message) bc.message = scrub(bc.message) as string;
        }
      }
      return event;
    },
  });
}

function RootLayout() {
  const initialize = useAuthStore((s) => s.initialize);
  const session = useAuthStore((s) => s.session);
  const isDark = useThemeStore((s) => s.isDark);

  usePushNotifications(session?.user?.id);

  const [i18nReady, setI18nReady] = useState(
    () => i18n.isInitialized && useLanguageStore.persist.hasHydrated()
  );

  const [fontsLoaded, fontError] = useFonts({
    Nunito_400Regular,
    Nunito_500Medium,
    Nunito_600SemiBold,
    Nunito_700Bold,
    Nunito_800ExtraBold,
  });

  useEffect(() => {
    // Wait for the saved language too, so the first screen isn't in the wrong one.
    const markIfReady = () => {
      if (i18n.isInitialized && useLanguageStore.persist.hasHydrated()) setI18nReady(true);
    };
    i18n.on("initialized", markIfReady);
    const unsubscribe = useLanguageStore.persist.onFinishHydration(markIfReady);
    markIfReady();

    // Safety timeout: never block the UI on i18n for more than 2s. If the
    // "initialized" event never fires (e.g., init promise rejected), we still
    // want the app to proceed — translation keys will fall back to the key
    // string, which is far better than an infinite splash.
    const timeoutId = setTimeout(() => {
      setI18nReady(true);
    }, 2000);

    return () => {
      i18n.off("initialized", markIfReady);
      unsubscribe();
      clearTimeout(timeoutId);
    };
  }, []);

  useEffect(() => {
    initialize().catch((err) => {
      // authStore.initialize() already has its own try/catch and sets
      // isLoading=false in finally, but guard against any unhandled rejection
      // bubbling up here so the app never gets stuck on the splash.
      log.error("auth_initialize_failed", { name: (err as Error)?.name });
    });
  }, []);

  // Capture cold-start deep links targeting /join/[code]. If the app was
  // launched from a `hobio://join/ABC123` tap while the user wasn't signed in,
  // expo-router will route them to /join/[code] BUT the auth-gating in
  // app/index.tsx might redirect them to welcome first, losing the code. We
  // pre-emptively store it in pendingInviteStore so it survives the redirect.
  useEffect(() => {
    let cancelled = false;
    usePendingInviteStore.getState().hydrate();

    (async () => {
      try {
        const initialUrl = await Linking.getInitialURL();
        if (!initialUrl || cancelled) return;
        const parsed = Linking.parse(initialUrl);
        // path may be "join/ABC123" (custom scheme) or "/join/ABC123" (https)
        const path = (parsed.path ?? "").replace(/^\/+/, "");
        const match = path.match(/^join\/([A-Z2-9]{6})$/i);
        if (match) {
          const code = normalizeInviteCode(match[1]);
          if (code) {
            await usePendingInviteStore.getState().setCode(code);
            log.event("deeplink_invite_captured");
          }
        }
      } catch (err) {
        log.warn("deeplink_capture_failed", { name: (err as Error)?.name });
      }
    })();

    // Also handle deep links fired while the app is already in the background.
    const sub = Linking.addEventListener("url", async ({ url }) => {
      try {
        const parsed = Linking.parse(url);
        const path = (parsed.path ?? "").replace(/^\/+/, "");
        const match = path.match(/^join\/([A-Z2-9]{6})$/i);
        if (match) {
          const code = normalizeInviteCode(match[1]);
          if (code) {
            // Only persist for logged-out flows. Authenticated joins are
            // handled in-line by the /join/[code] screen.
            const auth = useAuthStore.getState();
            if (!auth.session) {
              await usePendingInviteStore.getState().setCode(code);
            }
          }
        }
      } catch {
        /* non-fatal */
      }
    });

    return () => {
      cancelled = true;
      sub.remove();
    };
  }, []);

  useEffect(() => {
    if (fontError) {
      log.warn("font_loading_error", { name: (fontError as Error)?.name });
    }
  }, [fontError]);

  // Block until fonts and i18n are ready (avoids flash of missing translation keys)
  const fontsPending = !fontsLoaded && !fontError;
  if (fontsPending || !i18nReady) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#000000" }}>
        <ActivityIndicator size="large" color="#D97758" />
      </View>
    );
  }

  return (
    <ErrorBoundary scope="root">
      <StripeProvider
        publishableKey={process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? ""}
        urlScheme="hobio"
      >
        <QueryClientProvider client={queryClient}>
          <SafeAreaProvider>
            <PaperProvider>
              <GestureHandlerRootView style={{ flex: 1 }}>
                <StatusBar style={isDark ? "light" : "dark"} />
                <ToastContainer />
                <Stack screenOptions={{ headerShown: false }}>
                  <Stack.Screen name="index" />
                  <Stack.Screen name="(auth)" />
                  <Stack.Screen name="(onboarding)" />
                  <Stack.Screen name="(tabs)" />
                  <Stack.Screen
                    name="modals/create-group"
                    options={{ presentation: "modal" }}
                  />
                  <Stack.Screen
                    name="modals/create-announcement"
                    options={{ presentation: "modal" }}
                  />
                  <Stack.Screen
                    name="modals/add-child"
                    options={{ presentation: "modal" }}
                  />
                  <Stack.Screen
                    name="modals/create-session"
                    options={{ presentation: "modal" }}
                  />
                  <Stack.Screen
                    name="modals/contract-detail"
                    options={{ presentation: "modal" }}
                  />
                  <Stack.Screen
                    name="modals/member-detail"
                    options={{ presentation: "modal" }}
                  />
                  <Stack.Screen
                    name="modals/invite-qr"
                    options={{ presentation: "modal" }}
                  />
                  <Stack.Screen
                    name="join/[code]"
                    options={{ presentation: "modal" }}
                  />
                  <Stack.Screen
                    name="modals/upgrade"
                    options={{ presentation: "modal" }}
                  />
                </Stack>
              </GestureHandlerRootView>
            </PaperProvider>
          </SafeAreaProvider>
        </QueryClientProvider>
      </StripeProvider>
    </ErrorBoundary>
  );
}

export default Sentry ? Sentry.wrap(RootLayout) : RootLayout;
