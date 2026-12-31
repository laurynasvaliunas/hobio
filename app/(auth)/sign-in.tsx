import React, { useState, useCallback, useRef, useEffect } from "react";
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Animated,
  StyleSheet,
} from "react-native";
import * as AppleAuthentication from "expo-apple-authentication";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from "expo-router";
import { Mail, Lock, ArrowLeft } from "lucide-react-native";
import { ScreenWrapper, Button, Input } from "../../src/components/ui";
import { useAuthStore } from "../../src/stores/authStore";
import { getSignInSchema } from "../../src/lib/validations";
import { useTranslation } from "react-i18next";
import { useTheme } from "../../src/hooks/useTheme";

// Client-side brute-force protection. Backend-side Supabase rate limits exist
// too, but they kick in much later and the UX is worse (generic 429). After
// FIRST_LOCK_AT_FAILURES failures we lock for SHORT_LOCK_MS; after
// EXTENDED_LOCK_AT_FAILURES we lock for LONG_LOCK_MS.
const FIRST_LOCK_AT_FAILURES = 3;
const EXTENDED_LOCK_AT_FAILURES = 6;
const SHORT_LOCK_MS = 30 * 1000;
const LONG_LOCK_MS = 5 * 60 * 1000;
// Persist the lock per-email so reopening the app doesn't reset it.
const LOCK_STORAGE_PREFIX = "hobio_signin_lock:";
const FAIL_STORAGE_PREFIX = "hobio_signin_fails:";

// Supabase's auth errors come back as plain strings. We treat all
// "wrong-credentials-ish" errors as one generic message to prevent attackers
// from enumerating which emails exist by varying error text.
const CREDENTIAL_ERROR_PATTERNS = [
  /invalid login/i,
  /invalid credentials/i,
  /not found/i,
  /user not registered/i,
  /password is incorrect/i,
];
function isCredentialError(message: string): boolean {
  return CREDENTIAL_ERROR_PATTERNS.some((re) => re.test(message));
}

export default function SignInScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const signIn = useAuthStore((s) => s.signIn);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [touched, setTouched] = useState<{ email?: boolean; password?: boolean }>({});

  // Rate-limit / lockout state
  const [lockedUntil, setLockedUntil] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());

  // Hydrate any persisted lock when the email field changes (per-email).
  useEffect(() => {
    const key = email.trim().toLowerCase();
    if (!key) {
      setLockedUntil(null);
      return;
    }
    (async () => {
      const stored = await AsyncStorage.getItem(LOCK_STORAGE_PREFIX + key);
      if (stored) {
        const until = parseInt(stored, 10);
        if (until > Date.now()) setLockedUntil(until);
        else {
          await AsyncStorage.removeItem(LOCK_STORAGE_PREFIX + key);
          setLockedUntil(null);
        }
      } else {
        setLockedUntil(null);
      }
    })();
  }, [email]);

  // Tick the countdown timer while locked, so the button label updates live.
  useEffect(() => {
    if (!lockedUntil) return;
    const id = setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= lockedUntil) {
        setLockedUntil(null);
        clearInterval(id);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [lockedUntil]);

  const isLocked = !!lockedUntil && lockedUntil > now;
  const secondsRemaining = isLocked ? Math.ceil((lockedUntil - now) / 1000) : 0;

  // ── Staggered entrance animations ──
  const backAnim    = useRef(new Animated.Value(0)).current;
  const backX       = useRef(new Animated.Value(-20)).current;
  const headerAnim  = useRef(new Animated.Value(0)).current;
  const headerY     = useRef(new Animated.Value(20)).current;
  const field1Anim  = useRef(new Animated.Value(0)).current;
  const field1X     = useRef(new Animated.Value(-20)).current;
  const field2Anim  = useRef(new Animated.Value(0)).current;
  const field2X     = useRef(new Animated.Value(-20)).current;
  const ctaAnim     = useRef(new Animated.Value(0)).current;
  const ctaY        = useRef(new Animated.Value(20)).current;
  const footerAnim  = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const slide = (op: Animated.Value, pos: Animated.Value, delay: number, axis: "x" | "y" = "x") =>
      Animated.parallel([
        Animated.timing(op, { toValue: 1, duration: 280, delay, useNativeDriver: true }),
        Animated.spring(pos, { toValue: 0, tension: 80, friction: 12, delay, useNativeDriver: true }),
      ]);

    Animated.stagger(80, [
      slide(backAnim, backX, 0),
      slide(headerAnim, headerY, 0, "y"),
      slide(field1Anim, field1X, 0),
      slide(field2Anim, field2X, 0),
      slide(ctaAnim, ctaY, 0, "y"),
      Animated.timing(footerAnim, { toValue: 1, duration: 280, delay: 0, useNativeDriver: true }),
    ]).start();
  }, []);

  // Real-time Zod validation
  const validate = useCallback(
    (field?: "email" | "password") => {
      const result = getSignInSchema().safeParse({ email: email.trim(), password });
      const newErrors: { email?: string; password?: string } = {};

      if (!result.success) {
        for (const issue of result.error.issues) {
          const key = issue.path[0] as "email" | "password";
          if (!field || field === key) {
            newErrors[key] = issue.message;
          }
        }
      }

      if (field) {
        setErrors((prev) => ({ ...prev, [field]: newErrors[field] }));
      } else {
        setErrors(newErrors);
      }

      return Object.keys(newErrors).length === 0;
    },
    [email, password, t]
  );

  const handleBlur = (field: "email" | "password") => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    validate(field);
  };

  // Inline success messages
  const emailSuccess =
    touched.email && !errors.email && email.trim().length > 0
      ? t("auth.emailLooksGood")
      : undefined;
  const passwordSuccess =
    touched.password && !errors.password && password.length >= 6
      ? t("auth.passwordValid")
      : undefined;

  const handleSignIn = async () => {
    setTouched({ email: true, password: true });
    if (!validate()) return;
    if (isLocked) return; // button is also disabled but guard anyway

    const emailKey = email.trim().toLowerCase();
    setLoading(true);
    try {
      await signIn(emailKey, password);
      // Successful sign-in — clear any persisted failure counter / lock for
      // this email so the next session starts clean.
      await AsyncStorage.multiRemove([
        FAIL_STORAGE_PREFIX + emailKey,
        LOCK_STORAGE_PREFIX + emailKey,
      ]);
      // Navigate to the root index, which reads the auth store and routes correctly
      // based on profile.role and isOnboarded state.
      router.replace("/");
    } catch (error: unknown) {
      const rawMessage = error instanceof Error ? error.message : "";
      // Normalize credential errors to a single message so an attacker cannot
      // distinguish "email not registered" from "wrong password".
      const message = isCredentialError(rawMessage)
        ? t("auth.signInInvalid")
        : rawMessage || t("auth.signInInvalid");

      // Track failures per-email. Persist across app restarts so the lockout
      // isn't bypassed by killing and reopening the app.
      const failsRaw = await AsyncStorage.getItem(FAIL_STORAGE_PREFIX + emailKey);
      const fails = (failsRaw ? parseInt(failsRaw, 10) : 0) + 1;
      await AsyncStorage.setItem(FAIL_STORAGE_PREFIX + emailKey, String(fails));

      let lockMs = 0;
      if (fails >= EXTENDED_LOCK_AT_FAILURES) lockMs = LONG_LOCK_MS;
      else if (fails >= FIRST_LOCK_AT_FAILURES) lockMs = SHORT_LOCK_MS;

      if (lockMs > 0) {
        const until = Date.now() + lockMs;
        await AsyncStorage.setItem(LOCK_STORAGE_PREFIX + emailKey, String(until));
        setLockedUntil(until);
      }

      Alert.alert(t("auth.signInFailed"), message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScreenWrapper>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingVertical: 20 }}
          keyboardShouldPersistTaps="handled"
        >
          {/* Back — slides in from left */}
          <Animated.View style={{ opacity: backAnim, transform: [{ translateX: backX }], marginBottom: 32 }}>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => router.back()}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
            >
              <ArrowLeft size={20} color={colors.strong.primary} strokeWidth={2.5} />
              <Text style={{ fontSize: 15, fontWeight: "600", color: colors.strong.primary }}>{t("common.back")}</Text>
            </TouchableOpacity>
          </Animated.View>

          {/* Header — slides up */}
          <Animated.View style={{ marginBottom: 40, opacity: headerAnim, transform: [{ translateY: headerY }] }}>
            <Image
              source={require("../../assets/hobio-brand-logo.png")}
              style={{ width: 160, height: 64, marginBottom: 20 }}
              resizeMode="contain"
            />
            <Text accessibilityRole="header" style={{ fontSize: 30, fontWeight: "800", color: colors.text.primary, marginBottom: 8, letterSpacing: -0.5 }}>
              {t("auth.signInTitle")}
            </Text>
            <Text style={{ fontSize: 16, color: colors.text.secondary, lineHeight: 24 }}>
              {t("auth.signInSubtitle")}
            </Text>
          </Animated.View>

          {/* Email field */}
          <Animated.View style={{ marginBottom: 14, opacity: field1Anim, transform: [{ translateX: field1X }] }}>
            <Input
              label={t("common.email")}
              placeholder="you@example.com"
              value={email}
              onChangeText={(t) => { setEmail(t); if (touched.email) validate("email"); }}
              onBlur={() => handleBlur("email")}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              error={touched.email ? errors.email : undefined}
              success={emailSuccess}
              icon={<Mail size={20} color={colors.text.secondary} />}
            />
          </Animated.View>

          {/* Password field */}
          <Animated.View style={{ opacity: field2Anim, transform: [{ translateX: field2X }] }}>
            <Input
              label={t("common.password")}
              placeholder={t("auth.enterPassword")}
              value={password}
              onChangeText={(t) => { setPassword(t); if (touched.password) validate("password"); }}
              onBlur={() => handleBlur("password")}
              secureTextEntry
              autoComplete="password"
              error={touched.password ? errors.password : undefined}
              success={passwordSuccess}
              icon={<Lock size={20} color={colors.text.secondary} />}
            />
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => router.push("/(auth)/forgot-password")}
              style={{ alignSelf: "flex-end", marginTop: 10, marginBottom: 28 }}
            >
              <Text style={{ fontSize: 14, fontWeight: "600", color: colors.strong.primary }}>
                {t("auth.forgotPassword")}
              </Text>
            </TouchableOpacity>
          </Animated.View>

          {/* CTA — slides up */}
          <Animated.View style={{ opacity: ctaAnim, transform: [{ translateY: ctaY }] }}>
            <Button
              title={
                isLocked
                  ? secondsRemaining > 60
                    ? t("auth.signInLockedLong", { minutes: Math.ceil(secondsRemaining / 60) })
                    : t("auth.signInLocked", { seconds: secondsRemaining })
                  : t("common.signIn")
              }
              onPress={handleSignIn}
              loading={loading}
              disabled={isLocked}
            />

            {Platform.OS === "ios" && (
              <View style={{ marginTop: 16 }}>
                <AppleAuthentication.AppleAuthenticationButton
                  buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
                  buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
                  cornerRadius={12}
                  style={{ width: "100%", height: 52 }}
                  onPress={async () => {
                    try {
                      await useAuthStore.getState().signInWithApple();
                    } catch (e: any) {
                      if (e.code !== "ERR_REQUEST_CANCELED") {
                        Alert.alert(t("auth.signInFailed"), e.message);
                      }
                    }
                  }}
                />
              </View>
            )}
          </Animated.View>

          {/* Footer */}
          <Animated.View style={{ flexDirection: "row", justifyContent: "center", marginTop: 24, gap: 4, opacity: footerAnim }}>
            <Text style={{ fontSize: 14, color: colors.text.secondary }}>{t("auth.noAccount")}</Text>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => router.replace("/(auth)/sign-up")}>
              <Text style={{ fontSize: 14, fontWeight: "700", color: colors.strong.primary }}>{t("common.signUp")}</Text>
            </TouchableOpacity>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </ScreenWrapper>
  );
}
