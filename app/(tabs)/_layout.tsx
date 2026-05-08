import React, { useEffect, useRef } from "react";
import { Tabs, useRouter } from "expo-router";
import { Animated, View, Text, Platform, StyleSheet } from "react-native";
import {
  Compass,
  Calendar,
  Users,
  User,
  LayoutDashboard,
  Home,
} from "lucide-react-native";
import { BlurView } from "expo-blur";
import { useTheme } from "../../src/hooks/useTheme";
import { Fonts } from "../../src/constants/fonts";
import { useAuthStore } from "../../src/stores/authStore";
import { useNotificationStore } from "../../src/stores/notificationStore";
import { useTranslation } from "react-i18next";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/**
 * Animated tab icon with a pop-scale when focused.
 */
function TabIcon({
  IconComp,
  color,
  size,
  focused,
}: {
  IconComp: React.ComponentType<{ size: number; color: string; strokeWidth: number }>;
  color: string;
  size: number;
  focused: boolean;
}) {
  const scaleAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (focused) {
      Animated.sequence([
        Animated.spring(scaleAnim, {
          toValue: 1.20,
          tension: 300,
          friction: 6,
          useNativeDriver: true,
        }),
        Animated.spring(scaleAnim, {
          toValue: 1,
          tension: 200,
          friction: 8,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      scaleAnim.setValue(1);
    }
  }, [focused]);

  return (
    <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
      <IconComp size={size} color={color} strokeWidth={focused ? 2.2 : 1.7} />
    </Animated.View>
  );
}

/**
 * Custom floating pill tab bar with glassmorphism — matches the Hobio design spec.
 * Floats 18px from the bottom with 12px insets on each side.
 */
function FloatingTabBar({ state, descriptors, navigation }: {
  state: any;
  descriptors: any;
  navigation: any;
}) {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();

  const visibleRoutes = state.routes.filter(
    (route: any) => descriptors[route.key]?.options?.href !== null
  );

  return (
    <View
      style={[
        styles.tabBarWrapper,
        { bottom: insets.bottom + 12 },
      ]}
    >
      <BlurView
        intensity={isDark ? 60 : 70}
        tint={isDark ? "dark" : "light"}
        style={styles.tabBarBlur}
      >
        <View
          style={[
            styles.tabBarInner,
            {
              backgroundColor: isDark
                ? "rgba(22,25,40,0.72)"
                : "rgba(255,255,255,0.78)",
              borderColor: isDark
                ? "rgba(255,255,255,0.06)"
                : "rgba(14,16,32,0.06)",
            },
          ]}
        >
          {visibleRoutes.map((route: any) => {
            const { options } = descriptors[route.key];
            const label = options.title ?? route.name;
            const isFocused = state.index === state.routes.indexOf(route);

            const IconComp = options._tabIcon;
            const iconColor = isFocused
              ? colors.text.primary
              : colors.text.tertiary;

            const onPress = () => {
              const event = navigation.emit({
                type: "tabPress",
                target: route.key,
                canPreventDefault: true,
              });
              if (!isFocused && !event.defaultPrevented) {
                navigation.navigate(route.name);
              }
            };

            return (
              <View key={route.key} style={styles.tabItem}>
                <Animated.View
                  style={[
                    styles.tabItemInner,
                    { opacity: isFocused ? 1 : 0.85 },
                  ]}
                >
                  <View
                    onTouchEnd={onPress}
                    style={styles.tabTouchable}
                  >
                    {IconComp && (
                      <TabIcon
                        IconComp={IconComp}
                        color={iconColor}
                        size={22}
                        focused={isFocused}
                      />
                    )}
                    <Text
                      style={[
                        styles.tabLabel,
                        {
                          color: iconColor,
                          fontFamily: isFocused ? Fonts.semiBold : Fonts.medium,
                        },
                      ]}
                    >
                      {label}
                    </Text>
                    {/* Active dot */}
                    <View
                      style={[
                        styles.tabDot,
                        {
                          backgroundColor: isFocused
                            ? colors.primary.DEFAULT
                            : "transparent",
                        },
                      ]}
                    />
                  </View>
                </Animated.View>
              </View>
            );
          })}
        </View>
      </BlurView>
    </View>
  );
}

const styles = StyleSheet.create({
  tabBarWrapper: {
    position: "absolute",
    left: 12,
    right: 12,
    zIndex: 100,
    // Shadow for the floating pill
    shadowColor: "#0E1020",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.16,
    shadowRadius: 24,
    elevation: 12,
  },
  tabBarBlur: {
    borderRadius: 22,
    overflow: "hidden",
  },
  tabBarInner: {
    flexDirection: "row",
    alignItems: "center",
    height: 64,
    borderRadius: 22,
    borderWidth: 0.5,
    paddingHorizontal: 8,
  },
  tabItem: {
    flex: 1,
  },
  tabItemInner: {
    flex: 1,
  },
  tabTouchable: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 6,
    gap: 2,
  },
  tabLabel: {
    fontSize: 10,
    marginTop: 1,
  },
  tabDot: {
    width: 4,
    height: 4,
    borderRadius: 99,
    marginTop: 2,
  },
});

/**
 * RBAC Tab Layout — "Two Apps in One"
 *
 * Organizer sees:  Dashboard, Groups, Schedule, Settings
 * Participant/Parent sees:  Home, Discover, Schedule, My Hobbies, Settings
 */
export default function TabsLayout() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const profile = useAuthStore((s) => s.profile);
  const session = useAuthStore((s) => s.session);
  const fetchNotifications = useNotificationStore((s) => s.fetchNotifications);

  const isOrganizer = profile?.role === "organizer";

  useEffect(() => {
    if (!session) {
      router.replace("/(auth)/welcome");
    }
  }, [session]);

  useEffect(() => {
    fetchNotifications();
  }, []);

  const screenOptions = {
    headerShown: false,
    tabBarActiveTintColor: colors.text.primary,
    tabBarInactiveTintColor: colors.text.tertiary,
  };

  return (
    <Tabs
      screenOptions={screenOptions}
      tabBar={(props) => <FloatingTabBar {...props} />}
    >
      {/* ── Organizer: Studio Dashboard ── */}
      <Tabs.Screen
        name="dashboard"
        options={{
          title: t("tabs.dashboard"),
          href: isOrganizer ? undefined : null,
          _tabIcon: LayoutDashboard,
        } as any}
      />

      {/* ── Participant/Parent: Home ── */}
      <Tabs.Screen
        name="home"
        options={{
          title: t("tabs.home"),
          href: isOrganizer ? null : undefined,
          _tabIcon: Home,
        } as any}
      />

      {/* ── Participant/Parent: Discover ── */}
      <Tabs.Screen
        name="discover"
        options={{
          title: t("tabs.discover"),
          href: isOrganizer ? null : undefined,
          _tabIcon: Compass,
        } as any}
      />

      {/* ── Shared: Schedule ── */}
      <Tabs.Screen
        name="schedule"
        options={{
          title: t("tabs.schedule"),
          _tabIcon: Calendar,
        } as any}
      />

      {/* ── Groups ── */}
      <Tabs.Screen
        name="groups"
        options={{
          title: isOrganizer ? t("tabs.groups") : t("tabs.myHobbies"),
          _tabIcon: Users,
        } as any}
      />

      {/* ── Profile/Settings ── */}
      <Tabs.Screen
        name="profile"
        options={{
          title: t("tabs.settings"),
          _tabIcon: User,
        } as any}
      />

      {/* Hidden screens */}
      <Tabs.Screen name="notifications" options={{ href: null }} />
    </Tabs>
  );
}
