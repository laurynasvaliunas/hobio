import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  View,
  Text,
  TouchableOpacity,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ArrowLeft, LogIn, CheckCircle, Clock, UserPlus } from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Input, Card, PaperPlaneAnimation } from "../../src/components/ui";
import { Fonts } from "../../src/constants/fonts";
import { useAuthStore } from "../../src/stores/authStore";
import { usePendingInviteStore } from "../../src/stores/pendingInviteStore";
import { supabase } from "../../src/lib/supabase";
import { normalizeInviteCode } from "../../src/lib/authGuards";
import { createLogger } from "../../src/lib/logger";
import type { Group } from "../../src/types/database.types";
import { useTheme } from "../../src/hooks/useTheme";

const log = createLogger("Join");

type JoinResult = { group: Group; status: "active" | "pending" };

interface InviteMeta {
  group_id: string;
  group_name: string;
  invite_type: "participant" | "parent_with_child" | "assistant";
  group_role: "member" | "assistant";
  is_expired: boolean;
  is_full: boolean;
  is_revoked: boolean;
}

export default function JoinGroupScreen() {
  const { colors } = useTheme();
  const { code } = useLocalSearchParams<{ code: string }>();
  const router = useRouter();
  const { t } = useTranslation();
  const profile = useAuthStore((s) => s.profile);
  const session = useAuthStore((s) => s.session);
  const setPendingCode = usePendingInviteStore((s) => s.setCode);

  const [inviteCode, setInviteCode] = useState(
    code !== "enter" ? code ?? "" : ""
  );
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<JoinResult | null>(null);
  const [showPlane, setShowPlane] = useState(false);
  const [meta, setMeta] = useState<InviteMeta | null>(null);

  // Preview the invite (group name + target role) before the user confirms.
  // lookup_invite_metadata is authenticated-only (anon access was removed to
  // prevent unauthenticated brute-force enumeration of the code space), so we
  // only fetch the preview once the user is signed in. Logged-out users still
  // get the "Sign up to join" CTA — they just don't see the group preview card.
  useEffect(() => {
    const normalized = normalizeInviteCode(inviteCode);
    if (!normalized || !session) {
      setMeta(null);
      return;
    }
    let cancelled = false;
    (async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data } = await (supabase as any).rpc("lookup_invite_metadata", {
        p_code: normalized,
      });
      if (cancelled) return;
      const row = Array.isArray(data) ? data[0] : data;
      setMeta((row as InviteMeta) ?? null);
    })();
    return () => { cancelled = true; };
  }, [inviteCode, session]);

  const handleJoin = async () => {
    const code = normalizeInviteCode(inviteCode);
    if (!code) {
      Alert.alert(t("common.error"), t("groups.invalidCode"));
      return;
    }

    // Logged-out user — capture the code and bounce to sign-up. After they
    // complete onboarding, app/index.tsx will consume the code and return
    // them to this screen as an authenticated user.
    if (!session || !profile) {
      await setPendingCode(code);
      router.replace("/(auth)/sign-up");
      return;
    }

    setLoading(true);
    try {
      // All join validation (code exists, not full, idempotent for already-joined,
      // parent/child ownership) is enforced atomically by the RPC + RLS.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase as any).rpc("join_group_by_invite", {
        p_code: code,
        p_child_id: null,
      });

      if (error) {
        log.warn("rpc_failed", { code: error.code });
        throw new Error(mapJoinError(error.code, error.message));
      }
      if (!data) throw new Error(t("groups.joinUnknown"));

      // Fetch the group via RLS (caller is now a member).
      const { data: group } = await supabase
        .from("groups")
        .select("*")
        .eq("id", (data as { group_id: string }).group_id)
        .single();
      if (!group) throw new Error(t("groups.joinUnknown"));

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setShowPlane(true);
      setResult({
        group: group as Group,
        status: (data as { status: "active" | "pending" }).status ?? "active",
      });
    } catch (err: unknown) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      const message = err instanceof Error ? err.message : t("groups.joinUnknown");
      Alert.alert(t("groups.joinFailed"), message);
    } finally {
      setLoading(false);
    }
  };

  function mapJoinError(code: string | undefined, fallback: string): string {
    switch (code) {
      case "02000":
        return t("groups.invalidCode");
      case "22023":
        return t("groups.invalidCodeLength");
      case "23514":
        return t("groups.groupFull");
      case "42501":
        return t("groups.notAuthorized");
      case "28000":
        return t("groups.notSignedIn");
      default:
        return fallback;
    }
  }

  // Success state
  if (result) {
    const isPending = result.status === "pending";

    return (
      <SafeAreaView
        style={{ flex: 1, backgroundColor: colors.background }}
        edges={["top", "bottom"]}
      >
        {/* Paper-plane celebration animation */}
        <PaperPlaneAnimation
          visible={showPlane}
          onComplete={() => setShowPlane(false)}
        />

        <View
          style={{
            flex: 1,
            alignItems: "center",
            justifyContent: "center",
            paddingHorizontal: 32,
            gap: 16,
          }}
        >
          <View
            style={{
              width: 80,
              height: 80,
              borderRadius: 40,
              backgroundColor: isPending
                ? colors.warning.DEFAULT + "20"
                : colors.secondary.DEFAULT + "20",
              alignItems: "center",
              justifyContent: "center",
              marginBottom: 8,
            }}
          >
            {isPending ? (
              <Clock size={40} color={colors.strong.warning} />
            ) : (
              <CheckCircle size={40} color={colors.strong.secondary} />
            )}
          </View>
          <Text
            style={{
              fontSize: 24,
              fontFamily: Fonts.extraBold,
              color: colors.text.primary,
              textAlign: "center",
            }}
          >
            {isPending ? t("groups.requestSentTitle") : t("groups.joinedTitle")}
          </Text>
          <Text
            style={{
              fontSize: 16,
              fontFamily: Fonts.regular,
              color: colors.text.secondary,
              textAlign: "center",
              lineHeight: 24,
            }}
          >
            {isPending
              ? t("groups.requestSentBody", { name: result.group.name })
              : t("groups.joinedBody", { name: result.group.name })}
          </Text>
          <Button
            title={t("groups.joinBackHome")}
            onPress={() => {
              router.dismiss();
              router.replace("/(tabs)/home");
            }}
            style={{ marginTop: 16 }}
          />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: colors.background }}
      edges={["top"]}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <View style={{ flex: 1, paddingHorizontal: 20 }}>
          {/* Header */}
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              paddingVertical: 14,
              gap: 14,
            }}
          >
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={t("common.back")}
              onPress={() => router.back()}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <ArrowLeft size={24} color={colors.text.primary} />
            </TouchableOpacity>
            <Text accessibilityRole="header"
              style={{
                fontSize: 20,
                fontWeight: "700",
                color: colors.text.primary,
              }}
            >
              {t("groups.joinAGroup")}
            </Text>
          </View>

          <View style={{ flex: 1, justifyContent: "center", paddingBottom: 80 }}>
            <View
              style={{
                width: 64,
                height: 64,
                borderRadius: 18,
                backgroundColor: colors.secondary.DEFAULT + "20",
                alignItems: "center",
                justifyContent: "center",
                alignSelf: "center",
                marginBottom: 24,
              }}
            >
              <LogIn size={30} color={colors.strong.secondary} />
            </View>

            <Text accessibilityRole="header"
              style={{
                fontSize: 22,
                fontWeight: "700",
                color: colors.text.primary,
                textAlign: "center",
                marginBottom: 8,
              }}
            >
              {t("groups.enterCode")}
            </Text>
            <Text
              style={{
                fontSize: 15,
                color: colors.text.secondary,
                textAlign: "center",
                marginBottom: 8,
                lineHeight: 22,
              }}
            >
              {t("groups.enterCodeDesc")}
            </Text>
            <Text
              style={{
                fontSize: 13,
                color: colors.text.secondary,
                textAlign: "center",
                marginBottom: 32,
              }}
            >
              {t("groups.approvalNote")}
            </Text>

            <Input
              placeholder={t("groups.invitePh")}
              value={inviteCode}
              onChangeText={(text) => setInviteCode(text.toUpperCase())}
              autoCapitalize="characters"
              maxLength={6}
              style={{
                fontSize: 24,
                fontWeight: "700",
                letterSpacing: 6,
                textAlign: "center",
              }}
              containerStyle={{ marginBottom: 16 }}
            />

            {/* Preview card — shows when the code resolves to a real group. */}
            {meta && !meta.is_revoked && !meta.is_expired && !meta.is_full && (
              <Card style={{ marginBottom: 16, padding: 14 }}>
                <Text style={{ fontSize: 13, color: colors.text.secondary, marginBottom: 4 }}>
                  {t("groups.joiningAs", {
                    role: meta.invite_type === "parent_with_child"
                      ? t("groups.roleParent")
                      : meta.invite_type === "assistant"
                      ? t("groups.roleAssistant")
                      : t("groups.roleParticipant"),
                  })}
                </Text>
                <Text style={{ fontSize: 17, fontWeight: "700", color: colors.text.primary }}>
                  {meta.group_name}
                </Text>
              </Card>
            )}
            {meta && meta.is_revoked && (
              <Text style={{ color: colors.strong.danger, textAlign: "center", marginBottom: 12 }}>
                {t("groups.codeRevoked")}
              </Text>
            )}
            {meta && meta.is_expired && (
              <Text style={{ color: colors.strong.danger, textAlign: "center", marginBottom: 12 }}>
                {t("groups.codeExpired")}
              </Text>
            )}
            {meta && meta.is_full && (
              <Text style={{ color: colors.strong.danger, textAlign: "center", marginBottom: 12 }}>
                {t("groups.groupFull")}
              </Text>
            )}

            <Button
              title={
                !session
                  ? t("groups.signUpToJoin")
                  : t("groups.requestJoin")
              }
              onPress={handleJoin}
              loading={loading}
              disabled={inviteCode.length < 6 || !!(meta && (meta.is_revoked || meta.is_expired || meta.is_full))}
              variant="secondary"
            />
            {!session && (
              <TouchableOpacity
                accessibilityRole="button"
                onPress={async () => {
                  const c = normalizeInviteCode(inviteCode);
                  if (c) await setPendingCode(c);
                  router.replace("/(auth)/sign-in");
                }}
                style={{ marginTop: 16, alignItems: "center" }}
              >
                <Text style={{ fontSize: 14, color: colors.strong.primary, fontWeight: "600" }}>
                  {t("groups.alreadyHaveAccountSignIn")}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
