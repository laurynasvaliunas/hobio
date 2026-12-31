import React from "react";
import { useTranslation } from "react-i18next";
import { View, Text, ScrollView, TouchableOpacity, Alert } from "react-native";
import { useRouter } from "expo-router";
import { ArrowLeft, Baby, Plus, Trash2, ChevronRight, Calendar } from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { SafeAreaView } from "react-native-safe-area-context";
import { Card, Avatar, Badge, Button, EmptyState } from "../../../src/components/ui";
import { useToast } from "../../../src/components/ui/Toast";
import { useAuthStore } from "../../../src/stores/authStore";
import { useChildren } from "../../../src/hooks/useChildren";
import { useTheme } from "../../../src/hooks/useTheme";

export default function FamilySettingsScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const profile = useAuthStore((s) => s.profile);
  const toast = useToast();
  const { children, removeChild } = useChildren(profile?.id ?? "");

  const handleRemove = (childId: string, name: string) => {
    Alert.alert(
      t("profile.removeChild"),
      t("profile.removeChildBody", { name }),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("common.remove"),
          style: "destructive",
          onPress: async () => {
            try {
              await removeChild(childId);
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              toast.show(t("profile.childRemoved", { name }));
            } catch {
              toast.show(t("profile.childRemoveFailed"), "error");
            }
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={["top"]}>
      {/* Header */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingHorizontal: 20,
          paddingVertical: 14,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t("common.back")}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            onPress={() => router.back()}>
            <ArrowLeft size={24} color={colors.text.primary} />
          </TouchableOpacity>
          <Text accessibilityRole="header" style={{ fontSize: 20, fontWeight: "700", color: colors.text.primary }}>
            {t("profile.familyDependents")}
          </Text>
        </View>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t("groups.addChild")}
          onPress={() => router.push("/modals/add-child")}
          style={{
            width: 36,
            height: 36,
            borderRadius: 10,
            backgroundColor: colors.strong.primary,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Plus size={18} color={colors.onStrong} strokeWidth={2.5} />
        </TouchableOpacity>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}
      >
        {children.length === 0 ? (
          <View style={{ paddingTop: 40 }}>
            <EmptyState
              icon={<Baby size={48} color={colors.strong.accent} strokeWidth={1.5} />}
              title={t("profile.noChildren")}
              description={t("profile.noChildrenDesc")}
            />
            <Button
              title={t("profile.addFirstChild")}
              onPress={() => router.push("/modals/add-child")}
              style={{ marginTop: 20 }}
            />
          </View>
        ) : (
          <View style={{ gap: 12 }}>
            {children.map((child) => (
              <Card key={child.id}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
                  <Avatar name={child.full_name} imageUrl={child.avatar_url} size={52} />
                  <View style={{ flex: 1 }}>
                    <Text
                      style={{ fontSize: 17, fontWeight: "600", color: colors.text.primary }}
                    >
                      {child.full_name}
                    </Text>
                    <View
                      style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 }}
                    >
                      <Calendar size={12} color={colors.text.secondary} />
                      <Text style={{ fontSize: 13, color: colors.text.secondary }}>
                        {t("profile.born", { date: child.date_of_birth })}
                      </Text>
                    </View>
                    {child.medical_notes && (
                      <Text
                        style={{ fontSize: 12, color: colors.text.secondary, marginTop: 2 }}
                        numberOfLines={1}
                      >
                        {t("profile.notes", { notes: child.medical_notes })}
                      </Text>
                    )}
                  </View>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={`${t("common.remove")}: ${child.full_name}`}
                    onPress={() => handleRemove(child.id, child.full_name)}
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
                </View>
              </Card>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
