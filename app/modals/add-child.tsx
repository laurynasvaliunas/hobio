import React, { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Alert,
} from "react-native";
import { useRouter } from "expo-router";
import { X, Baby, Save } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { Card, Button, Input, BirthDatePicker } from "../../src/components/ui";
import { useToast } from "../../src/components/ui/Toast";
import { useTheme } from "../../src/hooks/useTheme";
import { Fonts } from "../../src/constants/fonts";
import { useAuthStore } from "../../src/stores/authStore";
import { useChildren } from "../../src/hooks/useChildren";
import { getChildSchema } from "../../src/lib/validations";
import { useTranslation } from "react-i18next";

export default function AddChildModal() {
  const { t } = useTranslation();
  const router = useRouter();
  const profile = useAuthStore((s) => s.profile);
  const toast = useToast();
  const { colors } = useTheme();
  const { addChild } = useChildren(profile?.id ?? "");

  const [fullName, setFullName] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [medicalNotes, setMedicalNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    // Validate
    const result = getChildSchema().safeParse({
      fullName: fullName.trim(),
      dateOfBirth: dateOfBirth.trim(),
      medicalNotes: medicalNotes.trim() || undefined,
    });

    if (!result.success) {
      Alert.alert(t("common.validationError"), result.error.issues[0]?.message ?? t("common.checkInput"));
      return;
    }

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setSaving(true);
    try {
      await addChild({
        full_name: fullName.trim(),
        date_of_birth: dateOfBirth.trim(),
        medical_notes: medicalNotes.trim() || undefined,
      });

      toast.show(t("groups.addedChild", { name: fullName }));
      router.dismiss();
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : t("groups.addChildFailed");
      Alert.alert(t("common.error"), msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={["top"]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        {/* Header */}
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
            paddingHorizontal: 20,
            paddingVertical: 14,
          }}
        >
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t("common.close")}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            onPress={() => router.dismiss()}>
            <X size={24} color={colors.text.primary} />
          </TouchableOpacity>
          <Text accessibilityRole="header" style={{ fontSize: 18, fontFamily: Fonts.bold, color: colors.text.primary }}>
            {t("groups.addChildModalTitle")}
          </Text>
          <View style={{ width: 24 }} />
        </View>

        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}
          keyboardShouldPersistTaps="handled"
        >
          <View style={{ alignItems: "center", marginVertical: 16 }}>
            <View
              style={{
                width: 64,
                height: 64,
                borderRadius: 18,
                backgroundColor: colors.accent.DEFAULT + "20",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Baby size={32} color={colors.strong.accent} />
            </View>
          </View>

          <Input
            label={t("groups.addChildFullName")}
            placeholder={t("groups.addChildNamePh")}
            value={fullName}
            onChangeText={setFullName}
            autoCapitalize="words"
            containerStyle={{ marginBottom: 16 }}
          />

          {/* Native Date Picker — defaults to ~7 years ago */}
          <View style={{ marginBottom: 16 }}>
            <BirthDatePicker
              value={dateOfBirth}
              onChange={setDateOfBirth}
              label={t("groups.addChildDob")}
              placeholder={t("groups.tapSelectDate")}
            />
          </View>

          <Input
            label={t("groups.medicalNotes")}
            placeholder={t("groups.medicalNotesPh")}
            value={medicalNotes}
            onChangeText={setMedicalNotes}
            autoCapitalize="sentences"
            multiline
            numberOfLines={3}
            containerStyle={{ marginBottom: 24 }}
          />

          <Button
            title={t("groups.addChild")}
            onPress={handleSave}
            loading={saving}
            disabled={!fullName.trim() || !dateOfBirth.trim()}
            icon={<Save size={18} color={colors.onStrong} />}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
