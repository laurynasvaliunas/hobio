import React from "react";
import { useTranslation } from "react-i18next";
import { View, Text, TouchableOpacity, FlatList, Alert } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  ArrowLeft,
  Calendar,
  Plus,
  Clock,
  XCircle,
  Settings2,
  Users,
} from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Card, Badge, EmptyState, Button, ErrorState } from "../../../../src/components/ui";
import { useGroupStore } from "../../../../src/stores/groupStore";
import { useAuthStore } from "../../../../src/stores/authStore";
import { useSessions } from "../../../../src/hooks/useSessions";
import { formatDate, formatSessionTime } from "../../../../src/lib/helpers";
import type { Session } from "../../../../src/types/database.types";
import { useTheme } from "../../../../src/hooks/useTheme";

interface SessionCardProps {
  session: Session;
  isOrganizer: boolean;
  onCancel: () => void;
  onAttendance: () => void;
  attendanceLabel: string;
  cancelLabel: string;
  cancelledLabel: string;
  reasonLabel: string;
}

function SessionCard({
  session,
  isOrganizer,
  onCancel,
  onAttendance,
  attendanceLabel,
  cancelLabel,
  cancelledLabel,
  reasonLabel,
}: SessionCardProps) {
  const { colors } = useTheme();
  const isCancelled = session.is_cancelled;

  return (
    <Card style={{ marginBottom: 10, opacity: isCancelled ? 0.6 : 1 }}>
      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Text
              style={{
                fontSize: 16,
                fontWeight: "600",
                color: isCancelled ? colors.text.secondary : colors.text.primary,
                textDecorationLine: isCancelled ? "line-through" : "none",
              }}
            >
              {session.title || formatDate(session.starts_at)}
            </Text>
            {isCancelled && <Badge label={cancelledLabel} variant="danger" />}
          </View>
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Clock size={14} color={colors.text.secondary} />
          <Text style={{ fontSize: 14, color: colors.text.secondary }}>
            {formatDate(session.starts_at)} {formatSessionTime(session.starts_at, session.ends_at)}
          </Text>
        </View>

        {session.notes && (
          <Text style={{ fontSize: 13, color: colors.text.secondary, fontStyle: "italic" }}>
            {session.notes}
          </Text>
        )}

        {isCancelled && session.cancellation_reason && (
          <Text style={{ fontSize: 13, color: colors.strong.danger }}>
            {reasonLabel}: {session.cancellation_reason}
          </Text>
        )}

        {/* Admin actions */}
        {isOrganizer && !isCancelled && (
          <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={onAttendance}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 4,
                paddingHorizontal: 12,
                paddingVertical: 6,
                borderRadius: 8,
                backgroundColor: colors.primary.light + "20",
              }}
            >
              <Users size={14} color={colors.strong.primary} />
              <Text
                style={{ fontSize: 13, fontWeight: "600", color: colors.strong.primary }}
              >
                {attendanceLabel}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={cancelLabel}
              onPress={onCancel}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 4,
                paddingHorizontal: 12,
                paddingVertical: 6,
                borderRadius: 8,
                backgroundColor: colors.danger.DEFAULT + "15",
              }}
            >
              <XCircle size={14} color={colors.strong.danger} />
              <Text
                style={{ fontSize: 13, fontWeight: "600", color: colors.strong.danger }}
              >
                {cancelLabel}
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </Card>
  );
}

export default function SessionsScreen() {
  const { colors, shadows } = useTheme();
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const router = useRouter();
  const { t } = useTranslation();
  const { groups } = useGroupStore();
  const profile = useAuthStore((s) => s.profile);
  const group = groups.find((g) => g.id === groupId);
  const isOrganizer = profile?.role === "organizer";

  const { sessions, isLoading, error, cancelSession, fetchSessions } = useSessions({ groupId });

  const handleCancel = (session: Session) => {
    const defaultReason = t("groups.cancelledByOrganizer");
    Alert.prompt?.(
      t("groups.cancelSession"),
      t("groups.cancelSessionPrompt"),
      [
        { text: t("common.back"), style: "cancel" },
        {
          text: t("groups.cancelSession"),
          style: "destructive",
          onPress: async (reason: string | undefined) => {
            try {
              await cancelSession(session.id, reason || defaultReason);
            } catch {
              Alert.alert(t("common.error"), t("groups.cancelSessionFailed"));
            }
          },
        },
      ],
      "plain-text"
    ) ??
      Alert.alert(t("groups.cancelSession"), t("groups.cancelSessionConfirm"), [
        { text: t("common.back"), style: "cancel" },
        {
          text: t("groups.cancelSession"),
          style: "destructive",
          onPress: async () => {
            try {
              await cancelSession(session.id, defaultReason);
            } catch {
              Alert.alert(t("common.error"), t("groups.cancelSessionFailed"));
            }
          },
        },
      ]);
  };

  // Separate upcoming and past
  const now = new Date();
  const upcoming = sessions.filter(
    (s) => new Date(s.starts_at) >= now && !s.is_cancelled
  );
  const cancelled = sessions.filter((s) => s.is_cancelled);

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: colors.background }}
      edges={["top"]}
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
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header"
            style={{ fontSize: 20, fontWeight: "700", color: colors.text.primary }}
          >
            {t("groups.sessions")}
          </Text>
          <Text style={{ fontSize: 13, color: colors.text.secondary }}>
            {group?.name}
          </Text>
        </View>
        {isOrganizer && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t("groups.setUpSchedule")}
            onPress={() =>
              router.push(`/(tabs)/groups/${groupId}/schedule-setup` as never)
            }
            style={{
              width: 40,
              height: 40,
              borderRadius: 12,
              backgroundColor: colors.strong.primary,
              alignItems: "center",
              justifyContent: "center",
              ...shadows.button,
            }}
          >
            <Settings2 size={18} color={colors.onStrong} />
          </TouchableOpacity>
        )}
      </View>

      <FlatList
        data={[...upcoming, ...cancelled]}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingBottom: 32,
          ...(sessions.length === 0 ? { flex: 1 } : {}),
        }}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => (
          <SessionCard
            session={item}
            isOrganizer={isOrganizer ?? false}
            onCancel={() => handleCancel(item)}
            onAttendance={() =>
              router.push(
                `/(tabs)/groups/${groupId}/attendance/${item.id}` as never
              )
            }
            attendanceLabel={t("groups.attendance")}
            cancelLabel={t("common.cancel")}
            cancelledLabel={t("groups.cancelled")}
            reasonLabel={t("groups.reason")}
          />
        )}
        ListEmptyComponent={
          isLoading ? null : error ? (
            <ErrorState
              title={t("common.error")}
              description={error}
              onRetry={fetchSessions}
              retryLabel={t("common.tryAgain")}
            />
          ) : (
            <EmptyState
              icon={<Calendar size={36} color={colors.strong.primary} strokeWidth={1.5} />}
              title={t("groups.noSessionsTitle")}
              description={
                isOrganizer
                  ? t("groups.noSessionsOrganizer")
                  : t("groups.noSessionsParticipant")
              }
              actionLabel={isOrganizer ? t("groups.setUpSchedule") : undefined}
              onAction={
                isOrganizer
                  ? () =>
                      router.push(
                        `/(tabs)/groups/${groupId}/schedule-setup` as never
                      )
                  : undefined
              }
            />
          )
        }
      />
    </SafeAreaView>
  );
}
