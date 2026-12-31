import React from "react";
import { useTranslation } from "react-i18next";
import { View, Text, ScrollView, TouchableOpacity } from "react-native";
import { useRouter } from "expo-router";
import {
  ArrowLeft,
  User,
  Bell,
  Shield,
  Palette,
  Languages,
  Baby,
  Building2,
  Download,
  Trash2,
  RefreshCw,
  ChevronRight,
} from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Card } from "../../../src/components/ui";
import { useAuthStore } from "../../../src/stores/authStore";
import { useTheme } from "../../../src/hooks/useTheme";

interface SettingsItemProps {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  onPress: () => void;
  danger?: boolean;
  iconBg?: string;
}

function SettingsItem({ icon, title, subtitle, onPress, danger, iconBg }: SettingsItemProps) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity
      accessibilityRole="button"
      onPress={onPress}
      activeOpacity={0.6}
      style={{
        flexDirection: "row",
        alignItems: "center",
        paddingVertical: 14,
        gap: 14,
      }}
    >
      <View
        style={{
          width: 42,
          height: 42,
          borderRadius: 12,
          backgroundColor: iconBg ?? (danger ? colors.danger.DEFAULT + "15" : colors.primary.light + "15"),
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {icon}
      </View>
      <View style={{ flex: 1 }}>
        <Text
          style={{
            fontSize: 16,
            fontWeight: "600",
            color: danger ? colors.strong.danger : colors.text.primary,
          }}
        >
          {title}
        </Text>
        <Text style={{ fontSize: 13, color: colors.text.secondary, marginTop: 2 }}>
          {subtitle}
        </Text>
      </View>
      <ChevronRight size={18} color={colors.text.secondary} />
    </TouchableOpacity>
  );
}

export default function SettingsScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { t } = useTranslation();
  const profile = useAuthStore((s) => s.profile);
  const isOrganizer = profile?.role === "organizer";
  const isParent = profile?.role === "parent";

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
        <Text accessibilityRole="header" style={{ fontSize: 22, fontWeight: "700", color: colors.text.primary }}>
          {t("common.settings")}
        </Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}
      >
        {/* Identity Section */}
        <Text
          style={{
            fontSize: 13,
            fontWeight: "600",
            color: colors.text.secondary,
            textTransform: "uppercase",
            letterSpacing: 0.8,
            marginBottom: 8,
            marginTop: 4,
            marginLeft: 4,
          }}
        >
          {t("settings.sections.identity")}
        </Text>
        <Card style={{ marginBottom: 20 }}>
          <SettingsItem
            icon={<User size={20} color={colors.strong.primary} />}
            title={t("profile.account")}
            subtitle={t("profile.accountSubtitle")}
            onPress={() => router.push("/(tabs)/profile/account" as never)}
          />
          {(isParent) && (
            <SettingsItem
              icon={<Baby size={20} color={colors.strong.accent} />}
              iconBg={colors.accent.DEFAULT + "15"}
              title={t("profile.familyDependents")}
              subtitle={t("profile.familyDependentsSubtitle")}
              onPress={() => router.push("/(tabs)/profile/family" as never)}
            />
          )}
          {isOrganizer && (
            <SettingsItem
              icon={<Building2 size={20} color={colors.strong.secondary} />}
              iconBg={colors.secondary.DEFAULT + "15"}
              title={t("profile.organizerPrefs")}
              subtitle={t("profile.organizerPrefsSubtitle")}
              onPress={() => router.push("/(tabs)/profile/organizer-prefs" as never)}
            />
          )}
        </Card>

        {/* Alerts Section */}
        <Text
          style={{
            fontSize: 13,
            fontWeight: "600",
            color: colors.text.secondary,
            textTransform: "uppercase",
            letterSpacing: 0.8,
            marginBottom: 8,
            marginLeft: 4,
          }}
        >
          {t("settings.sections.alerts")}
        </Text>
        <Card style={{ marginBottom: 20 }}>
          <SettingsItem
            icon={<Bell size={20} color={colors.strong.warning} />}
            iconBg={colors.warning.DEFAULT + "20"}
            title={t("profile.notifications")}
            subtitle={t("profile.notificationsSubtitle")}
            onPress={() => router.push("/(tabs)/profile/notifications" as never)}
          />
        </Card>

        {/* Security Section */}
        <Text
          style={{
            fontSize: 13,
            fontWeight: "600",
            color: colors.text.secondary,
            textTransform: "uppercase",
            letterSpacing: 0.8,
            marginBottom: 8,
            marginLeft: 4,
          }}
        >
          {t("settings.sections.security")}
        </Text>
        <Card style={{ marginBottom: 20 }}>
          <SettingsItem
            icon={<Shield size={20} color={colors.strong.primary} />}
            title={t("profile.security")}
            subtitle={t("profile.securitySubtitle")}
            onPress={() => router.push("/(tabs)/profile/security" as never)}
          />
          <SettingsItem
            icon={<Palette size={20} color={colors.strong.accent} />}
            iconBg={colors.accent.DEFAULT + "15"}
            title={t("profile.appearance")}
            subtitle={t("profile.appearanceSubtitle")}
            onPress={() => router.push("/(tabs)/profile/appearance" as never)}
          />
          <SettingsItem
            icon={<Languages size={20} color={colors.strong.secondary} />}
            iconBg={colors.secondary.DEFAULT + "15"}
            title={t("language.title")}
            subtitle={t("language.description")}
            onPress={() => router.push("/(tabs)/profile/language" as never)}
          />
        </Card>

        {/* Role switcher */}
        {(isOrganizer || isParent) && (
          <>
            <Text
              style={{
                fontSize: 13,
                fontWeight: "600",
                color: colors.text.secondary,
                textTransform: "uppercase",
                letterSpacing: 0.8,
                marginBottom: 8,
                marginLeft: 4,
              }}
            >
              {t("settings.sections.workspace")}
            </Text>
            <Card style={{ marginBottom: 20 }}>
              <SettingsItem
                icon={<RefreshCw size={20} color={colors.strong.secondary} />}
                iconBg={colors.secondary.DEFAULT + "15"}
                title={t("profile.switchWorkspaceSettings")}
                subtitle={t("profile.switchWorkspaceSettingsSubtitle")}
                onPress={() => router.push("/(tabs)/profile/switch-role" as never)}
              />
            </Card>
          </>
        )}

        {/* Data & Privacy Section */}
        <Text
          style={{
            fontSize: 13,
            fontWeight: "600",
            color: colors.text.secondary,
            textTransform: "uppercase",
            letterSpacing: 0.8,
            marginBottom: 8,
            marginLeft: 4,
          }}
        >
          {t("settings.sections.dataPrivacy")}
        </Text>
        <Card>
          <SettingsItem
            icon={<Download size={20} color={colors.strong.primary} />}
            title={t("profile.downloadData")}
            subtitle={t("profile.downloadDataSubtitle")}
            onPress={() => router.push("/(tabs)/profile/data-export" as never)}
          />
          <SettingsItem
            icon={<Trash2 size={20} color={colors.strong.danger} />}
            title={t("profile.deleteAccount")}
            subtitle={t("profile.deleteAccountSubtitle")}
            onPress={() => router.push("/(tabs)/profile/delete-account" as never)}
            danger
          />
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}
