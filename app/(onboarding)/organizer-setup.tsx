import React, { useState, useRef, useEffect } from "react";
import { useTranslation } from "react-i18next";
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  Alert,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Animated,
} from "react-native";
import { useRouter } from "expo-router";
import { ArrowLeft, ArrowRight, Sparkles } from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Input, Card, ProgressBar } from "../../src/components/ui";
import { useToast } from "../../src/components/ui/Toast";
import { SPORT_CATEGORIES } from "../../src/constants/categories";
import { useAuthStore } from "../../src/stores/authStore";
import { useGroupStore } from "../../src/stores/groupStore";
import { useTheme } from "../../src/hooks/useTheme";

export default function OrganizerSetupScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const profile = useAuthStore((s) => s.profile);
  const createOrganization = useGroupStore((s) => s.createOrganization);
  const toast = useToast();

  const [orgName, setOrgName] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Animation
  const headerOpacity = useRef(new Animated.Value(0)).current;
  const formOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.timing(headerOpacity, {
        toValue: 1,
        duration: 400,
        useNativeDriver: true,
      }),
      Animated.timing(formOpacity, {
        toValue: 1,
        duration: 400,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  const handleCategorySelect = (key: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedCategory(key);
  };

  const handleCreate = async () => {
    if (!orgName.trim()) {
      Alert.alert(t("common.error"), t("onboarding.orgNameRequired"));
      return;
    }
    if (!selectedCategory) {
      Alert.alert(t("common.error"), t("onboarding.sportRequired"));
      return;
    }
    if (!profile) return;

    setLoading(true);
    try {
      await createOrganization({
        owner_id: profile.id,
        name: orgName.trim(),
        sport_category: selectedCategory,
        description: null,
        logo_url: null,
        website: null,
        phone: null,
      });

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast.show(t("onboarding.orgCreated"));
      router.replace("/(tabs)/home");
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
      edges={["top"]}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            paddingHorizontal: 24,
            paddingVertical: 20,
          }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Progress bar */}
          <View style={{ marginBottom: 16 }}>
            <ProgressBar steps={2} currentStep={1} />
          </View>

          {/* Back */}
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t("common.back")}
            onPress={() => router.back()}
            style={{ marginBottom: 24 }}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <ArrowLeft size={24} color={colors.text.primary} />
          </TouchableOpacity>

          {/* Header */}
          <Animated.View style={{ opacity: headerOpacity, marginBottom: 32 }}>
            <Image
              source={require("../../assets/hobio-brand-logo.png")}
              style={{ width: 140, height: 56, marginBottom: 16 }}
              resizeMode="contain"
            />
            <Text accessibilityRole="header"
              style={{
                fontSize: 28,
                fontWeight: "800",
                color: colors.text.primary,
                marginBottom: 8,
                letterSpacing: -0.5,
              }}
            >
              {t("onboarding.orgTitle")}
            </Text>
            <Text
              style={{
                fontSize: 15,
                color: colors.text.secondary,
                lineHeight: 22,
              }}
            >
              {t("onboarding.orgSubtitle")}
            </Text>
          </Animated.View>

          {/* Form */}
          <Animated.View style={{ opacity: formOpacity }}>
            <Input
              label={t("onboarding.orgName")}
              placeholder={t("onboarding.orgNamePh")}
              value={orgName}
              onChangeText={setOrgName}
              autoCapitalize="words"
              success={orgName.trim().length >= 2 ? t("onboarding.orgNameSuccess") : undefined}
              containerStyle={{ marginBottom: 24 }}
            />

            {/* Category selector */}
            <Text
              style={{
                fontSize: 14,
                fontWeight: "600",
                color: colors.text.primary,
                marginBottom: 12,
                marginLeft: 4,
              }}
            >
              {t("onboarding.sportLabel")}
            </Text>
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                gap: 10,
                marginBottom: 40,
              }}
            >
              {SPORT_CATEGORIES.map((cat) => {
                const isSelected = selectedCategory === cat.key;
                return (
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    key={cat.key}
                    onPress={() => handleCategorySelect(cat.key)}
                    activeOpacity={0.7}
                    style={{
                      paddingHorizontal: 16,
                      paddingVertical: 10,
                      borderRadius: 20,
                      backgroundColor: isSelected
                        ? colors.strong.primary
                        : colors.surface,
                      borderWidth: 1.5,
                      borderColor: isSelected
                        ? colors.primary.DEFAULT
                        : colors.border,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 14,
                        fontWeight: "600",
                        color: isSelected ? colors.onStrong : colors.text.primary,
                      }}
                    >
                      {t(`sports.${cat.key}`)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Create */}
            <Button
              title={t("onboarding.createOrg")}
              onPress={handleCreate}
              loading={loading}
              icon={<ArrowRight size={18} color={colors.onStrong} />}
            />
            <Button
              title={t("common.skipForNow")}
              onPress={() => router.replace("/(tabs)/home")}
              variant="ghost"
              style={{ marginTop: 8 }}
            />
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
