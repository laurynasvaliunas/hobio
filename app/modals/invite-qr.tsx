import React, { useState } from "react";
import { View, Text, TouchableOpacity, Share, Alert, ActivityIndicator } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { X, Share2, Copy, RefreshCw } from "lucide-react-native";
import * as Clipboard from "expo-clipboard";
import QRCode from "react-native-qrcode-svg";
import { useTranslation } from "react-i18next";
import { Card } from "../../src/components/ui";
import { supabase } from "../../src/lib/supabase";
import { createLogger } from "../../src/lib/logger";
import { useTheme } from "../../src/hooks/useTheme";

const log = createLogger("InviteQR");

type InviteType = "participant" | "parent_with_child" | "assistant";

export default function InviteQrModal() {
  const { colors } = useTheme();
  const router = useRouter();
  const { t } = useTranslation();
  const { code, name, groupId } = useLocalSearchParams<{
    code?: string;
    name?: string;
    groupId?: string;
  }>();

  // Default (legacy) code that's always available — the one stored on
  // groups.invite_code. Organizers can also generate role-specific codes
  // via the segmented control below.
  const [activeType, setActiveType] = useState<InviteType>("participant");
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);

  const defaultCode = (code ?? "").toUpperCase();
  // Show the freshly-generated code if the organizer made one; otherwise
  // fall back to the legacy default code.
  const inviteCode = generatedCode ?? defaultCode;
  const deepLink = `hobio://join/${inviteCode}`;

  const handleGenerate = async (type: InviteType) => {
    if (!groupId) {
      Alert.alert(t("common.error"), t("groups.missingContext"));
      return;
    }
    setGenerating(true);
    setActiveType(type);
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase as any).rpc("create_invite_code", {
        p_group_id: groupId,
        p_invite_type: type,
        p_expires_at: null,
        p_max_uses: null,
      });
      if (error) throw error;
      setGeneratedCode((data as { code: string }).code);
    } catch (err) {
      log.error("generate_failed", { name: (err as Error)?.name });
      Alert.alert(t("common.error"), (err as Error)?.message ?? t("groups.codeFailed"));
    } finally {
      setGenerating(false);
    }
  };

  const handleShare = async () => {
    if (!inviteCode) return;
    try {
      await Share.share({
        message: t("groups.inviteQrDesc", { name: name ?? "Hobio" }) + "\n" + deepLink,
      });
    } catch {
      /* user cancelled */
    }
  };

  const handleCopy = async () => {
    try {
      await Clipboard.setStringAsync(inviteCode);
      Alert.alert(t("common.copy"), t("common.copiedToClipboard"));
    } catch {
      /* ignore */
    }
  };

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: colors.background }}
      edges={["top"]}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingHorizontal: 20,
          paddingVertical: 14,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
        }}
      >
        <View style={{ width: 24 }} />
        <Text accessibilityRole="header"
          style={{ fontSize: 18, fontWeight: "700", color: colors.text.primary }}
        >
          {t("groups.inviteQrTitle")}
        </Text>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t("common.close")}
          onPress={() => router.back()}
        >
          <X size={24} color={colors.text.primary} />
        </TouchableOpacity>
      </View>

      <View
        style={{
          flex: 1,
          padding: 20,
          alignItems: "center",
          justifyContent: "flex-start",
          gap: 18,
        }}
      >
        {name ? (
          <Text
            style={{
              fontSize: 20,
              fontWeight: "800",
              color: colors.text.primary,
              textAlign: "center",
            }}
          >
            {name}
          </Text>
        ) : null}
        <Text
          style={{
            fontSize: 14,
            color: colors.text.secondary,
            textAlign: "center",
            paddingHorizontal: 16,
          }}
        >
          {t("groups.inviteQrDesc", { name: name ?? "Hobio" })}
        </Text>

        {/* Role-type segmented control. Only renders if we have groupId — */}
        {/* the legacy callers without groupId just see the default code. */}
        {groupId && (
          <View style={{ width: "100%", paddingHorizontal: 4 }}>
            <Text style={{ fontSize: 12, fontWeight: "600", color: colors.text.secondary, marginBottom: 6, textAlign: "center" }}>
              {t("groups.inviteCodeKind")}
            </Text>
            <View style={{ flexDirection: "row", backgroundColor: colors.border, borderRadius: 10, padding: 3 }}>
              {(
                [
                  { key: "participant" as InviteType, label: t("groups.inviteCodeKindParticipant") },
                  { key: "parent_with_child" as InviteType, label: t("groups.inviteCodeKindParent") },
                  { key: "assistant" as InviteType, label: t("groups.inviteCodeKindAssistant") },
                ]
              ).map((opt) => {
                const isActive = activeType === opt.key;
                return (
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityState={{ selected: isActive }}
                    key={opt.key}
                    onPress={() => handleGenerate(opt.key)}
                    disabled={generating}
                    style={{
                      flex: 1,
                      paddingVertical: 8,
                      borderRadius: 8,
                      backgroundColor: isActive ? colors.surface : "transparent",
                      alignItems: "center",
                    }}
                  >
                    <Text style={{ fontSize: 12, fontWeight: "700", color: isActive ? colors.strong.primary : colors.text.secondary }}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            {generating && (
              <View style={{ flexDirection: "row", justifyContent: "center", marginTop: 8, gap: 6, alignItems: "center" }}>
                <ActivityIndicator size="small" color={colors.strong.primary} />
                <Text style={{ fontSize: 12, color: colors.text.secondary }}>{t("groups.generating")}</Text>
              </View>
            )}
          </View>
        )}

        <Card padding={24} style={{ alignItems: "center" }}>
          {inviteCode ? (
            <QRCode
              value={deepLink}
              size={220}
              color={colors.text.primary}
              backgroundColor={colors.surface}
            />
          ) : (
            <Text style={{ color: colors.text.secondary }}>
              {t("groups.invalidCode")}
            </Text>
          )}
          {inviteCode ? (
            <Text
              style={{
                marginTop: 16,
                fontSize: 28,
                fontWeight: "800",
                letterSpacing: 6,
                color: colors.strong.primary,
              }}
              accessibilityLabel={inviteCode.split("").join(" ")}
            >
              {inviteCode}
            </Text>
          ) : null}
        </Card>

        <View style={{ flexDirection: "row", gap: 12, marginTop: 4 }}>
          <TouchableOpacity
            onPress={handleCopy}
            accessibilityRole="button"
            accessibilityLabel={t("common.copy")}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              paddingHorizontal: 18,
              paddingVertical: 12,
              borderRadius: 12,
              backgroundColor: colors.primary.light + "20",
            }}
          >
            <Copy size={18} color={colors.strong.primary} />
            <Text style={{ color: colors.strong.primary, fontWeight: "700" }}>
              {t("common.copy")}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handleShare}
            accessibilityRole="button"
            accessibilityLabel={t("groups.shareInviteCta")}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              paddingHorizontal: 18,
              paddingVertical: 12,
              borderRadius: 12,
              backgroundColor: colors.strong.primary,
            }}
          >
            <Share2 size={18} color={colors.onStrong} />
            <Text style={{ color: colors.onStrong, fontWeight: "700" }}>
              {t("groups.shareInviteCta")}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}
