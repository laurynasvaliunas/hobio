import React from "react";
import { View, Text, ScrollView, TouchableOpacity } from "react-native";
import { useRouter } from "expo-router";
import { ArrowLeft, Check } from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { useTranslation } from "react-i18next";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "../../../src/hooks/useTheme";
import { useLanguageStore, type LanguageMode } from "../../../src/stores/languageStore";
import { Fonts } from "../../../src/constants/fonts";

export default function LanguageSettingsScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { colors, shadows } = useTheme();
  const mode = useLanguageStore((s) => s.mode);
  const setMode = useLanguageStore((s) => s.setMode);

  // Language names stay in their own language so they can always be found.
  const options: { mode: LanguageMode; label: string; subtitle?: string }[] = [
    { mode: "lt", label: "Lietuvių" },
    { mode: "en", label: "English" },
    { mode: "system", label: t("language.system"), subtitle: t("language.systemSub") },
  ];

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
          onPress={() => router.back()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          accessibilityRole="button"
          accessibilityLabel={t("common.back")}
        >
          <ArrowLeft size={24} color={colors.text.primary} />
        </TouchableOpacity>
        <Text
          accessibilityRole="header"
          style={{ fontSize: 20, fontFamily: Fonts.bold, color: colors.text.primary }}
        >
          {t("language.title")}
        </Text>
      </View>

      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40, gap: 12 }}>
        <Text
          style={{
            fontSize: 15,
            fontFamily: Fonts.regular,
            color: colors.text.secondary,
            lineHeight: 22,
            marginBottom: 8,
          }}
        >
          {t("language.description")}
        </Text>
        {options.map((option) => {
          const selected = option.mode === mode;
          return (
            <TouchableOpacity
              key={option.mode}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setMode(option.mode);
              }}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={
                option.subtitle ? `${option.label}, ${option.subtitle}` : option.label
              }
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                padding: 18,
                borderRadius: 24,
                borderWidth: 2,
                borderColor: selected ? colors.primary.DEFAULT : "transparent",
                backgroundColor: colors.surface,
                ...shadows.card,
              }}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 17, fontFamily: Fonts.semiBold, color: colors.text.primary }}>
                  {option.label}
                </Text>
                {option.subtitle && (
                  <Text
                    style={{
                      fontSize: 13,
                      fontFamily: Fonts.regular,
                      color: colors.text.secondary,
                      marginTop: 2,
                    }}
                  >
                    {option.subtitle}
                  </Text>
                )}
              </View>
              {selected && <Check size={20} color={colors.primary.DEFAULT} strokeWidth={3} />}
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}
