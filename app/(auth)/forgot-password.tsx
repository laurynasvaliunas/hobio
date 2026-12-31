import React, { useState, useRef, useEffect } from "react";
import { View, Text, Image, TouchableOpacity, Alert, Animated } from "react-native";
import { useRouter } from "expo-router";
import { Mail, ArrowLeft, CheckCircle } from "lucide-react-native";
import { ScreenWrapper, Button, Input } from "../../src/components/ui";
import { supabase } from "../../src/lib/supabase";
import { z } from "zod";
import { useTranslation } from "react-i18next";
import { useTheme } from "../../src/hooks/useTheme";

export default function ForgotPasswordScreen() {
  const { colors, shadows } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [touched, setTouched] = useState(false);

  // Success screen animation
  const successScale = useRef(new Animated.Value(0.5)).current;
  const successOpacity = useRef(new Animated.Value(0)).current;
  const textOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (sent) {
      Animated.sequence([
        Animated.parallel([
          Animated.spring(successScale, {
            toValue: 1,
            tension: 60,
            friction: 8,
            useNativeDriver: true,
          }),
          Animated.timing(successOpacity, {
            toValue: 1,
            duration: 400,
            useNativeDriver: true,
          }),
        ]),
        Animated.timing(textOpacity, {
          toValue: 1,
          duration: 300,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [sent]);

  const validateEmail = () => {
    const emailSchema = z.string().email(t("validation.forgotEmailInvalid"));
    const result = emailSchema.safeParse(email.trim());
    if (!result.success) {
      setError(result.error.issues[0]?.message);
      return false;
    }
    setError(undefined);
    return true;
  };

  const emailSuccess =
    touched && !error && email.trim().length > 0
      ? t("auth.emailLooksGood")
      : undefined;

  const handleReset = async () => {
    setTouched(true);
    if (!validateEmail()) return;

    setLoading(true);
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(
        email.trim().toLowerCase(),
        {
          // Supabase will append `?token_hash=...&type=recovery` (new flow) or
          // `?access_token=...&refresh_token=...&type=recovery` (legacy) to
          // this URL. Our reset-password screen handles both shapes.
          redirectTo: "hobio://reset-password",
        }
      );
      if (resetError) throw resetError;
      setSent(true);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : t("auth.somethingWrong");
      Alert.alert(t("common.error"), message);
    } finally {
      setLoading(false);
    }
  };

  if (sent) {
    return (
      <ScreenWrapper>
        <View
          style={{
            flex: 1,
            justifyContent: "center",
            alignItems: "center",
            paddingHorizontal: 24,
            gap: 16,
          }}
        >
          <Animated.View
            style={{
              opacity: successOpacity,
              transform: [{ scale: successScale }],
            }}
          >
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
          </Animated.View>
          <Animated.View
            style={{
              opacity: textOpacity,
              alignItems: "center",
              gap: 8,
            }}
          >
            <Text accessibilityRole="header"
              style={{
                fontSize: 24,
                fontWeight: "800",
                color: colors.text.primary,
                textAlign: "center",
                letterSpacing: -0.3,
              }}
            >
              {t("auth.forgotCheckTitle")}
            </Text>
            <Text
              style={{
                fontSize: 15,
                color: colors.text.secondary,
                textAlign: "center",
                lineHeight: 22,
                maxWidth: 280,
              }}
            >
              {t("auth.forgotCheckBody", { email })}
            </Text>
            <Button
              title={t("auth.backToSignIn")}
              onPress={() => router.replace("/(auth)/sign-in")}
              variant="outline"
              style={{ marginTop: 24, width: 200 }}
            />
          </Animated.View>
        </View>
      </ScreenWrapper>
    );
  }

  return (
    <ScreenWrapper>
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          paddingVertical: 20,
        }}
      >
        {/* Back */}
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t("common.back")}
          onPress={() => router.back()}
          style={{ marginBottom: 32 }}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <ArrowLeft size={24} color={colors.text.primary} />
        </TouchableOpacity>

        {/* Header */}
        <View style={{ marginBottom: 36 }}>
          <Image
            source={require("../../assets/hobio-brand-logo.png")}
            style={{ width: 160, height: 64, marginBottom: 20 }}
            resizeMode="contain"
          />
          <Text accessibilityRole="header"
            style={{
              fontSize: 28,
              fontWeight: "800",
              color: colors.text.primary,
              marginBottom: 8,
              letterSpacing: -0.3,
            }}
          >
            {t("auth.resetTitle")}
          </Text>
          <Text
            style={{
              fontSize: 15,
              color: colors.text.secondary,
              lineHeight: 22,
            }}
          >
            {t("auth.resetSubtitle")}
          </Text>
        </View>

        {/* Email input */}
        <View style={{ marginBottom: 32 }}>
          <Input
            label={t("common.email")}
            placeholder="you@example.com"
            value={email}
            onChangeText={(text) => {
              setEmail(text);
              if (touched) {
                const schema = z.string().email(t("validation.forgotEmailInvalid"));
                const result = schema.safeParse(text.trim());
                setError(result.success ? undefined : result.error.issues[0]?.message);
              }
            }}
            onBlur={() => {
              setTouched(true);
              validateEmail();
            }}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            error={touched ? error : undefined}
            success={emailSuccess}
            icon={<Mail size={20} color={colors.text.secondary} />}
          />
        </View>

        <Button
          title={t("auth.sendResetLink")}
          onPress={handleReset}
          loading={loading}
        />
      </View>
    </ScreenWrapper>
  );
}
