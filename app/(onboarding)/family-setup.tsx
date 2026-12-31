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
import {
  Plus,
  Trash2,
  Calendar,
  ArrowRight,
  CheckCircle,
  FileText,
} from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { SafeAreaView } from "react-native-safe-area-context";
import { Card, Button, Input, Avatar, Badge, ProgressBar } from "../../src/components/ui";
import { useToast } from "../../src/components/ui/Toast";
import { useAuthStore } from "../../src/stores/authStore";
import { supabase } from "../../src/lib/supabase";
import { useTheme } from "../../src/hooks/useTheme";

interface ChildForm {
  id: string;
  fullName: string;
  dateOfBirth: string;
  medicalNotes: string;
}

function createEmptyChild(): ChildForm {
  return {
    id: Date.now().toString(),
    fullName: "",
    dateOfBirth: "",
    medicalNotes: "",
  };
}

export default function FamilySetupScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const profile = useAuthStore((s) => s.profile);
  const toast = useToast();

  const [children, setChildren] = useState<ChildForm[]>([createEmptyChild()]);
  const [saving, setSaving] = useState(false);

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

  const updateChild = (id: string, field: keyof ChildForm, value: string) => {
    setChildren((prev) =>
      prev.map((c) => (c.id === id ? { ...c, [field]: value } : c))
    );
  };

  const addChild = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setChildren((prev) => [...prev, createEmptyChild()]);
  };

  const removeChild = (id: string) => {
    if (children.length <= 1) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setChildren((prev) => prev.filter((c) => c.id !== id));
  };

  const handleSave = async () => {
    if (!profile) return;

    // Validate at least one child
    const validChildren = children.filter(
      (c) => c.fullName.trim() && c.dateOfBirth.trim()
    );

    if (validChildren.length === 0) {
      Alert.alert(t("onboarding.familyMissing"), t("onboarding.familyMissingBody"));
      return;
    }

    // Validate date format
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    for (const child of validChildren) {
      if (!dateRegex.test(child.dateOfBirth)) {
        Alert.alert(t("onboarding.invalidDateTitle"), t("onboarding.invalidDateBody", { name: child.fullName }));
        return;
      }
    }

    setSaving(true);
    try {
      const records = validChildren.map((c) => ({
        parent_id: profile.id,
        full_name: c.fullName.trim(),
        date_of_birth: c.dateOfBirth.trim(),
        medical_notes: c.medicalNotes.trim() || null,
      }));

      const { error } = await supabase.from("children").insert(records);
      if (error) throw error;

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast.show(
        t("onboarding.childrenAdded", { count: validChildren.length })
      );
      router.replace("/(tabs)/home");
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : t("profile.saveFailed");
      Alert.alert(t("common.error"), msg);
    } finally {
      setSaving(false);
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
          contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 40 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Progress bar */}
          <View style={{ marginBottom: 16, paddingTop: 16 }}>
            <ProgressBar steps={2} currentStep={1} />
          </View>

          {/* Header */}
          <Animated.View style={{ opacity: headerOpacity, marginBottom: 28 }}>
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
              {t("onboarding.familyTitle")}
            </Text>
            <Text
              style={{
                fontSize: 15,
                color: colors.text.secondary,
                lineHeight: 22,
              }}
            >
              {t("onboarding.familySubtitle")}
            </Text>
          </Animated.View>

          {/* Children forms */}
          <Animated.View style={{ opacity: formOpacity, gap: 16 }}>
            {children.map((child, index) => (
              <Card key={child.id} style={{ position: "relative" }}>
                <View style={{ gap: 14 }}>
                  {/* Child header */}
                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <View
                        style={{
                          width: 28,
                          height: 28,
                          borderRadius: 8,
                          backgroundColor: colors.primary.light + "20",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 14,
                            fontWeight: "700",
                            color: colors.strong.primary,
                          }}
                        >
                          {index + 1}
                        </Text>
                      </View>
                      <Text
                        style={{
                          fontSize: 16,
                          fontWeight: "700",
                          color: colors.text.primary,
                        }}
                      >
                        {child.fullName.trim() || t("onboarding.childN", { number: index + 1 })}
                      </Text>
                    </View>
                    {children.length > 1 && (
                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={t("onboarding.removeChildN", { number: index + 1 })}
                        onPress={() => removeChild(child.id)}
                        style={{
                          width: 32,
                          height: 32,
                          borderRadius: 8,
                          backgroundColor: colors.danger.DEFAULT + "15",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Trash2 size={16} color={colors.strong.danger} />
                      </TouchableOpacity>
                    )}
                  </View>

                  <Input
                    label={t("onboarding.childFullName")}
                    placeholder={t("onboarding.childNamePh")}
                    value={child.fullName}
                    onChangeText={(text) => updateChild(child.id, "fullName", text)}
                    autoCapitalize="words"
                  />
                  <Input
                    label={t("onboarding.dob")}
                    placeholder={t("onboarding.dobPh")}
                    value={child.dateOfBirth}
                    onChangeText={(text) => updateChild(child.id, "dateOfBirth", text)}
                    keyboardType="numbers-and-punctuation"
                    icon={<Calendar size={18} color={colors.text.secondary} />}
                  />
                  <Input
                    label={t("onboarding.medicalNotes")}
                    placeholder={t("onboarding.medicalNotesPh")}
                    value={child.medicalNotes}
                    onChangeText={(text) => updateChild(child.id, "medicalNotes", text)}
                    autoCapitalize="sentences"
                    multiline
                    numberOfLines={2}
                    icon={<FileText size={18} color={colors.text.secondary} />}
                  />
                </View>
              </Card>
            ))}

            {/* Add another */}
            <TouchableOpacity
              accessibilityRole="button"
              onPress={addChild}
              activeOpacity={0.7}
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                paddingVertical: 16,
                borderRadius: 16,
                borderWidth: 2,
                borderColor: colors.primary.DEFAULT + "40",
                borderStyle: "dashed",
                backgroundColor: colors.primary.light + "08",
              }}
            >
              <Plus size={18} color={colors.strong.primary} strokeWidth={2.5} />
              <Text
                style={{
                  fontSize: 15,
                  fontWeight: "700",
                  color: colors.strong.primary,
                }}
              >
                {t("onboarding.addAnotherChild")}
              </Text>
            </TouchableOpacity>

            {/* Buttons */}
            <View style={{ gap: 10, marginTop: 8 }}>
              <Button
                title={t("onboarding.saveContinueDashboard")}
                onPress={handleSave}
                loading={saving}
                icon={<ArrowRight size={18} color={colors.onStrong} />}
              />
              <Button
                title={t("common.skipForNow")}
                onPress={() => router.replace("/(tabs)/home")}
                variant="ghost"
              />
            </View>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
