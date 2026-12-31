import React from "react";
import { useTranslation } from "react-i18next";
import { View, Text, TouchableOpacity } from "react-native";
import { useRouter } from "expo-router";
import { ArrowLeft, Heart } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "../../../src/hooks/useTheme";

export default function EmergencyContactScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={["top"]}>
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
          {t("profile.emergencyContact")}
        </Text>
      </View>

      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 40, gap: 16 }}>
        <View
          style={{
            width: 72,
            height: 72,
            borderRadius: 20,
            backgroundColor: colors.danger.DEFAULT + "15",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Heart size={36} color={colors.strong.danger} />
        </View>
        <Text accessibilityRole="header" style={{ fontSize: 20, fontWeight: "700", color: colors.text.primary, textAlign: "center" }}>
          {t("common.comingSoon")}
        </Text>
        <Text style={{ fontSize: 15, color: colors.text.secondary, textAlign: "center", lineHeight: 22 }}>
          {t("profile.emergencySoon")}
        </Text>
      </View>
    </SafeAreaView>
  );
}
