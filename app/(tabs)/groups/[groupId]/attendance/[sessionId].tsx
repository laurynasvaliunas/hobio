import React, { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { View, Text, TouchableOpacity, FlatList, ActivityIndicator } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  ArrowLeft,
  Check,
  X,
  Clock,
  FileText,
  UserCheck,
} from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { SafeAreaView } from "react-native-safe-area-context";
import { Card, Avatar, Badge } from "../../../../../src/components/ui";
import type { ThemeColors } from "../../../../../src/constants/colors";
import { useAuthStore } from "../../../../../src/stores/authStore";
import { useMembers } from "../../../../../src/hooks/useMembers";
import { useAttendance, type AttendanceRecord } from "../../../../../src/hooks/useAttendance";
import { useSessions } from "../../../../../src/hooks/useSessions";
import { formatDate, formatSessionTime } from "../../../../../src/lib/helpers";
import type { AttendanceStatus } from "../../../../../src/types/database.types";
import { useTheme } from "../../../../../src/hooks/useTheme";

const makeStatusConfig = (colors: ThemeColors): Record<
  AttendanceStatus,
  { color: string; bg: string; icon: React.ComponentType<{ size: number; color: string; strokeWidth: number }> }
> => ({
  present: { color: colors.strong.secondary, bg: colors.secondary.DEFAULT + "20", icon: Check },
  absent: { color: colors.strong.danger, bg: colors.danger.DEFAULT + "15", icon: X },
  late: { color: colors.strong.warning, bg: colors.warning.DEFAULT + "25", icon: Clock },
  excused: { color: colors.strong.primary, bg: colors.primary.light + "20", icon: FileText },
});

const STATUSES: AttendanceStatus[] = ["present", "absent", "late", "excused"];

function AttendanceRow({
  record,
  onToggle,
}: {
  record: AttendanceRecord;
  onToggle: (status: AttendanceStatus) => void;
}) {
  const { colors } = useTheme();
  const STATUS_CONFIG = useMemo(() => makeStatusConfig(colors), [colors]);
  const { t } = useTranslation();
  const name =
    record.member.profile?.full_name ??
    record.member.child?.full_name ??
    t("common.unknown");
  const currentStatus = record.attendance?.status;

  return (
    <Card style={{ marginBottom: 10 }}>
      <View style={{ gap: 10 }}>
        {/* Member info */}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Avatar
            name={name}
            imageUrl={record.member.profile?.avatar_url}
            size={40}
          />
          <View style={{ flex: 1 }}>
            <Text
              style={{
                fontSize: 16,
                fontWeight: "600",
                color: colors.text.primary,
              }}
            >
              {name}
            </Text>
            {record.member.child && (
              <Text style={{ fontSize: 12, color: colors.text.secondary }}>
                {t("common.child")}
              </Text>
            )}
          </View>
          {currentStatus && (
            <Badge
              label={t(`attendance.${currentStatus}`)}
              variant={
                currentStatus === "present"
                  ? "secondary"
                  : currentStatus === "absent"
                  ? "danger"
                  : currentStatus === "late"
                  ? "warning"
                  : "primary"
              }
              size="md"
            />
          )}
        </View>

        {/* Status buttons */}
        <View style={{ flexDirection: "row", gap: 8 }}>
          {STATUSES.map((status) => {
            const config = STATUS_CONFIG[status];
            const isActive = currentStatus === status;

            return (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityState={{ selected: isActive }}
                key={status}
                onPress={() => onToggle(status)}
                activeOpacity={0.7}
                style={{
                  flex: 1,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 4,
                  paddingVertical: 10,
                  borderRadius: 10,
                  backgroundColor: isActive ? config.bg : colors.border + "80",
                  borderWidth: isActive ? 1.5 : 0,
                  borderColor: isActive ? config.color : "transparent",
                }}
              >
                <config.icon
                  size={14}
                  color={isActive ? config.color : colors.text.secondary}
                  strokeWidth={2.5}
                />
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: "600",
                    color: isActive ? config.color : colors.text.secondary,
                  }}
                >
                  {t(`attendance.${status}`)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </Card>
  );
}

export default function AttendanceScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const { groupId, sessionId } = useLocalSearchParams<{
    groupId: string;
    sessionId: string;
  }>();
  const router = useRouter();
  const profile = useAuthStore((s) => s.profile);

  const { members, isLoading: membersLoading } = useMembers(groupId);
  const { sessions } = useSessions({ groupId });
  const session = sessions.find((s) => s.id === sessionId);

  const {
    records,
    isLoading: attendanceLoading,
    markAttendance,
    stats,
  } = useAttendance(sessionId, members);

  const handleToggle = async (memberId: string, status: AttendanceStatus) => {
    if (!profile) return;
    // Haptic feedback on attendance confirmation
    Haptics.impactAsync(
      status === "present"
        ? Haptics.ImpactFeedbackStyle.Medium
        : status === "absent"
        ? Haptics.ImpactFeedbackStyle.Heavy
        : Haptics.ImpactFeedbackStyle.Light
    );
    try {
      await markAttendance(memberId, status, profile.id);
    } catch (error) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      if (__DEV__) {
        // eslint-disable-next-line no-console
        console.error("Mark attendance error", error);
      }
    }
  };

  const isLoading = membersLoading || attendanceLoading;

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: colors.background }}
      edges={["top"]}
    >
      {/* Header */}
      <View
        style={{
          paddingHorizontal: 20,
          paddingVertical: 14,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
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
          <View style={{ flex: 1 }}>
            <Text accessibilityRole="header"
              style={{ fontSize: 20, fontWeight: "700", color: colors.text.primary }}
            >
              {t("attendance.title")}
            </Text>
            {session && (
              <Text style={{ fontSize: 13, color: colors.text.secondary }}>
                {formatDate(session.starts_at)}{" "}
                {formatSessionTime(session.starts_at, session.ends_at)}
              </Text>
            )}
          </View>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 4,
              backgroundColor: colors.secondary.DEFAULT + "20",
              paddingHorizontal: 10,
              paddingVertical: 4,
              borderRadius: 12,
            }}
          >
            <UserCheck size={14} color={colors.strong.secondary} />
            <Text
              style={{
                fontSize: 13,
                fontWeight: "700",
                color: colors.strong.secondary,
              }}
            >
              {stats.present + stats.late}/{stats.total}
            </Text>
          </View>
        </View>

        {/* Stats bar */}
        {stats.total > 0 && (
          <View style={{ flexDirection: "row", gap: 12, marginTop: 12 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <View
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: colors.strong.secondary,
                }}
              />
              <Text style={{ fontSize: 12, color: colors.text.secondary }}>
                {t("attendance.presentCount", { count: stats.present })}
              </Text>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <View
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: colors.strong.danger,
                }}
              />
              <Text style={{ fontSize: 12, color: colors.text.secondary }}>
                {t("attendance.absentCount", { count: stats.absent })}
              </Text>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <View
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: colors.strong.warning,
                }}
              />
              <Text style={{ fontSize: 12, color: colors.text.secondary }}>
                {t("attendance.lateCount", { count: stats.late })}
              </Text>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <View
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: colors.border,
                }}
              />
              <Text style={{ fontSize: 12, color: colors.text.secondary }}>
                {t("attendance.unmarkedCount", { count: stats.unmarked })}
              </Text>
            </View>
          </View>
        )}
      </View>

      {/* Attendance list */}
      {isLoading ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator size="large" color={colors.strong.primary} />
        </View>
      ) : (
        <FlatList
          data={records}
          keyExtractor={(item) => item.member.id}
          contentContainerStyle={{ padding: 20, paddingBottom: 40 }}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => (
            <AttendanceRow
              record={item}
              onToggle={(status) => handleToggle(item.member.id, status)}
            />
          )}
        />
      )}
    </SafeAreaView>
  );
}
