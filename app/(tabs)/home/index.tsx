import React, { useEffect, useState, useCallback, useRef, useMemo } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Animated,
  StyleSheet,
} from "react-native";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Bell, Plus, ChevronRight, MapPin, ArrowRight, Edit3, CreditCard } from "lucide-react-native";
import {
  Avatar,
  Card,
  Pill,
} from "../../../src/components/ui";
import { Colors, BRAND_GRADIENT } from "../../../src/constants/colors";
import { Fonts } from "../../../src/constants/fonts";
import { useTheme } from "../../../src/hooks/useTheme";
import { useAuthStore } from "../../../src/stores/authStore";
import { useGroupStore } from "../../../src/stores/groupStore";
import { useNotificationStore } from "../../../src/stores/notificationStore";
import { useSessions } from "../../../src/hooks/useSessions";
import { getSessionsForDate } from "../../../src/lib/scheduling";
import { formatSessionTime } from "../../../src/lib/helpers";
import { useTranslation } from "react-i18next";

// Per-activity gradient pairs — fallback palette
const ACTIVITY_COLORS: [string, string][] = [
  ["#22D69A", "#1EA8FF"],
  ["#7B2CFF", "#FF6B8A"],
  ["#4F4DFF", "#7B2CFF"],
  ["#1EA8FF", "#22D69A"],
  ["#FFB547", "#FF6B8A"],
  ["#FF6B8A", "#FFB547"],
];

function getActivityColors(groupColor?: string | null, idx = 0): [string, string] {
  if (groupColor) return [groupColor, groupColor + "99"];
  return ACTIVITY_COLORS[idx % ACTIVITY_COLORS.length];
}

export default function HomeScreen() {
  const profile = useAuthStore((s) => s.profile);
  const { groups, fetchMyGroups, fetchMyOrganizations } = useGroupStore();
  const { unreadCount, fetchNotifications } = useNotificationStore();
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const { t } = useTranslation();

  const isOrganizer = profile?.role === "organizer";
  const firstName = profile?.full_name?.split(" ")[0] ?? "there";

  // Entrance animations
  const headerAnim = useRef(new Animated.Value(0)).current;
  const headerY    = useRef(new Animated.Value(-16)).current;
  const heroAnim   = useRef(new Animated.Value(0)).current;
  const heroY      = useRef(new Animated.Value(20)).current;
  const listAnim   = useRef(new Animated.Value(0)).current;
  const listY      = useRef(new Animated.Value(20)).current;

  useEffect(() => {
    Animated.stagger(80, [
      Animated.parallel([
        Animated.timing(headerAnim, { toValue: 1, duration: 320, useNativeDriver: true }),
        Animated.spring(headerY,    { toValue: 0, tension: 80, friction: 12, useNativeDriver: true }),
      ]),
      Animated.parallel([
        Animated.timing(heroAnim, { toValue: 1, duration: 360, useNativeDriver: true }),
        Animated.spring(heroY,    { toValue: 0, tension: 70, friction: 12, useNativeDriver: true }),
      ]),
      Animated.parallel([
        Animated.timing(listAnim, { toValue: 1, duration: 360, useNativeDriver: true }),
        Animated.spring(listY,    { toValue: 0, tension: 70, friction: 12, useNativeDriver: true }),
      ]),
    ]).start();
  }, []);

  useEffect(() => {
    if (profile) {
      fetchMyOrganizations();
      fetchMyGroups();
      fetchNotifications();
    }
  }, [profile?.id]);

  const groupIds = useMemo(() => groups.map((g) => g.id), [groups]);
  const { sessions, fetchSessions } = useSessions({
    groupIds: groupIds.length > 0 ? groupIds : undefined,
  });

  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([fetchMyGroups(), fetchMyOrganizations(), fetchNotifications(), fetchSessions()]);
    setRefreshing(false);
  }, []);

  const todaySessions = useMemo(
    () => getSessionsForDate(sessions, new Date()).filter((s) => !s.is_cancelled),
    [sessions]
  );
  const groupMap = useMemo(() => new Map(groups.map((g) => [g.id, g])), [groups]);

  const today = new Date();
  const dateStr = today.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingBottom: 112 }}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary.DEFAULT} />
      }
    >
      {/* ── Header ── */}
      <Animated.View
        style={[
          styles.header,
          { opacity: headerAnim, transform: [{ translateY: headerY }] },
        ]}
      >
        <View style={{ flex: 1 }}>
          <Text style={[styles.dateLabel, { color: colors.text.secondary }]}>{dateStr}</Text>
          <View style={styles.greetingRow}>
            <Text style={[styles.greeting, { color: colors.text.primary }]}>
              {t("common.hi") ?? "Hi"}, {firstName}
            </Text>
          </View>
        </View>

        <View style={styles.headerActions}>
          {/* Notification bell */}
          <TouchableOpacity
            onPress={() => router.push("/(tabs)/notifications")}
            style={[styles.iconBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Bell size={20} color={colors.text.primary} strokeWidth={1.7} />
            {unreadCount > 0 && (
              <View style={[styles.badge, { backgroundColor: colors.brand.rose }]}>
                <View style={styles.badgeDot} />
              </View>
            )}
          </TouchableOpacity>

          {/* Avatar */}
          <TouchableOpacity onPress={() => router.push("/(tabs)/profile")} activeOpacity={0.8}>
            <Avatar
              name={profile?.full_name ?? "U"}
              imageUrl={profile?.avatar_url}
              size={42}
              gradientFrom="#7B2CFF"
              gradientTo="#1EA8FF"
            />
          </TouchableOpacity>
        </View>
      </Animated.View>

      {/* ── Hero card ── */}
      <Animated.View
        style={[
          styles.heroWrapper,
          { opacity: heroAnim, transform: [{ translateY: heroY }] },
        ]}
      >
        <LinearGradient
          colors={["#7B2CFF", "#4F4DFF", "#1EA8FF", "#22D69A"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.heroCard}
        >
          {/* Decorative orbs */}
          <View style={[styles.orb, { right: -40, top: -40, width: 180, height: 180 }]} />
          <View style={[styles.orb, { right: -20, bottom: -60, width: 140, height: 140, opacity: 0.15 }]} />

          <View style={styles.heroTop}>
            <View>
              <Text style={styles.heroLabel}>{t("common.todaysPlan") ?? "Today's plan"}</Text>
              <View style={styles.heroCountRow}>
                <Text style={styles.heroCount}>{todaySessions.length}</Text>
                <Text style={styles.heroCountUnit}>{t("common.sessions") ?? "sessions"}</Text>
              </View>
            </View>
            <TouchableOpacity
              onPress={() => router.push("/(tabs)/schedule")}
              style={styles.heroArrowBtn}
            >
              <ArrowRight size={20} color="white" strokeWidth={2} />
            </TouchableOpacity>
          </View>

          {/* Progress bar */}
          <View style={styles.heroProgress}>
            <View style={styles.heroProgressLabels}>
              <Text style={styles.heroProgressText}>{t("common.inProgress") ?? "In progress"}</Text>
              <Text style={styles.heroProgressText}>{todaySessions.length} {t("common.toGo") ?? "to go"}</Text>
            </View>
            <View style={styles.heroProgressTrack}>
              {Array.from({ length: Math.max(todaySessions.length, 4) }).map((_, i) => (
                <View
                  key={i}
                  style={[
                    styles.heroProgressSegment,
                    { backgroundColor: i === 0 ? "white" : "rgba(255,255,255,0.25)" },
                  ]}
                />
              ))}
            </View>
          </View>

          {/* Mini stats */}
          <View style={styles.heroStats}>
            {[
              { k: groups.length.toString(), v: t("common.activeGroups") ?? "active groups" },
              { k: todaySessions.length.toString(), v: t("common.today") ?? "today" },
            ].map((s, i) => (
              <View key={i} style={styles.heroStatBox}>
                <Text style={styles.heroStatNum}>{s.k}</Text>
                <Text style={styles.heroStatLabel}>{s.v}</Text>
              </View>
            ))}
          </View>
        </LinearGradient>
      </Animated.View>

      <Animated.View style={{ opacity: listAnim, transform: [{ translateY: listY }] }}>
        {/* ── Today's schedule ── */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.text.primary }]}>
            {t("common.todaysSchedule")}
          </Text>
          <TouchableOpacity
            onPress={() => router.push("/(tabs)/schedule")}
            style={styles.seeAllBtn}
          >
            <Text style={[styles.seeAll, { color: colors.text.secondary }]}>
              {t("common.seeWeek") ?? "See week"} →
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.cardsList}>
          {todaySessions.length === 0 ? (
            <Card style={styles.emptyCard}>
              <Text style={[styles.emptyText, { color: colors.text.secondary }]}>
                {t("common.noSessionsToday")}
              </Text>
            </Card>
          ) : (
            todaySessions.map((session, i) => {
              const group = groupMap.get(session.group_id);
              const [from, to] = getActivityColors(group?.color, i);
              const timeStr = formatSessionTime(session.starts_at, session.ends_at);
              const startTime = new Date(session.starts_at);
              const now = new Date();
              const isNow = startTime <= now && new Date(session.ends_at) >= now;

              return (
                <TouchableOpacity
                  key={session.id}
                  activeOpacity={0.9}
                  onPress={() => router.push(`/(tabs)/groups/${session.group_id}` as never)}
                >
                  <Card style={[styles.sessionCard, { overflow: "hidden" }]} noPadding>
                    <View style={{ flexDirection: "row" }}>
                      {/* Time rail */}
                      <View style={[styles.timeRail, { backgroundColor: from + "10", borderRightColor: from + "40" }]}>
                        {/* Gradient stripe */}
                        <LinearGradient
                          colors={[from, to]}
                          style={styles.timeStripe}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 0, y: 1 }}
                        />
                        <Text style={[styles.timeText, { color: colors.text.primary }]}>
                          {startTime.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}
                        </Text>
                        {isNow && (
                          <View style={styles.nowBadge}>
                            <View style={styles.nowDot} />
                            <Text style={styles.nowText}>NOW</Text>
                          </View>
                        )}
                      </View>

                      {/* Content */}
                      <View style={styles.sessionContent}>
                        <View style={styles.sessionTop}>
                          <View style={{ flex: 1 }}>
                            <View style={styles.sessionGroupRow}>
                              <LinearGradient
                                colors={[from, to]}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 1 }}
                                style={styles.sessionGroupIcon}
                              />
                              <Text style={[styles.sessionGroupName, { color: colors.text.secondary }]}>
                                {group?.name ?? "Session"}
                              </Text>
                            </View>
                            <Text style={[styles.sessionTitle, { color: colors.text.primary }]}>
                              {session.title ?? group?.name ?? "Session"}
                            </Text>
                          </View>
                          <Avatar
                            name={profile?.full_name ?? "U"}
                            imageUrl={profile?.avatar_url}
                            size={28}
                            gradientFrom={from}
                            gradientTo={to}
                          />
                        </View>
                        <View style={styles.sessionLocation}>
                          <MapPin size={13} color={colors.text.tertiary} strokeWidth={1.7} />
                          <Text style={[styles.locationText, { color: colors.text.secondary }]} numberOfLines={1}>
                            {timeStr}
                          </Text>
                          <ChevronRight size={14} color={colors.text.tertiary} strokeWidth={1.7} />
                        </View>
                      </View>
                    </View>
                  </Card>
                </TouchableOpacity>
              );
            })
          )}
        </View>

        {/* ── Needs attention (organizer) ── */}
        {isOrganizer && (
          <>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: colors.text.primary }]}>
                {t("common.needsAttention") ?? "Needs attention"}
              </Text>
              <Pill bg="#FFE9EE" color="#C42E55">{groups.length} {t("common.groups") ?? "groups"}</Pill>
            </View>
            <View style={styles.cardsList}>
              <Card style={styles.attentionCard} noPadding>
                <TouchableOpacity
                  style={styles.attentionRow}
                  onPress={() => router.push("/(tabs)/groups")}
                  activeOpacity={0.85}
                >
                  <View style={[styles.attentionIcon, { backgroundColor: "#EDE6FF" }]}>
                    <Edit3 size={20} color="#7B2CFF" strokeWidth={2} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.attentionTitle, { color: colors.text.primary }]}>
                      {t("groups.manageGroups") ?? "Manage groups"}
                    </Text>
                    <Text style={[styles.attentionSub, { color: colors.text.secondary }]}>
                      {groups.length} {t("tabs.groups")}
                    </Text>
                  </View>
                  <ChevronRight size={18} color={colors.text.tertiary} />
                </TouchableOpacity>
              </Card>
            </View>
          </>
        )}

        {/* ── My Groups ── */}
        {groups.length > 0 && (
          <>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: colors.text.primary }]}>
                {t("groups.myGroups")}
              </Text>
              <TouchableOpacity onPress={() => router.push("/(tabs)/groups")}>
                <Text style={[styles.seeAll, { color: colors.text.secondary }]}>
                  {t("common.seeAll")} →
                </Text>
              </TouchableOpacity>
            </View>
            <View style={styles.cardsList}>
              {groups.slice(0, 3).map((group, i) => {
                const [from, to] = getActivityColors(group.color, i);
                return (
                  <TouchableOpacity
                    key={group.id}
                    activeOpacity={0.9}
                    onPress={() => router.push(`/(tabs)/groups/${group.id}` as never)}
                  >
                    <Card style={styles.groupCard} noPadding>
                      <View style={styles.groupRow}>
                        <LinearGradient
                          colors={[from, to]}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 1 }}
                          style={styles.groupIconBox}
                        >
                          <Text style={{ fontSize: 20 }}>🏃</Text>
                        </LinearGradient>
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.groupName, { color: colors.text.primary }]}>
                            {group.name}
                          </Text>
                          {group.age_group && (
                            <Text style={[styles.groupSub, { color: colors.text.secondary }]}>
                              {group.age_group}
                            </Text>
                          )}
                        </View>
                        <ChevronRight size={18} color={colors.text.tertiary} />
                      </View>
                    </Card>
                  </TouchableOpacity>
                );
              })}
            </View>
          </>
        )}
      </Animated.View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // Header
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 0,
  },
  dateLabel: {
    fontSize: 13,
    fontFamily: Fonts.medium,
    marginBottom: 4,
  },
  greetingRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 8,
  },
  greeting: {
    fontSize: 30,
    fontFamily: Fonts.extraBold,
    letterSpacing: -0.8,
  },
  headerActions: {
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
    paddingTop: 8,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 0.5,
  },
  badge: {
    position: "absolute",
    top: 8,
    right: 9,
    width: 9,
    height: 9,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: "white",
  },
  badgeDot: { flex: 1, borderRadius: 999 },

  // Hero
  heroWrapper: {
    paddingHorizontal: 16,
    marginTop: 20,
    marginBottom: 6,
  },
  heroCard: {
    borderRadius: 28,
    padding: 22,
    overflow: "hidden",
    shadowColor: "#7B2CFF",
    shadowOffset: { width: 0, height: 22 },
    shadowOpacity: 0.45,
    shadowRadius: 40,
    elevation: 14,
  },
  orb: {
    position: "absolute",
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.22)",
    opacity: 0.25,
  },
  heroTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  heroLabel: {
    fontSize: 11,
    fontFamily: Fonts.semiBold,
    letterSpacing: 1.4,
    color: "rgba(255,255,255,0.85)",
    textTransform: "uppercase",
  },
  heroCountRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 6,
    marginTop: 6,
  },
  heroCount: {
    fontSize: 56,
    fontFamily: Fonts.extraBold,
    color: "white",
    lineHeight: 60,
    letterSpacing: -2,
  },
  heroCountUnit: {
    fontSize: 22,
    fontFamily: Fonts.medium,
    color: "rgba(255,255,255,0.7)",
  },
  heroArrowBtn: {
    width: 44,
    height: 44,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.18)",
    borderWidth: 0.5,
    borderColor: "rgba(255,255,255,0.25)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroProgress: {
    marginTop: 18,
  },
  heroProgressLabels: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  heroProgressText: {
    fontSize: 11,
    fontFamily: Fonts.medium,
    color: "rgba(255,255,255,0.80)",
  },
  heroProgressTrack: {
    flexDirection: "row",
    gap: 5,
  },
  heroProgressSegment: {
    flex: 1,
    height: 5,
    borderRadius: 99,
  },
  heroStats: {
    flexDirection: "row",
    gap: 10,
    marginTop: 18,
  },
  heroStatBox: {
    flex: 1,
    padding: 10,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.14)",
    borderWidth: 0.5,
    borderColor: "rgba(255,255,255,0.20)",
  },
  heroStatNum: {
    fontSize: 18,
    fontFamily: Fonts.extraBold,
    color: "white",
    letterSpacing: -0.5,
  },
  heroStatLabel: {
    fontSize: 10.5,
    fontFamily: Fonts.medium,
    color: "rgba(255,255,255,0.80)",
    marginTop: 2,
  },

  // Sections
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingTop: 26,
    paddingBottom: 12,
  },
  sectionTitle: {
    fontSize: 17,
    fontFamily: Fonts.bold,
    letterSpacing: -0.4,
  },
  seeAllBtn: {},
  seeAll: {
    fontSize: 13,
    fontFamily: Fonts.semiBold,
  },
  cardsList: {
    paddingHorizontal: 16,
    gap: 10,
    flexDirection: "column",
  },
  emptyCard: {
    paddingVertical: 20,
    alignItems: "center",
  },
  emptyText: {
    fontSize: 15,
    fontFamily: Fonts.medium,
    textAlign: "center",
  },

  // Session ticket
  sessionCard: {
    marginBottom: 0,
  },
  timeRail: {
    width: 76,
    paddingVertical: 16,
    paddingHorizontal: 10,
    borderRightWidth: 0.5,
    position: "relative",
    justifyContent: "center",
    alignItems: "flex-start",
  },
  timeStripe: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    width: 3,
    borderTopLeftRadius: 22,
    borderBottomLeftRadius: 22,
  },
  timeText: {
    fontSize: 20,
    fontFamily: Fonts.extraBold,
    letterSpacing: -0.8,
    paddingLeft: 6,
  },
  nowBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 8,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: "#0E1020",
    alignSelf: "flex-start",
    marginLeft: 4,
  },
  nowDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#22D69A",
  },
  nowText: {
    fontSize: 10,
    fontFamily: Fonts.bold,
    color: "white",
    letterSpacing: 0.4,
  },
  sessionContent: {
    flex: 1,
    padding: 14,
  },
  sessionTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 10,
  },
  sessionGroupRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 4,
  },
  sessionGroupIcon: {
    width: 18,
    height: 18,
    borderRadius: 5,
  },
  sessionGroupName: {
    fontSize: 11,
    fontFamily: Fonts.semiBold,
    letterSpacing: 0.2,
  },
  sessionTitle: {
    fontSize: 16,
    fontFamily: Fonts.bold,
    letterSpacing: -0.4,
  },
  sessionLocation: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  locationText: {
    flex: 1,
    fontSize: 12,
    fontFamily: Fonts.medium,
  },

  // Attention
  attentionCard: {
    marginBottom: 0,
  },
  attentionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 14,
  },
  attentionIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  attentionTitle: {
    fontSize: 14,
    fontFamily: Fonts.bold,
  },
  attentionSub: {
    fontSize: 12,
    fontFamily: Fonts.medium,
    marginTop: 2,
  },

  // Groups
  groupCard: {
    marginBottom: 0,
  },
  groupRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 14,
  },
  groupIconBox: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  groupName: {
    fontSize: 15,
    fontFamily: Fonts.bold,
    letterSpacing: -0.3,
  },
  groupSub: {
    fontSize: 12,
    fontFamily: Fonts.medium,
    marginTop: 2,
  },
});
