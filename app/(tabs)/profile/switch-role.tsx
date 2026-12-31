import React, { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { View, Text, ScrollView, TouchableOpacity } from "react-native";
import { useRouter } from "expo-router";
import {
  ArrowLeft,
  Briefcase,
  User,
  Check,
  RefreshCw,
} from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { SafeAreaView } from "react-native-safe-area-context";
import { Card } from "../../../src/components/ui";
import { useToast } from "../../../src/components/ui/Toast";
import type { ThemeColors } from "../../../src/constants/colors";
import { useAuthStore } from "../../../src/stores/authStore";
import { usePreferences } from "../../../src/hooks/usePreferences";
import { useTheme } from "../../../src/hooks/useTheme";

interface WorkspaceOption {
  role: string;
  icon: React.ComponentType<{ size: number; color: string; strokeWidth?: number }>;
  title: string;
  description: string;
  color: string;
  features: string;
}

const makeWorkspaces = (colors: ThemeColors): WorkspaceOption[] => ([
  {
    role: "organizer",
    icon: Briefcase,
    title: "profile.coachTools",
    description: "profile.coachToolsDesc",
    color: colors.strong.primary,
    features: "profile.coachFeatures",
  },
  {
    role: "participant",
    icon: User,
    title: "profile.participantTools",
    description: "profile.participantToolsDesc",
    color: colors.strong.secondary,
    features: "profile.participantFeatures",
  },
]);

export default function SwitchRoleScreen() {
  const { colors } = useTheme();
  const WORKSPACES = useMemo(() => makeWorkspaces(colors), [colors]);
  const { t } = useTranslation();
  const router = useRouter();
  const { profile } = useAuthStore();
  const toast = useToast();
  const { activeRole, updateActiveRole } = usePreferences(profile?.id ?? "");

  const currentActive = activeRole ?? profile?.role ?? "participant";

  const handleSwitch = async (role: string) => {
    if (role === currentActive) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    try {
      await updateActiveRole(role);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast.show(t(role === "organizer" ? "profile.switchedCoach" : "profile.switchedParticipant"));
    } catch {
      toast.show(t("profile.switchFailed"), "error");
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={["top"]}>
      {/* Header */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: 20,
          paddingVertical: 14,
          gap: 14,
        }}
      >
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t("common.back")}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          onPress={() => router.back()}>
          <ArrowLeft size={24} color={colors.text.primary} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header" style={{ fontSize: 20, fontWeight: "700", color: colors.text.primary }}>
            {t("profile.switchWorkspace")}
          </Text>
        </View>
        <RefreshCw size={20} color={colors.text.secondary} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}
      >
        <Text
          style={{
            fontSize: 15,
            color: colors.text.secondary,
            lineHeight: 22,
            marginBottom: 24,
          }}
        >
          {t("profile.switchIntro")}
        </Text>

        <View style={{ gap: 14 }}>
          {WORKSPACES.map((ws) => {
            const isActive = currentActive === ws.role;
            return (
              <TouchableOpacity
                accessibilityRole="button"
                key={ws.role}
                onPress={() => handleSwitch(ws.role)}
                activeOpacity={0.8}
              >
                <Card
                  style={{
                    borderWidth: 2.5,
                    borderColor: isActive ? ws.color : "transparent",
                    ...(isActive
                      ? {
                          shadowColor: ws.color,
                          shadowOffset: { width: 0, height: 4 },
                          shadowOpacity: 0.15,
                          shadowRadius: 12,
                          elevation: 5,
                        }
                      : {}),
                  }}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 14, marginBottom: 14 }}>
                    <View
                      style={{
                        width: 52,
                        height: 52,
                        borderRadius: 16,
                        backgroundColor: isActive ? ws.color : ws.color + "15",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <ws.icon
                        size={24}
                        color={isActive ? colors.onStrong : ws.color}
                        strokeWidth={2}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text accessibilityRole="header"
                        style={{ fontSize: 18, fontWeight: "700", color: colors.text.primary }}
                      >
                        {t(ws.title)}
                      </Text>
                      <Text style={{ fontSize: 13, color: colors.text.secondary, marginTop: 2 }}>
                        {t(ws.description)}
                      </Text>
                    </View>
                    {isActive && (
                      <View
                        style={{
                          width: 28,
                          height: 28,
                          borderRadius: 14,
                          backgroundColor: ws.color,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Check size={16} color={colors.onStrong} strokeWidth={3} />
                      </View>
                    )}
                  </View>

                  {/* Feature tags */}
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                    {(t(ws.features, { returnObjects: true }) as string[]).map((feat) => (
                      <View
                        key={feat}
                        style={{
                          paddingHorizontal: 10,
                          paddingVertical: 4,
                          borderRadius: 8,
                          backgroundColor: isActive ? ws.color + "15" : colors.border + "60",
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: "600",
                            color: isActive ? ws.color : colors.text.secondary,
                          }}
                        >
                          {feat}
                        </Text>
                      </View>
                    ))}
                  </View>
                </Card>
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
