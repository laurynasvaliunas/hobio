import React, { useState, useRef, useEffect, useMemo } from "react";
import { View, Text, Image, TouchableOpacity, Alert, Animated, Dimensions } from "react-native";
import { useRouter } from "expo-router";
import { Briefcase, User, Users, ChevronRight, Sparkles } from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, ProgressBar } from "../../src/components/ui";
import { useAuthStore } from "../../src/stores/authStore";
import { usePendingInviteStore } from "../../src/stores/pendingInviteStore";
import { supabase } from "../../src/lib/supabase";
import type { UserRole } from "../../src/types/database.types";
import { useTranslation } from "react-i18next";
import { useTheme } from "../../src/hooks/useTheme";

const { width } = Dimensions.get("window");

interface RoleOption {
  role: UserRole;
  icon: React.ComponentType<{ size: number; color: string; strokeWidth: number }>;
  title: string;
  description: string;
  color: string;
  gradient: string;
}

export default function SelectRoleScreen() {
  const { colors, shadows } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();

  const ROLES: RoleOption[] = useMemo(
    () => [
      {
        role: "organizer" as const,
        icon: Briefcase,
        title: t("onboarding.organizerTitle"),
        description: t("onboarding.organizerDesc"),
        color: colors.strong.primary,
        gradient: colors.primary.light,
      },
      {
        role: "participant" as const,
        icon: User,
        title: t("onboarding.participantTitle"),
        description: t("onboarding.participantDesc"),
        color: colors.strong.secondary,
        gradient: colors.secondary.light,
      },
      {
        role: "parent" as const,
        icon: Users,
        title: t("onboarding.parentTitle"),
        description: t("onboarding.parentDesc"),
        color: colors.strong.accent,
        gradient: colors.accent.light,
      },
    ],
    [t]
  );
  const updateRole = useAuthStore((s) => s.updateRole);
  const profile = useAuthStore((s) => s.profile);
  const [selectedRole, setSelectedRole] = useState<UserRole | null>(null);
  const [loading, setLoading] = useState(false);

  // If the user came via a join link, skip role-selection: the invite already
  // dictates the role they should be assigned. We auto-apply it and route on.
  useEffect(() => {
    (async () => {
      await usePendingInviteStore.getState().hydrate();
      const pendingCode = usePendingInviteStore.getState().peek();
      if (!pendingCode) return;

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data } = await (supabase as any).rpc("lookup_invite_metadata", {
        p_code: pendingCode,
      });
      const row = Array.isArray(data) ? data[0] : data;
      if (!row || row.is_revoked || row.is_expired) return;

      // Map invite_type → app-level user role.
      //   parent_with_child → user is a "parent" (sends them through family-setup)
      //   assistant + participant → user is a "participant"
      const role: UserRole =
        row.invite_type === "parent_with_child" ? "parent" : "participant";

      setLoading(true);
      try {
        await updateRole(role);
        if (role === "parent") {
          router.replace("/(onboarding)/family-setup");
        } else {
          // app/index.tsx will see the pending code and route to /join/[code]
          router.replace("/");
        }
      } catch {
        // Fall through to manual selection on error.
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Entrance animations
  const headerOpacity = useRef(new Animated.Value(0)).current;
  const headerY = useRef(new Animated.Value(20)).current;
  const cardAnimations = ROLES.map(() => ({
    opacity: useRef(new Animated.Value(0)).current,
    translateY: useRef(new Animated.Value(40)).current,
    scale: useRef(new Animated.Value(0.95)).current,
  }));
  const buttonOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.sequence([
      // Header
      Animated.parallel([
        Animated.timing(headerOpacity, {
          toValue: 1,
          duration: 400,
          useNativeDriver: true,
        }),
        Animated.spring(headerY, {
          toValue: 0,
          tension: 80,
          friction: 12,
          useNativeDriver: true,
        }),
      ]),
      // Cards stagger
      Animated.stagger(
        150,
        cardAnimations.map((anim) =>
          Animated.parallel([
            Animated.timing(anim.opacity, {
              toValue: 1,
              duration: 400,
              useNativeDriver: true,
            }),
            Animated.spring(anim.translateY, {
              toValue: 0,
              tension: 70,
              friction: 10,
              useNativeDriver: true,
            }),
            Animated.spring(anim.scale, {
              toValue: 1,
              tension: 70,
              friction: 10,
              useNativeDriver: true,
            }),
          ])
        )
      ),
      // Button
      Animated.timing(buttonOpacity, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  const handleSelect = (role: UserRole) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setSelectedRole(role);
  };

  const handleContinue = async () => {
    if (!selectedRole) return;

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setLoading(true);
    try {
      await updateRole(selectedRole);

      if (selectedRole === "organizer") {
        router.replace("/(onboarding)/organizer-setup");
      } else if (selectedRole === "parent") {
        router.replace("/(onboarding)/family-setup");
      } else {
        // Participant -- go straight to dashboard
        router.replace("/(tabs)/home");
      }
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : t("auth.somethingWrong");
      Alert.alert(t("common.error"), message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: colors.background }}
      edges={["top", "bottom"]}
    >
      <View
        style={{
          flex: 1,
          paddingHorizontal: 24,
          justifyContent: "space-between",
          paddingTop: 16,
          paddingBottom: 24,
        }}
      >
        {/* Progress bar */}
        <ProgressBar steps={2} currentStep={0} />

        {/* Header */}
        <Animated.View
          style={{
            opacity: headerOpacity,
            transform: [{ translateY: headerY }],
          }}
        >
          <Image
            source={require("../../assets/hobio-brand-logo.png")}
            style={{ width: 140, height: 56, marginBottom: 12 }}
            resizeMode="contain"
          />
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              marginBottom: 8,
            }}
          >
            <Sparkles size={22} color={colors.strong.primary} />
            <Text
              style={{
                fontSize: 14,
                fontWeight: "600",
                color: colors.strong.primary,
                textTransform: "uppercase",
                letterSpacing: 1,
              }}
            >
              {t("onboarding.choosePath")}
            </Text>
          </View>
          <Text accessibilityRole="header"
            style={{
              fontSize: 30,
              fontWeight: "800",
              color: colors.text.primary,
              marginBottom: 6,
              letterSpacing: -0.5,
            }}
          >
            {t("onboarding.howUseTitle")}
          </Text>
          <Text
            style={{
              fontSize: 15,
              color: colors.text.secondary,
              lineHeight: 22,
            }}
          >
            {t("onboarding.howUseSubtitle")}
          </Text>
        </Animated.View>

        {/* Role Cards */}
        <View style={{ gap: 14 }}>
          {ROLES.map((option, index) => {
            const isSelected = selectedRole === option.role;
            const anim = cardAnimations[index];

            return (
              <Animated.View
                key={option.role}
                style={{
                  opacity: anim.opacity,
                  transform: [
                    { translateY: anim.translateY },
                    { scale: anim.scale },
                  ],
                }}
              >
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => handleSelect(option.role)}
                  activeOpacity={0.8}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    padding: 20,
                    borderRadius: 20,
                    backgroundColor: isSelected
                      ? option.color + "10"
                      : colors.surface,
                    borderWidth: 2.5,
                    borderColor: isSelected ? option.color : "transparent",
                    gap: 16,
                    ...(isSelected
                      ? {
                          shadowColor: option.color,
                          shadowOffset: { width: 0, height: 4 },
                          shadowOpacity: 0.2,
                          shadowRadius: 12,
                          elevation: 6,
                        }
                      : shadows.card),
                  }}
                >
                  <View
                    style={{
                      width: 56,
                      height: 56,
                      borderRadius: 18,
                      backgroundColor: isSelected
                        ? option.color
                        : option.color + "15",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <option.icon
                      size={26}
                      color={isSelected ? colors.onStrong : option.color}
                      strokeWidth={2}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={{
                        fontSize: 18,
                        fontWeight: "700",
                        color: colors.text.primary,
                        marginBottom: 4,
                      }}
                    >
                      {option.title}
                    </Text>
                    <Text
                      style={{
                        fontSize: 13,
                        color: colors.text.secondary,
                        lineHeight: 18,
                      }}
                    >
                      {option.description}
                    </Text>
                  </View>
                  {isSelected && (
                    <View
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: 14,
                        backgroundColor: option.color,
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <ChevronRight size={16} color={colors.onStrong} strokeWidth={2.5} />
                    </View>
                  )}
                </TouchableOpacity>
              </Animated.View>
            );
          })}
        </View>

        {/* Continue */}
        <Animated.View style={{ opacity: buttonOpacity }}>
          <Button
            title={t("common.continue")}
            onPress={handleContinue}
            loading={loading}
            disabled={!selectedRole}
          />
        </Animated.View>
      </View>
    </SafeAreaView>
  );
}
