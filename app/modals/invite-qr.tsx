import React, { useState } from "react";
import { View, Text, TouchableOpacity, Share, Alert, ActivityIndicator } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { X, Share2, Copy, RefreshCw } from "lucide-react-native";
import * as Clipboard from "expo-clipboard";
import QRCode from "react-native-qrcode-svg";
import { useTranslation } from "react-i18next";
import { Card } from "../../src/components/ui";
import { Colors } from "../../src/constants/colors";
import { supabase } from "../../src/lib/supabase";
import { createLogger } from "../../src/lib/logger";

const log = createLogger("InviteQR");

type InviteType = "participant" | "parent_with_child" | "assistant";

export default function InviteQrModal() {
  const router = useRouter();
  const { t } = useTranslation();
  const { code, name, groupId } = useLocalSearchParams<{
    code?: string;
    name?: string;
    groupId?: string;
  }>();

  // The group's default participant code is always available. Organizers can
  // also generate parent and assistant codes via the segmented control below.
  const [activeType, setActiveType] = useState<InviteType>("participant");
  const [generatedCodes, setGeneratedCodes] = useState<Partial<Record<InviteType, string>>>({});
  const [generating, setGenerating] = useState(false);

  const defaultCode = (code ?? "").toUpperCase();
  const inviteCode = generatedCodes[activeType] ?? defaultCode;
  const deepLink = `hobio://join/${inviteCode}`;

  const handleSelectType = async (type: InviteType) => {
    if ((type === "participant" && defaultCode) || generatedCodes[type]) {
      setActiveType(type);
      return;
    }
    if (!groupId) {
      Alert.alert(t("common.error"), "Missing group context");
      return;
    }
    setGenerating(true);
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase as any).rpc("create_invite_code", {
        p_group_id: groupId,
        p_invite_type: type,
        p_expires_at: null,
        p_max_uses: null,
      });
      if (error) throw error;
      const newCode = (data as { code: string }).code;
      setGeneratedCodes((prev) => ({ ...prev, [type]: newCode }));
      // Switch only now, so the label never describes a different code.
      setActiveType(type);
    } catch (err) {
      log.error("generate_failed", { name: (err as Error)?.name });
      Alert.alert(t("common.error"), (err as Error)?.message ?? "Failed to generate code");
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
      style={{ flex: 1, backgroundColor: Colors.background }}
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
          borderBottomColor: Colors.border,
        }}
      >
        <View style={{ width: 24 }} />
        <Text
          style={{ fontSize: 18, fontWeight: "700", color: Colors.text.primary }}
        >
          {t("groups.inviteQrTitle")}
        </Text>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t("common.close")}
          onPress={() => router.back()}
        >
          <X size={24} color={Colors.text.primary} />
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
              color: Colors.text.primary,
              textAlign: "center",
            }}
          >
            {name}
          </Text>
        ) : null}
        <Text
          style={{
            fontSize: 14,
            color: Colors.text.secondary,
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
            <Text style={{ fontSize: 12, fontWeight: "600", color: Colors.text.secondary, marginBottom: 6, textAlign: "center" }}>
              {t("groups.inviteCodeKind")}
            </Text>
            <View style={{ flexDirection: "row", backgroundColor: Colors.border, borderRadius: 10, padding: 3 }}>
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
                    key={opt.key}
                    onPress={() => handleSelectType(opt.key)}
                    disabled={generating}
                    style={{
                      flex: 1,
                      paddingVertical: 8,
                      borderRadius: 8,
                      backgroundColor: isActive ? Colors.surface : "transparent",
                      alignItems: "center",
                    }}
                  >
                    <Text style={{ fontSize: 12, fontWeight: "700", color: isActive ? Colors.primary.DEFAULT : Colors.text.secondary }}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            {generating && (
              <View style={{ flexDirection: "row", justifyContent: "center", marginTop: 8, gap: 6, alignItems: "center" }}>
                <ActivityIndicator size="small" color={Colors.primary.DEFAULT} />
                <Text style={{ fontSize: 12, color: Colors.text.secondary }}>Generating…</Text>
              </View>
            )}
          </View>
        )}

        <Card padding={24} style={{ alignItems: "center" }}>
          {inviteCode ? (
            <QRCode
              value={deepLink}
              size={220}
              color={Colors.text.primary}
              backgroundColor={Colors.surface}
            />
          ) : (
            <Text style={{ color: Colors.text.secondary }}>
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
                color: Colors.primary.DEFAULT,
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
              backgroundColor: Colors.primary.light + "20",
            }}
          >
            <Copy size={18} color={Colors.primary.DEFAULT} />
            <Text style={{ color: Colors.primary.DEFAULT, fontWeight: "700" }}>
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
              backgroundColor: Colors.primary.DEFAULT,
            }}
          >
            <Share2 size={18} color="#FFFFFF" />
            <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>
              {t("groups.shareInviteCta")}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}
