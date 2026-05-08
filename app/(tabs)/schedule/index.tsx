import React, { useState, useEffect, useCallback } from "react";
import { View, Text, ScrollView, TouchableOpacity, RefreshControl } from "react-native";
import { useRouter } from "expo-router";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Users,
  Bell,
} from "lucide-react-native";
import { ScreenWrapper, Card, EmptyState, Badge } from "../../../src/components/ui";
import { LinearGradient } from "expo-linear-gradient";
import { Colors, BRAND_GRADIENT } from "../../../src/constants/colors";
import { Fonts } from "../../../src/constants/fonts";
import { useTheme } from "../../../src/hooks/useTheme";
import { useGroupStore } from "../../../src/stores/groupStore";
import { useAuthStore } from "../../../src/stores/authStore";
import { useNotificationStore } from "../../../src/stores/notificationStore";
import { useSessions } from "../../../src/hooks/useSessions";
import {
  format,
  addMonths,
  subMonths,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  getDay,
  isSameDay,
  isToday,
  parseISO,
} from "date-fns";
import { formatSessionTime } from "../../../src/lib/helpers";
import { getSessionsForDate } from "../../../src/lib/scheduling";
import type { Session } from "../../../src/types/database.types";
import { useTranslation } from "react-i18next";

export default function ScheduleScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { colors } = useTheme();
  const profile = useAuthStore((s) => s.profile);
  const { groups, fetchMyGroups, fetchMyOrganizations } = useGroupStore();
  const { unreadCount } = useNotificationStore();

  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(new Date());

  useEffect(() => {
    if (profile) {
      fetchMyOrganizations();
      fetchMyGroups();
    }
  }, [profile?.id]);

  const groupIds = groups.map((g) => g.id);
  const { sessions, fetchSessions, isLoading: sessionsLoading } = useSessions({
    groupIds: groupIds.length > 0 ? groupIds : undefined,
  });
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([fetchMyGroups(), fetchMyOrganizations(), fetchSessions()]);
    setRefreshing(false);
  }, [fetchMyGroups, fetchMyOrganizations, fetchSessions]);

  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(currentMonth);
  const daysInMonth = eachDayOfInterval({ start: monthStart, end: monthEnd });
  const startDayOfWeek = getDay(monthStart);
  const dayNames = [t("schedule.sun"), t("schedule.mon"), t("schedule.tue"), t("schedule.wed"), t("schedule.thu"), t("schedule.fri"), t("schedule.sat")];

  // Get sessions for selected date
  const daySessions = getSessionsForDate(sessions, selectedDate);

  // Get days that have sessions (for dot indicators)
  const sessionDays = new Set(
    sessions
      .filter((s) => !s.is_cancelled)
      .map((s) => format(parseISO(s.starts_at), "yyyy-MM-dd"))
  );

  // Map group_id to group for color coding
  const groupMap = new Map(groups.map((g) => [g.id, g]));

  return (
    <ScreenWrapper>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 32, paddingTop: 8 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={Colors.primary.DEFAULT}
            colors={[Colors.primary.DEFAULT]}
          />
        }
      >
        {/* Header */}
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 22 }}>
          <View>
            <Text style={{ fontSize: 11, fontFamily: Fonts.semiBold, color: colors.text.secondary, letterSpacing: 0.8, textTransform: "uppercase", marginBottom: 4 }}>
              {format(new Date(), "'Week' w · MMMM")}
            </Text>
            <Text style={{ fontSize: 30, fontFamily: Fonts.extraBold, color: colors.text.primary, letterSpacing: -0.8 }}>
              {t("tabs.schedule")}
            </Text>
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <TouchableOpacity
              onPress={() => router.push("/(tabs)/notifications")}
              style={{
                width: 40, height: 40, borderRadius: 12,
                backgroundColor: colors.surface,
                borderWidth: 0.5, borderColor: colors.border,
                alignItems: "center", justifyContent: "center",
                position: "relative",
              }}
            >
              <Bell size={20} color={colors.text.primary} strokeWidth={1.7} />
              {unreadCount > 0 && (
                <View style={{
                  position: "absolute", top: -2, right: -2,
                  width: 8, height: 8, borderRadius: 4,
                  backgroundColor: colors.danger.DEFAULT,
                  borderWidth: 2, borderColor: colors.background,
                }} />
              )}
            </TouchableOpacity>
          </View>
        </View>

        {/* Calendar */}
        <Card style={{ marginBottom: 20 }}>
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 16,
            }}
          >
            <TouchableOpacity onPress={() => setCurrentMonth(subMonths(currentMonth, 1))}>
              <ChevronLeft size={24} color={Colors.text.primary} />
            </TouchableOpacity>
            <Text
              style={{ fontSize: 18, fontWeight: "700", color: Colors.text.primary }}
            >
              {format(currentMonth, "MMMM yyyy")}
            </Text>
            <TouchableOpacity onPress={() => setCurrentMonth(addMonths(currentMonth, 1))}>
              <ChevronRight size={24} color={Colors.text.primary} />
            </TouchableOpacity>
          </View>

          <View style={{ flexDirection: "row", marginBottom: 8 }}>
            {dayNames.map((day) => (
              <View key={day} style={{ flex: 1, alignItems: "center" }}>
                <Text style={{ fontSize: 12, fontWeight: "600", color: Colors.text.secondary }}>
                  {day}
                </Text>
              </View>
            ))}
          </View>

          <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
            {Array.from({ length: startDayOfWeek }).map((_, i) => (
              <View key={`empty-${i}`} style={{ width: "14.28%", height: 44 }} />
            ))}
            {daysInMonth.map((day) => {
              const isSelected = isSameDay(day, selectedDate);
              const isCurrentDay = isToday(day);
              const hasSession = sessionDays.has(format(day, "yyyy-MM-dd"));

              return (
                <TouchableOpacity
                  key={day.toISOString()}
                  onPress={() => setSelectedDate(day)}
                  style={{
                    width: "14.28%",
                    height: 44,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {isSelected ? (
                    <LinearGradient
                      colors={["#7B2CFF", "#4F4DFF", "#1EA8FF", "#22D69A"]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={{ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" }}
                    >
                      <Text style={{ fontSize: 15, fontFamily: Fonts.bold, color: "#FFF" }}>
                        {format(day, "d")}
                      </Text>
                    </LinearGradient>
                  ) : (
                    <View style={{
                      width: 36, height: 36, borderRadius: 18,
                      alignItems: "center", justifyContent: "center",
                      backgroundColor: isCurrentDay ? colors.primary.DEFAULT + "15" : "transparent",
                    }}>
                      <Text style={{
                        fontSize: 15,
                        fontFamily: isCurrentDay ? Fonts.bold : Fonts.regular,
                        color: isCurrentDay ? colors.primary.DEFAULT : colors.text.primary,
                      }}>
                        {format(day, "d")}
                      </Text>
                      {hasSession && (
                        <View style={{
                          position: "absolute", bottom: 2,
                          width: 5, height: 5, borderRadius: 3,
                          backgroundColor: colors.primary.DEFAULT,
                        }} />
                      )}
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        </Card>

        {/* Sessions for selected day */}
        <Text
          style={{
            fontSize: 17,
            fontWeight: "700",
            color: Colors.text.primary,
            marginBottom: 14,
          }}
        >
          {isToday(selectedDate)
            ? t("common.todaysSchedule")
            : `${format(selectedDate, "EEEE, MMM d")}`}
        </Text>

        {daySessions.length === 0 ? (
          <Card>
            <View style={{ alignItems: "center", paddingVertical: 24, gap: 8 }}>
              <CalendarIcon size={28} color={Colors.primary.light} strokeWidth={1.5} />
              <Text style={{ fontSize: 14, color: Colors.text.secondary }}>
                No sessions on this day
              </Text>
            </View>
          </Card>
        ) : (
          <View style={{ gap: 10 }}>
            {daySessions.map((session) => {
              const group = groupMap.get(session.group_id);
              const isCancelled = session.is_cancelled;

              return (
                <TouchableOpacity
                  key={session.id}
                  activeOpacity={0.85}
                  onPress={() => router.push(`/(tabs)/groups/${session.group_id}` as never)}
                >
                  <Card noPadding style={{ opacity: isCancelled ? 0.55 : 1, overflow: "hidden" }}>
                    <View style={{ flexDirection: "row" }}>
                      {/* Gradient left stripe */}
                      <LinearGradient
                        colors={group?.color ? [group.color, group.color + "88"] : ["#7B2CFF", "#22D69A"]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 0, y: 1 }}
                        style={{ width: 3, borderTopLeftRadius: 22, borderBottomLeftRadius: 22 }}
                      />
                      <View style={{ flex: 1, padding: 14 }}>
                        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
                          <View style={{ flex: 1 }}>
                            <Text style={{
                              fontSize: 15, fontFamily: Fonts.bold,
                              color: isCancelled ? colors.text.secondary : colors.text.primary,
                              textDecorationLine: isCancelled ? "line-through" : "none",
                              letterSpacing: -0.3,
                            }}>
                              {group?.name ?? "Session"}
                            </Text>
                            {session.title && (
                              <Text style={{ fontSize: 12, fontFamily: Fonts.medium, color: colors.text.secondary, marginTop: 2 }}>
                                {session.title}
                              </Text>
                            )}
                          </View>
                          {isCancelled && <Badge label={t("schedule.cancelled")} variant="danger" />}
                        </View>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 10 }}>
                          <Clock size={13} color={colors.text.tertiary} />
                          <Text style={{ fontSize: 13, fontFamily: Fonts.medium, color: colors.text.secondary }}>
                            {formatSessionTime(session.starts_at, session.ends_at)}
                          </Text>
                        </View>
                      </View>
                    </View>
                  </Card>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </ScrollView>
    </ScreenWrapper>
  );
}
