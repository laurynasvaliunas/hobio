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
} from "react-native";
import * as AppleAuthentication from "expo-apple-authentication";
import { useRouter } from "expo-router";
import { Mail, Lock, UserIcon, ArrowLeft, ShieldCheck, CheckCircle, Check } from "lucide-react-native";
import { ScreenWrapper, Button, Input } from "../../src/components/ui";
import { useAuthStore } from "../../src/stores/authStore";
import { getSignUpSchema } from "../../src/lib/validations";
import { useTranslation } from "react-i18next";
import { useTheme } from "../../src/hooks/useTheme";

export default function SignUpScreen() {
  const { colors, shadows } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const signUp = useAuthStore((s) => s.signUp);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [emailConfirmationSent, setEmailConfirmationSent] = useState(false);
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [termsError, setTermsError] = useState(false);

  // ── Staggered entrance animations ──
  const backAnim   = useRef(new Animated.Value(0)).current;
  const backX      = useRef(new Animated.Value(-20)).current;
  const headerAnim = useRef(new Animated.Value(0)).current;
  const headerY    = useRef(new Animated.Value(20)).current;
  const f1Anim     = useRef(new Animated.Value(0)).current;
  const f1X        = useRef(new Animated.Value(-20)).current;
  const f2Anim     = useRef(new Animated.Value(0)).current;
  const f2X        = useRef(new Animated.Value(-20)).current;
  const f3Anim     = useRef(new Animated.Value(0)).current;
  const f3X        = useRef(new Animated.Value(-20)).current;
  const f4Anim     = useRef(new Animated.Value(0)).current;
  const f4X        = useRef(new Animated.Value(-20)).current;
  const ctaAnim    = useRef(new Animated.Value(0)).current;
  const ctaY       = useRef(new Animated.Value(20)).current;
  const footAnim   = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const slide = (op: Animated.Value, pos: Animated.Value) =>
      Animated.parallel([
        Animated.timing(op, { toValue: 1, duration: 260, useNativeDriver: true }),
        Animated.spring(pos, { toValue: 0, tension: 80, friction: 12, useNativeDriver: true }),
      ]);
    Animated.stagger(70, [
      slide(backAnim, backX),
      Animated.parallel([
        Animated.timing(headerAnim, { toValue: 1, duration: 300, useNativeDriver: true }),
        Animated.spring(headerY, { toValue: 0, tension: 80, friction: 12, useNativeDriver: true }),
      ]),
      slide(f1Anim, f1X),
      slide(f2Anim, f2X),
      slide(f3Anim, f3X),
      slide(f4Anim, f4X),
      Animated.parallel([
        Animated.timing(ctaAnim, { toValue: 1, duration: 280, useNativeDriver: true }),
        Animated.spring(ctaY, { toValue: 0, tension: 80, friction: 12, useNativeDriver: true }),
      ]),
      Animated.timing(footAnim, { toValue: 1, duration: 280, useNativeDriver: true }),
    ]).start();
  }, []);

  const fields = { fullName: fullName.trim(), email: email.trim(), password, confirmPassword };

  // Real-time Zod validation
  const validate = useCallback(
    (field?: string) => {
      const data = {
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        confirmPassword,
        acceptTerms: agreedToTerms || undefined,
      };
      const result = getSignUpSchema().safeParse(data);
      const newErrors: Record<string, string> = {};

      if (!result.success) {
        for (const issue of result.error.issues) {
          const key = issue.path[0] as string;
          if (!field || field === key) {
            if (!newErrors[key]) newErrors[key] = issue.message;
          }
        }
      }

      if (field) {
        setErrors((prev) => ({ ...prev, [field]: newErrors[field] ?? "" }));
      } else {
        setErrors(newErrors);
      }

      return result.success;
    },
    [fullName, email, password, confirmPassword, agreedToTerms]
  );

  const handleBlur = (field: string) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    validate(field);
  };

  const getSuccess = (field: string, value: string, minLen = 1) => {
    if (touched[field] && !errors[field] && value.trim().length >= minLen) {
      if (field === "email") return t("auth.emailLooksGood");
      if (field === "fullName") return t("auth.niceName");
      if (field === "password") return t("auth.strongEnough");
      if (field === "confirmPassword") return t("auth.passwordsMatch");
    }
    return undefined;
  };

  const handleSignUp = async () => {
    setTouched({ fullName: true, email: true, password: true, confirmPassword: true });
    if (!agreedToTerms) {
      setTermsError(true);
    }
    if (!validate()) return;

    setLoading(true);
    try {
      const result = await signUp(email.trim().toLowerCase(), password, fullName.trim());
      if (result === "email_confirmation_required") {
        setEmailConfirmationSent(true);
      } else {
        router.replace("/(onboarding)/select-role");
      }
    } catch (error: unknown) {
      const rawMessage = error instanceof Error ? error.message : "";
      // Don't leak whether the email is already registered. Returning the same
      // "check your inbox" UX as the confirmation-required path makes it
      // impossible to enumerate accounts via signup.
      if (/already registered|already in use|already exists|user already/i.test(rawMessage)) {
        setEmailConfirmationSent(true);
      } else {
        Alert.alert(t("auth.signUpFailed"), rawMessage || t("auth.somethingWrong"));
      }
    } finally {
      setLoading(false);
    }
  };

  if (emailConfirmationSent) {
    return (
      <ScreenWrapper>
        <View style={{ flex: 1, justifyContent: "center", alignItems: "center", paddingHorizontal: 32, gap: 16 }}>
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
          <Text accessibilityRole="header"
            style={{
              fontSize: 24,
              fontWeight: "800",
              color: colors.text.primary,
              textAlign: "center",
              letterSpacing: -0.3,
            }}
          >
            {t("auth.checkEmailTitle")}
          </Text>
          <Text
            style={{
              fontSize: 15,
              color: colors.text.secondary,
              textAlign: "center",
              lineHeight: 22,
              maxWidth: 300,
            }}
          >
            {t("auth.checkEmailBody", { email })}
          </Text>
          <Button
            title={t("auth.backToSignIn")}
            onPress={() => router.replace("/(auth)/sign-in")}
            variant="outline"
            style={{ marginTop: 16, width: 200 }}
          />
        </View>
      </ScreenWrapper>
    );
  }

  return (
    <ScreenWrapper>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: "center",
            paddingVertical: 20,
          }}
          keyboardShouldPersistTaps="always"
        >
          {/* Back — slides in */}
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
          <Animated.View style={{ marginBottom: 32, opacity: headerAnim, transform: [{ translateY: headerY }] }}>
            <Image
              source={require("../../assets/hobio-brand-logo.png")}
              style={{ width: 160, height: 64, marginBottom: 20 }}
              resizeMode="contain"
            />
            <Text accessibilityRole="header" style={{ fontSize: 30, fontWeight: "800", color: colors.text.primary, marginBottom: 8, letterSpacing: -0.5 }}>
              {t("auth.signUpTitle")}
            </Text>
            <Text style={{ fontSize: 16, color: colors.text.secondary, lineHeight: 24 }}>
              {t("auth.signUpSubtitle")}
            </Text>
          </Animated.View>

          {/* Form with staggered entry + live validation */}
          <View style={{ gap: 14, marginBottom: 32 }}>
            <Animated.View style={{ opacity: f1Anim, transform: [{ translateX: f1X }] }}>
              <Input
                label={t("common.fullName")}
                placeholder={t("auth.fullNamePh")}
                value={fullName}
                onChangeText={(t) => { setFullName(t); if (touched.fullName) validate("fullName"); }}
                onBlur={() => handleBlur("fullName")}
                autoCapitalize="words"
                autoComplete="name"
                error={touched.fullName ? errors.fullName : undefined}
                success={getSuccess("fullName", fullName, 2)}
                icon={<UserIcon size={20} color={colors.text.secondary} />}
              />
            </Animated.View>
            <Animated.View style={{ opacity: f2Anim, transform: [{ translateX: f2X }] }}>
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
                success={getSuccess("email", email)}
                icon={<Mail size={20} color={colors.text.secondary} />}
              />
            </Animated.View>
            <Animated.View style={{ opacity: f3Anim, transform: [{ translateX: f3X }] }}>
              <Input
                label={t("common.password")}
                placeholder={t("auth.passwordPh")}
                value={password}
                onChangeText={(text) => {
                  setPassword(text);
                  if (touched.password) validate("password");
                }}
                onBlur={() => handleBlur("password")}
                secureTextEntry
                textContentType="newPassword"
                autoComplete="password-new"
                passwordRules={Platform.OS === "ios" ? "minlength: 12; required: lower; required: upper; required: digit; required: special;" : undefined}
                error={touched.password ? errors.password : undefined}
                success={getSuccess("password", password, 6)}
                icon={<Lock size={20} color={colors.text.secondary} />}
              />
            </Animated.View>
            <Animated.View style={{ opacity: f4Anim, transform: [{ translateX: f4X }] }}>
              <Input
                label={t("auth.confirmPassword")}
                placeholder={t("auth.confirmPasswordPh")}
                value={confirmPassword}
                onChangeText={(text) => {
                  setConfirmPassword(text);
                  if (touched.confirmPassword) validate("confirmPassword");
                }}
                onBlur={() => handleBlur("confirmPassword")}
                secureTextEntry
                textContentType="newPassword"
                autoComplete="password-new"
                passwordRules={Platform.OS === "ios" ? "minlength: 12; required: lower; required: upper; required: digit; required: special;" : undefined}
                error={touched.confirmPassword ? errors.confirmPassword : undefined}
                success={getSuccess("confirmPassword", confirmPassword, 6)}
                icon={<ShieldCheck size={20} color={colors.text.secondary} />}
              />
            </Animated.View>
          </View>

          {/* Terms & Conditions checkbox */}
          <Animated.View style={{ opacity: ctaAnim, transform: [{ translateY: ctaY }] }}>
            <TouchableOpacity
              accessibilityRole="button"
              activeOpacity={0.7}
              onPress={() => {
                setAgreedToTerms((v) => !v);
                setTermsError(false);
              }}
              style={{ flexDirection: "row", alignItems: "flex-start", gap: 12, marginBottom: 20 }}
            >
              <View
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: 6,
                  borderWidth: 1.5,
                  borderColor: termsError ? colors.danger.DEFAULT : agreedToTerms ? colors.primary.DEFAULT : colors.text.secondary,
                  backgroundColor: agreedToTerms ? colors.strong.primary : "transparent",
                  alignItems: "center",
                  justifyContent: "center",
                  marginTop: 1,
                }}
              >
                {agreedToTerms && <Check size={14} color={colors.onStrong} strokeWidth={3} />}
              </View>
              <Text style={{ flex: 1, fontSize: 13, color: termsError ? colors.strong.danger : colors.text.secondary, lineHeight: 20 }}>
                {t("auth.termsPrefix")}{" "}
                <Text
                  style={{ color: colors.strong.primary, fontWeight: "600", textDecorationLine: "underline" }}
                  onPress={() => router.push("/(legal)/terms" as never)}
                >
                  {t("auth.termsLink")}
                </Text>
                {" "}{t("auth.termsAnd")}{" "}
                <Text
                  style={{ color: colors.strong.primary, fontWeight: "600", textDecorationLine: "underline" }}
                  onPress={() => router.push("/(legal)/privacy" as never)}
                >
                  {t("auth.privacyLink")}
                </Text>
              </Text>
            </TouchableOpacity>
            <Button title={t("auth.createAccount")} onPress={handleSignUp} loading={loading} />

            {Platform.OS === "ios" && (
              <View style={{ marginTop: 16 }}>
                <AppleAuthentication.AppleAuthenticationButton
                  buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_UP}
                  buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
                  cornerRadius={12}
                  style={{ width: "100%", height: 52 }}
                  onPress={async () => {
                    try {
                      await useAuthStore.getState().signInWithApple();
                    } catch (e: any) {
                      if (e.code !== "ERR_REQUEST_CANCELED") {
                        Alert.alert(t("auth.signUpFailed"), e.message);
                      }
                    }
                  }}
                />
              </View>
            )}
          </Animated.View>

          {/* Footer */}
          <Animated.View style={{ flexDirection: "row", justifyContent: "center", marginTop: 24, gap: 4, opacity: footAnim }}>
            <Text style={{ fontSize: 14, color: colors.text.secondary }}>{t("auth.hasAccount")}</Text>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => router.replace("/(auth)/sign-in")}>
              <Text style={{ fontSize: 14, fontWeight: "700", color: colors.strong.primary }}>{t("common.signIn")}</Text>
            </TouchableOpacity>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </ScreenWrapper>
  );
}
