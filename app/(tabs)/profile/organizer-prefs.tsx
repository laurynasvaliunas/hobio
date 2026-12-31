import React from "react";
import { useTranslation } from "react-i18next";
import { View, Text, ScrollView, TouchableOpacity, Switch } from "react-native";
import { useRouter } from "expo-router";
import {
  ArrowLeft,
  Clock,
  MessageCircle,
  Mail,
  Smartphone,
  UserPlus,
  Check,
} from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { SafeAreaView } from "react-native-safe-area-context";
import { Card, Input } from "../../../src/components/ui";
import { useToast } from "../../../src/components/ui/Toast";
import { useAuthStore } from "../../../src/stores/authStore";
import { usePreferences } from "../../../src/hooks/usePreferences";
import type { ContactMethod } from "../../../src/types/database.types";
import { useTheme } from "../../../src/hooks/useTheme";

const CONTACT_METHODS: { value: ContactMethod; label: string; icon: React.ComponentType<{ size: number; color: string }> }[] = [
  { value: "in_app", label: "profile.inAppMessages", icon: MessageCircle },
  { value: "email", label: "common.email", icon: Mail },
  { value: "phone", label: "profile.phone", icon: Smartphone },
];

export default function OrganizerPrefsScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const profile = useAuthStore((s) => s.profile);
  const toast = useToast();
  const { organizerSettings, updateOrganizerSettings } = usePreferences(profile?.id ?? "");

  const handleContactMethod = async (method: ContactMethod) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      await updateOrganizerSettings({ contact_method: method });
      toast.show(t("profile.prefSaved"));
    } catch {
      toast.show(t("profile.saveFailed"), "error");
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
        <Text accessibilityRole="header" style={{ fontSize: 20, fontWeight: "700", color: colors.text.primary }}>
          {t("profile.organizerPrefs")}
        </Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}
      >
        {/* Business Hours */}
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
          {t("profile.businessHours")}
        </Text>
        <Card style={{ marginBottom: 20 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 14 }}>
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                backgroundColor: colors.primary.light + "15",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Clock size={20} color={colors.strong.primary} />
            </View>
            <Text style={{ fontSize: 15, color: colors.text.secondary, flex: 1 }}>
              {t("profile.businessHoursSub")}
            </Text>
          </View>
          <View style={{ flexDirection: "row", gap: 12 }}>
            <Input
              label={t("profile.start")}
              value={organizerSettings.business_hours_start}
              onChangeText={(v) => updateOrganizerSettings({ business_hours_start: v })}
              placeholder={t("profile.startPh")}
              containerStyle={{ flex: 1 }}
            />
            <Input
              label={t("profile.end")}
              value={organizerSettings.business_hours_end}
              onChangeText={(v) => updateOrganizerSettings({ business_hours_end: v })}
              placeholder={t("profile.endPh")}
              containerStyle={{ flex: 1 }}
            />
          </View>
        </Card>

        {/* Contact Method */}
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
          {t("profile.contactMethod")}
        </Text>
        <Card style={{ marginBottom: 20 }}>
          {CONTACT_METHODS.map((method, index) => {
            const isSelected = organizerSettings.contact_method === method.value;
            return (
              <React.Fragment key={method.value}>
                {index > 0 && (
                  <View style={{ height: 1, backgroundColor: colors.border, marginVertical: 2 }} />
                )}
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={() => handleContactMethod(method.value)}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    paddingVertical: 14,
                    gap: 14,
                  }}
                >
                  <View
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 10,
                      backgroundColor: isSelected
                        ? colors.primary.DEFAULT + "15"
                        : colors.border + "60",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <method.icon
                      size={18}
                      color={isSelected ? colors.strong.primary : colors.text.secondary}
                    />
                  </View>
                  <Text
                    style={{
                      flex: 1,
                      fontSize: 16,
                      fontWeight: "500",
                      color: colors.text.primary,
                    }}
                  >
                    {t(method.label)}
                  </Text>
                  {isSelected && (
                    <View
                      style={{
                        width: 22,
                        height: 22,
                        borderRadius: 11,
                        backgroundColor: colors.strong.primary,
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <Check size={13} color={colors.onStrong} strokeWidth={3} />
                    </View>
                  )}
                </TouchableOpacity>
              </React.Fragment>
            );
          })}
        </Card>

        {/* Auto-approve */}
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
          {t("profile.membership")}
        </Text>
        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                backgroundColor: colors.secondary.DEFAULT + "15",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <UserPlus size={20} color={colors.strong.secondary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 16, fontWeight: "500", color: colors.text.primary }}>
                {t("profile.autoApprove")}
              </Text>
              <Text style={{ fontSize: 13, color: colors.text.secondary, marginTop: 2 }}>
                {t("profile.autoApproveSub")}
              </Text>
            </View>
            <Switch
              accessibilityLabel={t("profile.autoApprove")}
              accessibilityHint={t("profile.autoApproveSub")}
              value={organizerSettings.auto_approve_members}
              onValueChange={(v) => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                updateOrganizerSettings({ auto_approve_members: v });
              }}
              trackColor={{ false: colors.border, true: colors.primary.DEFAULT + "60" }}
              thumbColor={organizerSettings.auto_approve_members ? colors.primary.DEFAULT : colors.surface}
            />
          </View>
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}
