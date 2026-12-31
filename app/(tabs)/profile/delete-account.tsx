import React, { useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { useRouter } from "expo-router";
import { ArrowLeft, AlertTriangle, Trash2 } from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { useTranslation } from "react-i18next";
import { SafeAreaView } from "react-native-safe-area-context";
import { Card, Button, Input } from "../../../src/components/ui";
import { useToast } from "../../../src/components/ui/Toast";
import { useAuthStore } from "../../../src/stores/authStore";
import { supabase } from "../../../src/lib/supabase";
import { useTheme } from "../../../src/hooks/useTheme";

export default function DeleteAccountScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { t } = useTranslation();
  const { profile, signOut } = useAuthStore();
  const toast = useToast();

  const [confirmation, setConfirmation] = useState("");
  const [deleting, setDeleting] = useState(false);

  const canDelete = confirmation === "DELETE";

  const handleDelete = async () => {
    if (!canDelete || !profile) return;

    Alert.alert(
      t("profile.finalConfirmation"),
      t("profile.finalConfirmationBody"),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("profile.deleteForever"),
          style: "destructive",
          onPress: async () => {
            setDeleting(true);
            try {
              // Call the delete-user Edge Function. It:
              //   1. Removes all Storage files (avatars, documents, contracts)
              //   2. Deletes auth.users via admin API, which cascades to
              //      profiles and every child table (Apple compliance).
              const { error } = await supabase.functions.invoke("delete-user", {
                method: "POST",
              });

              if (error) throw error;

              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              toast.show(t("profile.accountDeleted"));
              // Session is already gone server-side; sign out clears local state.
              await signOut();
            } catch (err) {
              if (__DEV__) {
                // eslint-disable-next-line no-console
                console.error("Delete account error", err);
              }
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
              toast.show(t("profile.deleteAccountFailed"), "error");
            } finally {
              setDeleting(false);
            }
          },
        },
      ]
    );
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
            onPress={() => router.back()}>
            <ArrowLeft size={24} color={colors.text.primary} />
          </TouchableOpacity>
          <Text accessibilityRole="header" style={{ fontSize: 20, fontWeight: "700", color: colors.strong.danger }}>
            {t("profile.deleteAccountScreen")}
          </Text>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}
          keyboardShouldPersistTaps="handled"
        >
          {/* Warning banner */}
          <Card
            style={{
              marginBottom: 24,
              backgroundColor: colors.danger.DEFAULT + "08",
              borderWidth: 1.5,
              borderColor: colors.danger.DEFAULT + "30",
            }}
          >
            <View style={{ alignItems: "center", paddingVertical: 16, gap: 12 }}>
              <View
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: 32,
                  backgroundColor: colors.danger.DEFAULT + "15",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <AlertTriangle size={32} color={colors.strong.danger} />
              </View>
              <Text accessibilityRole="header"
                style={{
                  fontSize: 20,
                  fontWeight: "700",
                  color: colors.strong.danger,
                  textAlign: "center",
                }}
              >
                {t("profile.deleteIrreversible")}
              </Text>
              <Text
                style={{
                  fontSize: 14,
                  color: colors.text.secondary,
                  textAlign: "center",
                  lineHeight: 20,
                  paddingHorizontal: 8,
                }}
              >
                {t("profile.deleteDescription")}
              </Text>
            </View>
          </Card>

          {/* What gets deleted */}
          <Text
            style={{
              fontSize: 13,
              fontWeight: "600",
              color: colors.text.secondary,
              textTransform: "uppercase",
              letterSpacing: 0.8,
              marginBottom: 10,
              marginLeft: 4,
            }}
          >
            {t("profile.whatWillBeDeleted")}
          </Text>
          <Card style={{ marginBottom: 24 }}>
            {[
              t("profile.deleteItemProfile"),
              t("profile.deleteItemChildren"),
              t("profile.deleteItemGroups"),
              t("profile.deleteItemInvoices"),
              t("profile.deleteItemContracts"),
              t("profile.deleteItemNotifications"),
            ].map((item, i) => (
              <View
                key={i}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 10,
                  paddingVertical: 8,
                }}
              >
                <Trash2 size={14} color={colors.strong.danger} />
                <Text style={{ fontSize: 14, color: colors.text.primary }}>{item}</Text>
              </View>
            ))}
          </Card>

          {/* Confirmation input */}
          <Text
            style={{
              fontSize: 15,
              fontWeight: "600",
              color: colors.text.primary,
              marginBottom: 8,
            }}
          >
            {t("profile.typeDeleteToConfirm").split("<1>")[0]}
            <Text style={{ fontWeight: "800", color: colors.strong.danger }}>DELETE</Text>
            {t("profile.typeDeleteToConfirm").split("</1>")[1] ?? ""}
          </Text>
          <Input
            placeholder={t("profile.deletePlaceholder")}
            value={confirmation}
            onChangeText={setConfirmation}
            autoCapitalize="characters"
            containerStyle={{ marginBottom: 20 }}
            error={
              confirmation.length > 0 && !canDelete
                ? t("profile.typeDeleteError")
                : undefined
            }
            success={canDelete ? t("profile.readyToProceed") : undefined}
          />

          <Button
            title={t("profile.deleteConfirm")}
            onPress={handleDelete}
            loading={deleting}
            disabled={!canDelete}
            variant="danger"
            icon={<Trash2 size={18} color={colors.onStrong} />}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
