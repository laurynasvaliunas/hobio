import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { Lock, ShieldCheck, ArrowLeft, CheckCircle } from "lucide-react-native";
import { ScreenWrapper, Button, Input } from "../../src/components/ui";
import { supabase } from "../../src/lib/supabase";
import { useToast } from "../../src/components/ui/Toast";
import { createLogger } from "../../src/lib/logger";
import { useTranslation } from "react-i18next";
import { z } from "zod";
import { useTheme } from "../../src/hooks/useTheme";

const log = createLogger("ResetPassword");

// Same strong-password policy as sign-up. Inlined here to avoid pulling in the
// full sign-up schema (which requires fullName, email, etc.).
const STRONG_PASSWORD = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{12,}$/;

/**
 * Deep-link target for Supabase's password reset email.
 *
 * Supabase emails a recovery link that opens `hobio://reset-password` with one
 * of two query-param shapes:
 *   1. New flow:  `?token_hash=...&type=recovery`   (verifyOtp with token_hash)
 *   2. Old flow:  `?access_token=...&refresh_token=...&type=recovery`
 *      (the session is already set by the linking layer; we just need to
 *      prompt for a new password and call updateUser).
 *
 * We handle both — if `token_hash` is present, we verify it first; otherwise
 * we assume the session is already active and proceed to the password form.
 */
export default function ResetPasswordScreen() {
  const { colors, shadows } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const params = useLocalSearchParams<{
    token_hash?: string;
    type?: string;
    access_token?: string;
    refresh_token?: string;
  }>();

  const [verifying, setVerifying] = useState(true);
  const [verified, setVerified] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<{ password?: string; confirmPassword?: string }>({});
  const [touched, setTouched] = useState<{ password?: boolean; confirmPassword?: boolean }>({});
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  // Step 1: verify the recovery token (or trust the already-set session)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        // Path A: new token_hash flow
        if (params.token_hash) {
          const { error } = await supabase.auth.verifyOtp({
            token_hash: params.token_hash as string,
            type: "recovery",
          });
          if (cancelled) return;
          if (error) {
            log.error("verify_otp_failed", { code: error.name });
            setVerifyError(t("auth.resetTokenInvalid"));
            setVerified(false);
          } else {
            setVerified(true);
          }
        }
        // Path B: legacy access_token / refresh_token flow — Supabase auth client
        // exchanges these via the URL handler during getSession(); we just need
        // to confirm there's an active session before letting the user proceed.
        else if (params.access_token || params.refresh_token) {
          const { data: { session } } = await supabase.auth.getSession();
          if (cancelled) return;
          if (session) {
            setVerified(true);
          } else {
            setVerifyError(t("auth.resetTokenInvalid"));
          }
        }
        // Path C: no params at all — user landed here directly (e.g. typed URL).
        // If there's an active recovery session, allow them through; otherwise
        // bounce them to forgot-password.
        else {
          const { data: { session } } = await supabase.auth.getSession();
          if (cancelled) return;
          if (session) {
            setVerified(true);
          } else {
            setVerifyError(t("auth.resetTokenMissing"));
          }
        }
      } catch (err) {
        if (cancelled) return;
        log.error("verify_recovery_failed", { name: (err as Error)?.name });
        setVerifyError(t("auth.resetTokenInvalid"));
      } finally {
        if (!cancelled) setVerifying(false);
      }
    })();
    return () => { cancelled = true; };
  }, [params.token_hash, params.access_token, params.refresh_token]);

  const validate = (field?: "password" | "confirmPassword") => {
    const schema = z
      .object({
        password: z
          .string()
          .min(1, t("validation.passwordRequired"))
          .min(12, t("validation.passwordMin"))
          .regex(STRONG_PASSWORD, t("validation.passwordWeak")),
        confirmPassword: z.string().min(1, t("validation.confirmPassword")),
      })
      .refine((d) => d.password === d.confirmPassword, {
        message: t("validation.passwordsNoMatch"),
        path: ["confirmPassword"],
      });
    const result = schema.safeParse({ password, confirmPassword });
    const newErrors: { password?: string; confirmPassword?: string } = {};
    if (!result.success) {
      for (const issue of result.error.issues) {
        const key = issue.path[0] as "password" | "confirmPassword";
        if (!field || field === key) newErrors[key] = issue.message;
      }
    }
    if (field) {
      setErrors((prev) => ({ ...prev, [field]: newErrors[field] }));
    } else {
      setErrors(newErrors);
    }
    return result.success;
  };

  const handleSubmit = async () => {
    setTouched({ password: true, confirmPassword: true });
    if (!validate()) return;
    setSubmitting(true);
    let updateError: Error | null = null;
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setDone(true);
    } catch (err) {
      updateError = err instanceof Error ? err : new Error(String(err));
    } finally {
      // ALWAYS tear down the recovery session. Supabase keeps it active after
      // verifyOtp, so if we don't sign out, a backgrounded/errored flow would
      // leave the user silently authenticated with a recovery-grade session.
      // Running this in finally guarantees teardown even if updateUser threw
      // after partially applying (or if setDone races a re-render).
      try {
        await supabase.auth.signOut();
      } catch {
        /* best-effort — local session is cleared regardless */
      }
      setSubmitting(false);
    }
    if (updateError) {
      Alert.alert(t("common.error"), updateError.message || t("auth.somethingWrong"));
    }
  };

  // ─── Render: verification in progress
  if (verifying) {
    return (
      <ScreenWrapper>
        <View style={{ flex: 1, justifyContent: "center", alignItems: "center", padding: 32 }}>
          <Text style={{ fontSize: 16, color: colors.text.secondary }}>
            {t("auth.verifyingResetLink")}
          </Text>
        </View>
      </ScreenWrapper>
    );
  }

  // ─── Render: invalid / expired token
  if (verifyError) {
    return (
      <ScreenWrapper>
        <View style={{ flex: 1, justifyContent: "center", alignItems: "center", padding: 32, gap: 16 }}>
          <Text accessibilityRole="header" style={{ fontSize: 22, fontWeight: "800", color: colors.text.primary, textAlign: "center" }}>
            {t("auth.resetLinkExpired")}
          </Text>
          <Text style={{ fontSize: 15, color: colors.text.secondary, textAlign: "center", lineHeight: 22 }}>
            {verifyError}
          </Text>
          <Button
            title={t("auth.requestNewLink")}
            onPress={() => router.replace("/(auth)/forgot-password")}
            style={{ marginTop: 16, width: 220 }}
          />
          <TouchableOpacity
            accessibilityRole="button"
            onPress={() => router.replace("/(auth)/sign-in")} style={{ marginTop: 8 }}>
            <Text style={{ fontSize: 14, fontWeight: "600", color: colors.strong.primary }}>
              {t("auth.backToSignIn")}
            </Text>
          </TouchableOpacity>
        </View>
      </ScreenWrapper>
    );
  }

  // ─── Render: success
  if (done) {
    return (
      <ScreenWrapper>
        <View style={{ flex: 1, justifyContent: "center", alignItems: "center", padding: 32, gap: 16 }}>
          <View
            style={{
              width: 88,
              height: 88,
              borderRadius: 44,
              backgroundColor: colors.secondary.DEFAULT + "15",
              alignItems: "center",
              justifyContent: "center",
              ...shadows.card,
            }}
          >
            <CheckCircle size={44} color={colors.strong.secondary} />
          </View>
          <Text accessibilityRole="header" style={{ fontSize: 24, fontWeight: "800", color: colors.text.primary, textAlign: "center" }}>
            {t("auth.passwordResetSuccess")}
          </Text>
          <Text style={{ fontSize: 15, color: colors.text.secondary, textAlign: "center", lineHeight: 22, maxWidth: 300 }}>
            {t("auth.passwordResetSuccessBody")}
          </Text>
          <Button
            title={t("common.signIn")}
            onPress={() => router.replace("/(auth)/sign-in")}
            style={{ marginTop: 16, width: 200 }}
          />
        </View>
      </ScreenWrapper>
    );
  }

  // ─── Render: password form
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
          <View style={{ marginBottom: 32 }}>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => router.replace("/(auth)/sign-in")}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
            >
              <ArrowLeft size={20} color={colors.strong.primary} strokeWidth={2.5} />
              <Text style={{ fontSize: 15, fontWeight: "600", color: colors.strong.primary }}>
                {t("common.back")}
              </Text>
            </TouchableOpacity>
          </View>

          <View style={{ marginBottom: 32 }}>
            <Image
              source={require("../../assets/hobio-brand-logo.png")}
              style={{ width: 160, height: 64, marginBottom: 20 }}
              resizeMode="contain"
            />
            <Text accessibilityRole="header"
              style={{
                fontSize: 30,
                fontWeight: "800",
                color: colors.text.primary,
                marginBottom: 8,
                letterSpacing: -0.5,
              }}
            >
              {t("auth.setNewPasswordTitle")}
            </Text>
            <Text style={{ fontSize: 16, color: colors.text.secondary, lineHeight: 24 }}>
              {t("auth.setNewPasswordSubtitle")}
            </Text>
          </View>

          <View style={{ gap: 14, marginBottom: 24 }}>
            <Input
              label={t("auth.newPassword")}
              placeholder={t("auth.passwordPh")}
              value={password}
              onChangeText={(v) => {
                setPassword(v);
                if (touched.password) validate("password");
              }}
              onBlur={() => {
                setTouched((p) => ({ ...p, password: true }));
                validate("password");
              }}
              secureTextEntry
              textContentType="newPassword"
              autoComplete="password-new"
              error={touched.password ? errors.password : undefined}
              icon={<Lock size={20} color={colors.text.secondary} />}
            />
            <Input
              label={t("auth.confirmPassword")}
              placeholder={t("auth.confirmPasswordPh")}
              value={confirmPassword}
              onChangeText={(v) => {
                setConfirmPassword(v);
                if (touched.confirmPassword) validate("confirmPassword");
              }}
              onBlur={() => {
                setTouched((p) => ({ ...p, confirmPassword: true }));
                validate("confirmPassword");
              }}
              secureTextEntry
              textContentType="newPassword"
              autoComplete="password-new"
              error={touched.confirmPassword ? errors.confirmPassword : undefined}
              icon={<ShieldCheck size={20} color={colors.text.secondary} />}
            />
          </View>

          <Button
            title={t("auth.updatePassword")}
            onPress={handleSubmit}
            loading={submitting}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </ScreenWrapper>
  );
}
