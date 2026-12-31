import React, { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  Alert,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { useRouter } from "expo-router";
import { ArrowLeft, Camera, Save, Lock } from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { useTranslation } from "react-i18next";
import { SafeAreaView } from "react-native-safe-area-context";
import { Card, Button, Input, Avatar } from "../../../src/components/ui";
import { useToast } from "../../../src/components/ui/Toast";
import { useAuthStore } from "../../../src/stores/authStore";
import { supabase } from "../../../src/lib/supabase";
import { useAvatarUpload } from "../../../src/hooks/useAvatarUpload";
import { useTheme } from "../../../src/hooks/useTheme";

export default function AccountSettingsScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { t } = useTranslation();
  const { profile, setProfile } = useAuthStore();
  const toast = useToast();
  const { pickAndUpload: handlePickAvatar, uploading: uploadingAvatar } = useAvatarUpload();

  const [fullName, setFullName] = useState(profile?.full_name ?? "");
  const [phone, setPhone] = useState(profile?.phone ?? "");
  const [saving, setSaving] = useState(false);

  // Change password state
  const [showPassword, setShowPassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNew, setConfirmNew] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);

  const isDirty =
    fullName !== (profile?.full_name ?? "") || phone !== (profile?.phone ?? "");

  const handleSaveProfile = async () => {
    if (!profile || !fullName.trim()) {
      toast.show(t("profile.nameEmpty"), "warning");
      return;
    }
    setSaving(true);
    try {
      const updates = {
        full_name: fullName.trim(),
        phone: phone.trim() || null,
      };
      const { error } = await supabase
        .from("profiles")
        .update(updates)
        .eq("id", profile.id);
      if (error) throw error;

      setProfile({ ...profile, ...updates });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast.show(t("profile.profileSaved"));
    } catch {
      toast.show(t("profile.saveFailed"), "error");
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async () => {
    if (!newPassword || newPassword.length < 6) {
      toast.show(t("profile.passwordMin"), "warning");
      return;
    }
    if (newPassword !== confirmNew) {
      toast.show(t("profile.passwordsMismatch"), "warning");
      return;
    }
    setChangingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast.show(t("profile.passwordChanged"));
      setShowPassword(false);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmNew("");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : t("profile.passwordChangeFailed");
      toast.show(msg, "error");
    } finally {
      setChangingPassword(false);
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
            onPress={() => {
              if (isDirty) {
                Alert.alert(t("profile.unsavedTitle"), t("profile.unsavedBody"), [
                  { text: t("common.keepEditing"), style: "cancel" },
                  { text: t("profile.discard"), style: "destructive", onPress: () => router.back() },
                ]);
              } else {
                router.back();
              }
            }}
          >
            <ArrowLeft size={24} color={colors.text.primary} />
          </TouchableOpacity>
          <Text accessibilityRole="header" style={{ fontSize: 20, fontWeight: "700", color: colors.text.primary }}>
            {t("profile.accountScreen")}
          </Text>
        </View>

        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Avatar */}
          <Card style={{ alignItems: "center", paddingVertical: 24, marginBottom: 20 }}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={t("profile.tapChangePhoto")}
              onPress={handlePickAvatar} disabled={uploadingAvatar}>
              <View style={{ position: "relative" }}>
                <Avatar
                  name={profile?.full_name ?? "U"}
                  imageUrl={profile?.avatar_url}
                  size={96}
                />
                <View
                  style={{
                    position: "absolute",
                    bottom: 0,
                    right: 0,
                    width: 32,
                    height: 32,
                    borderRadius: 16,
                    backgroundColor: colors.strong.primary,
                    alignItems: "center",
                    justifyContent: "center",
                    borderWidth: 2,
                    borderColor: colors.surface,
                  }}
                >
                  <Camera size={16} color={colors.onStrong} />
                </View>
              </View>
            </TouchableOpacity>
            <Text
              style={{
                fontSize: 13,
                color: colors.text.secondary,
                marginTop: 10,
              }}
            >
              {uploadingAvatar ? t("profile.uploadingPhoto") : t("profile.tapChangePhoto")}
            </Text>
          </Card>

          {/* Profile fields */}
          <Input
            label={t("profile.fullNameLabel")}
            placeholder={t("profile.yourNamePh")}
            value={fullName}
            onChangeText={setFullName}
            autoCapitalize="words"
            containerStyle={{ marginBottom: 14 }}
          />
          <Input
            label={t("profile.emailLabel")}
            value={profile?.email ?? ""}
            editable={false}
            hint={t("profile.emailHint")}
            containerStyle={{ marginBottom: 14 }}
          />
          <Input
            label={t("profile.phone")}
            placeholder={t("profile.phonePh")}
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            containerStyle={{ marginBottom: 20 }}
          />

          <Button
            title={t("profile.saveChanges")}
            onPress={handleSaveProfile}
            loading={saving}
            disabled={!isDirty}
            icon={<Save size={18} color={colors.onStrong} />}
          />

          {/* Change Password */}
          <View style={{ marginTop: 28 }}>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => setShowPassword(!showPassword)}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
                marginBottom: 14,
              }}
            >
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 10,
                  backgroundColor: colors.warning.DEFAULT + "20",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Lock size={18} color={colors.strong.warning} />
              </View>
              <Text style={{ fontSize: 16, fontWeight: "600", color: colors.text.primary, flex: 1 }}>
                {t("profile.changePassword")}
              </Text>
              <Text style={{ fontSize: 13, color: colors.strong.primary, fontWeight: "600" }}>
                {showPassword ? t("profile.hide") : t("profile.show")}
              </Text>
            </TouchableOpacity>

            {showPassword && (
              <Card>
                <View style={{ gap: 14 }}>
                  <Input
                    label={t("profile.newPassword")}
                    placeholder={t("profile.passwordMinPh")}
                    value={newPassword}
                    onChangeText={setNewPassword}
                    secureTextEntry
                  />
                  <Input
                    label={t("profile.confirmNewPassword")}
                    placeholder={t("profile.repeatNewPassword")}
                    value={confirmNew}
                    onChangeText={setConfirmNew}
                    secureTextEntry
                  />
                  <Button
                    title={t("profile.updatePassword")}
                    onPress={handleChangePassword}
                    loading={changingPassword}
                    variant="secondary"
                    size="sm"
                  />
                </View>
              </Card>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
