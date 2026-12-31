import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  View,
  Text,
  TouchableOpacity,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ArrowLeft, LogIn, CheckCircle, Clock, UserPlus } from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Input, Card, PaperPlaneAnimation } from "../../src/components/ui";
import { Colors } from "../../src/constants/colors";
import { Fonts } from "../../src/constants/fonts";
import { useAuthStore } from "../../src/stores/authStore";
import { usePendingInviteStore } from "../../src/stores/pendingInviteStore";
import { supabase } from "../../src/lib/supabase";
import { normalizeInviteCode } from "../../src/lib/authGuards";
import { createLogger } from "../../src/lib/logger";
import { useChildren } from "../../src/hooks/useChildren";

const log = createLogger("Join");

type JoinResult = { groupName: string; status: "active" | "pending" };

/** Who the invite is used for: the signed-in user, or one of their children. */
type Joiner = "self" | (string & {});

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
  const [pickedJoiner, setPickedJoiner] = useState<Joiner | null>(null);

  const { children } = useChildren(profile?.id ?? "");
  const needsChild = meta?.invite_type === "parent_with_child";
  const showJoinerPicker =
    !!profile &&
    meta?.invite_type !== "assistant" &&
    (needsChild || profile.role === "parent" || children.length > 0);
  const joinerOptions: { id: Joiner; label: string }[] = [
    ...children.map((c) => ({ id: c.id, label: c.full_name })),
    ...(needsChild ? [] : [{ id: "self", label: t("groups.joinMyself") }]),
  ];
  // Preselect only when there is nothing to choose between.
  const joiner: Joiner | null = !showJoinerPicker
    ? "self"
    : joinerOptions.find((o) => o.id === pickedJoiner)?.id ??
      (joinerOptions.length === 1 ? joinerOptions[0].id : null);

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

    if (!joiner) {
      Alert.alert(t("common.error"), t("groups.chooseWhoJoins"));
      return;
    }

    setLoading(true);
    try {
      // All join validation (code exists, not full, idempotent for already-joined,
      // parent/child ownership) is enforced atomically by the RPC + RLS.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase as any).rpc("join_group_by_invite", {
        p_code: code,
        p_child_id: joiner === "self" ? null : joiner,
      });

      if (error) {
        log.warn("rpc_failed", { code: error.code });
        throw new Error(mapJoinError(error.code, error.message));
      }
      if (!data) throw new Error(t("groups.joinUnknown"));

      // A cold-start link also stores the code; it is used now.
      await usePendingInviteStore.getState().clear();

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setShowPlane(true);
      setResult({
        groupName: meta?.group_name ?? "",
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
        if (fallback.includes("selecting a child")) return t("groups.chooseChild");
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
        style={{ flex: 1, backgroundColor: Colors.background }}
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
                ? Colors.warning.DEFAULT + "20"
                : Colors.secondary.DEFAULT + "20",
              alignItems: "center",
              justifyContent: "center",
              marginBottom: 8,
            }}
          >
            {isPending ? (
              <Clock size={40} color={Colors.warning.dark} />
            ) : (
              <CheckCircle size={40} color={Colors.secondary.DEFAULT} />
            )}
          </View>
          <Text
            style={{
              fontSize: 24,
              fontFamily: Fonts.extraBold,
              color: Colors.text.primary,
              textAlign: "center",
            }}
          >
            {isPending ? "Request Sent!" : "You're In!"}
          </Text>
          <Text
            style={{
              fontSize: 16,
              fontFamily: Fonts.regular,
              color: Colors.text.secondary,
              textAlign: "center",
              lineHeight: 24,
            }}
          >
            {isPending
              ? `Your request to join "${result.groupName}" has been sent. The organizer will review and approve it.`
              : `You've successfully joined "${result.groupName}"`}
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
      style={{ flex: 1, backgroundColor: Colors.background }}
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
              onPress={() => router.back()}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <ArrowLeft size={24} color={Colors.text.primary} />
            </TouchableOpacity>
            <Text
              style={{
                fontSize: 20,
                fontWeight: "700",
                color: Colors.text.primary,
              }}
            >
              Join a Group
            </Text>
          </View>

          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingBottom: 80 }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View
              style={{
                width: 64,
                height: 64,
                borderRadius: 18,
                backgroundColor: Colors.secondary.DEFAULT + "20",
                alignItems: "center",
                justifyContent: "center",
                alignSelf: "center",
                marginBottom: 24,
              }}
            >
              <LogIn size={30} color={Colors.secondary.DEFAULT} />
            </View>

            <Text
              style={{
                fontSize: 22,
                fontWeight: "700",
                color: Colors.text.primary,
                textAlign: "center",
                marginBottom: 8,
              }}
            >
              Enter Invite Code
            </Text>
            <Text
              style={{
                fontSize: 15,
                color: Colors.text.secondary,
                textAlign: "center",
                marginBottom: 8,
                lineHeight: 22,
              }}
            >
              Ask your group organizer for the 6-character code.
            </Text>
            <Text
              style={{
                fontSize: 13,
                color: Colors.text.secondary,
                textAlign: "center",
                marginBottom: 32,
              }}
            >
              {meta?.invite_type === "assistant" ? t("groups.joinNeedsApproval") : ""}
            </Text>

            <Input
              placeholder="e.g. ABC123"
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
                <Text style={{ fontSize: 13, color: Colors.text.secondary, marginBottom: 4 }}>
                  {t("groups.joiningAs", {
                    role: meta.invite_type === "parent_with_child"
                      ? t("groups.roleParent")
                      : meta.invite_type === "assistant"
                      ? t("groups.roleAssistant")
                      : t("groups.roleParticipant"),
                  })}
                </Text>
                <Text style={{ fontSize: 17, fontWeight: "700", color: Colors.text.primary }}>
                  {meta.group_name}
                </Text>
              </Card>
            )}
            {meta && meta.is_revoked && (
              <Text style={{ color: Colors.danger.DEFAULT, textAlign: "center", marginBottom: 12 }}>
                {t("groups.codeRevoked")}
              </Text>
            )}
            {meta && meta.is_expired && (
              <Text style={{ color: Colors.danger.DEFAULT, textAlign: "center", marginBottom: 12 }}>
                {t("groups.codeExpired")}
              </Text>
            )}
            {meta && meta.is_full && (
              <Text style={{ color: Colors.danger.DEFAULT, textAlign: "center", marginBottom: 12 }}>
                {t("groups.groupFull")}
              </Text>
            )}

            {showJoinerPicker && (
              <View style={{ marginBottom: 16, gap: 8 }}>
                <Text style={{ fontSize: 14, fontWeight: "600", color: Colors.text.primary }}>
                  {t("groups.whoIsJoining")}
                </Text>
                {joinerOptions.map((option) => {
                  const selected = option.id === joiner;
                  return (
                    <TouchableOpacity
                      key={option.id}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: selected }}
                      onPress={() => setPickedJoiner(option.id)}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                        minHeight: 48,
                        paddingHorizontal: 14,
                        borderRadius: 12,
                        borderWidth: selected ? 2 : 1,
                        borderColor: selected ? Colors.primary.DEFAULT : Colors.border,
                        backgroundColor: Colors.surface,
                      }}
                    >
                      <Text style={{ fontSize: 16, color: Colors.text.primary }}>{option.label}</Text>
                      {selected && <CheckCircle size={20} color={Colors.primary.DEFAULT} />}
                    </TouchableOpacity>
                  );
                })}
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={() => router.push("/modals/add-child")}
                  style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6 }}
                >
                  <UserPlus size={18} color={Colors.primary.DEFAULT} />
                  <Text style={{ fontSize: 14, fontWeight: "600", color: Colors.primary.DEFAULT }}>
                    {t("groups.addChild")}
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            <Button
              title={
                !session
                  ? t("groups.signUpToJoin")
                  : meta?.invite_type === "assistant"
                  ? t("groups.requestJoin")
                  : t("groups.joinThisGroup")
              }
              onPress={handleJoin}
              loading={loading}
              disabled={inviteCode.length < 6 || !!(meta && (meta.is_revoked || meta.is_expired || meta.is_full))}
              variant="secondary"
            />
            {!session && (
              <TouchableOpacity
                onPress={async () => {
                  const c = normalizeInviteCode(inviteCode);
                  if (c) await setPendingCode(c);
                  router.replace("/(auth)/sign-in");
                }}
                style={{ marginTop: 16, alignItems: "center" }}
              >
                <Text style={{ fontSize: 14, color: Colors.primary.DEFAULT, fontWeight: "600" }}>
                  {t("groups.alreadyHaveAccountSignIn")}
                </Text>
              </TouchableOpacity>
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
