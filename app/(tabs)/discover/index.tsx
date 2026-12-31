import React, { useRef, useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  Animated,
  Dimensions,
  Platform,
  ActivityIndicator,
  ScrollView,
  RefreshControl,
} from "react-native";
import { useRouter } from "expo-router";
import {
  Navigation,
  Search,
  Star,
  ChevronDown,
  MapPin,
  Compass,
  Map,
  SlidersHorizontal,
  Send,
  Sprout,
  Bell,
} from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { SafeAreaView } from "react-native-safe-area-context";
import MapboxGL from "@rnmapbox/maps";
import Constants from "expo-constants";
import { Fonts } from "../../../src/constants/fonts";
import { useAuthStore } from "../../../src/stores/authStore";
import { useNotificationStore } from "../../../src/stores/notificationStore";
import { useMapDiscovery, type MapGroup } from "../../../src/hooks/useMapDiscovery";
import { formatDistance } from "../../../src/lib/geo";
import { GroupDetailSheet } from "../../../src/components/map/GroupDetailSheet";
import {
  FilterDrawer,
  DEFAULT_FILTERS,
  type FilterState,
} from "../../../src/components/map/FilterDrawer";
import { PulseMarker } from "../../../src/components/map/PulseMarker";
import { Card, Badge } from "../../../src/components/ui";
import { readableOn } from "../../../src/lib/contrast";
import { useTheme } from "../../../src/hooks/useTheme";

try {
  MapboxGL.setAccessToken(
    process.env.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN || ""
  );
} catch {
  // Mapbox native module not available in this environment (e.g. Expo Go)
}

const { width: SCREEN_WIDTH } = Dimensions.get("window");
const CARD_WIDTH = SCREEN_WIDTH * 0.78;
const CARD_SPACING = 12;

/** Convert latitudeDelta to Mapbox zoom level */
function deltaToZoom(latitudeDelta: number) {
  return Math.round(Math.log2(360 / latitudeDelta));
}

const isMapboxAvailable = (() => {
  try {
    return typeof MapboxGL?.MapView !== "undefined";
  } catch {
    return false;
  }
})();

export default function DiscoverScreen() {
  const { colors, shadows } = useTheme();
  const profile = useAuthStore((s) => s.profile);
  const { unreadCount } = useNotificationStore();
  const router = useRouter();
  const { t } = useTranslation();

  const cameraRef = useRef<MapboxGL.Camera>(null);

  const {
    userLocation,
    region,
    allMapGroups,
    isLoading,
    selectedGroupId,
    setSelectedGroupId,
    activeFilter,
    setActiveFilter,
    hasMoved,
    handleRegionChange,
    searchThisArea,
    fetchGroups,
  } = useMapDiscovery(profile?.id ?? "");

  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [showFilters, setShowFilters] = useState(false);

  const filteredGroups = allMapGroups.filter((item) => {
    if (
      filters.sportCategories.length > 0 &&
      item.sportCategory &&
      !filters.sportCategories.includes(item.sportCategory)
    ) {
      return false;
    }
    if (filters.audience === "kids" && item.group.age_group === "adults") return false;
    if (filters.audience === "adults" && item.group.age_group !== "adults" && item.group.age_group) return false;
    return true;
  });

  const myGroups = filteredGroups.filter((g) => g.isMember);
  const discoveryGroups = filteredGroups.filter((g) => !g.isMember);

  const [showDetail, setShowDetail] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const carouselRef = useRef<FlatList>(null);
  const sheetAnim = useRef(new Animated.Value(0)).current;

  const selectedGroup = filteredGroups.find((g) => g.group.id === selectedGroupId);

  const activeFilterCount =
    filters.sportCategories.length +
    (filters.audience !== "all" ? 1 : 0) +
    (filters.availability !== "all" ? 1 : 0);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchGroups();
    setRefreshing(false);
  }, [fetchGroups]);

  const flyTo = useCallback(
    (latitude: number, longitude: number, latitudeDelta = 0.02, duration = 400) => {
      cameraRef.current?.setCamera({
        centerCoordinate: [longitude, latitude],
        zoomLevel: deltaToZoom(latitudeDelta),
        animationDuration: duration,
      });
    },
    []
  );

  const handleMarkerPress = useCallback(
    (groupId: string) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setSelectedGroupId(groupId);
      const index = filteredGroups.findIndex((g) => g.group.id === groupId);
      if (index >= 0 && carouselRef.current) {
        carouselRef.current.scrollToIndex({ index, animated: true, viewPosition: 0.5 });
      }
    },
    [filteredGroups, setSelectedGroupId]
  );

  const handleCarouselScroll = useCallback(
    (index: number) => {
      const item = filteredGroups[index];
      if (!item) return;
      setSelectedGroupId(item.group.id);
      if (item.location.latitude && item.location.longitude) {
        flyTo(item.location.latitude, item.location.longitude, 0.02, 400);
      }
    },
    [filteredGroups, setSelectedGroupId, flyTo]
  );

  const goToUserLocation = useCallback(() => {
    if (userLocation) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      flyTo(userLocation.latitude, userLocation.longitude, 0.04, 500);
    }
  }, [userLocation, flyTo]);

  const openDetail = useCallback(
    (groupId: string) => {
      setSelectedGroupId(groupId);
      setShowDetail(true);
      Animated.spring(sheetAnim, {
        toValue: 1,
        tension: 65,
        friction: 11,
        useNativeDriver: true,
      }).start();
    },
    [sheetAnim, setSelectedGroupId]
  );

  const closeDetail = useCallback(() => {
    Animated.timing(sheetAnim, {
      toValue: 0,
      duration: 200,
      useNativeDriver: true,
    }).start(() => setShowDetail(false));
  }, [sheetAnim]);

  const onMomentumScrollEnd = useCallback(
    (e: { nativeEvent: { contentOffset: { x: number } } }) => {
      const x = e.nativeEvent.contentOffset.x;
      const index = Math.round(x / (CARD_WIDTH + CARD_SPACING));
      handleCarouselScroll(index);
    },
    [handleCarouselScroll]
  );

  const handleApplyFilters = useCallback(
    (newFilters: FilterState) => {
      setFilters(newFilters);
      setActiveFilter(
        newFilters.sportCategories.length === 1 ? newFilters.sportCategories[0] : null
      );
      setShowFilters(false);
    },
    [setActiveFilter]
  );

  const handleResetFilters = useCallback(() => {
    setFilters(DEFAULT_FILTERS);
    setActiveFilter(null);
    setShowFilters(false);
  }, [setActiveFilter]);

  const handleMapRegionChange = useCallback(
    (feature: { properties: { visibleBounds?: number[][], center?: number[], zoomLevel?: number } }) => {
      const center = feature.properties?.center;
      const zoomLevel = feature.properties?.zoomLevel ?? 13;
      if (!center) return;
      const [lng, lat] = center;
      const latitudeDelta = 360 / Math.pow(2, zoomLevel);
      handleRegionChange({
        latitude: lat,
        longitude: lng,
        latitudeDelta,
        longitudeDelta: latitudeDelta,
      });
    },
    [handleRegionChange]
  );

  if (!isMapboxAvailable) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background, alignItems: "center", justifyContent: "center", padding: 32 }}>
        <Map size={48} color={colors.strong.primary} strokeWidth={1.5} />
        <Text accessibilityRole="header" style={{ fontSize: 20, fontFamily: Fonts.bold, color: colors.text.primary, marginTop: 20, marginBottom: 8, textAlign: "center" }}>
          {t("discover.mapTitle")}
        </Text>
        <Text style={{ fontSize: 14, fontFamily: Fonts.regular, color: colors.text.secondary, textAlign: "center", lineHeight: 22 }}>
          {t("discover.mapUnavailable")}
        </Text>
      </SafeAreaView>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <MapboxGL.MapView
        style={{ flex: 1 }}
        styleURL="mapbox://styles/mapbox/light-v11"
        logoEnabled={false}
        attributionEnabled={false}
        compassEnabled={false}
        scaleBarEnabled={false}
        onRegionDidChange={handleMapRegionChange}
      >
        <MapboxGL.Camera
          ref={cameraRef}
          zoomLevel={deltaToZoom(region.latitudeDelta)}
          centerCoordinate={[region.longitude, region.latitude]}
          animationMode="flyTo"
          animationDuration={0}
        />

        {/* User location dot */}
        <MapboxGL.UserLocation visible androidRenderMode="compass" />

        {/* My Groups — Sprout green markers */}
        {myGroups.map((item) => {
          if (!item.location.latitude || !item.location.longitude) return null;
          return (
            <MapboxGL.MarkerView
              key={`my-${item.group.id}`}
              coordinate={[item.location.longitude, item.location.latitude]}
            >
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={item.group.name}
                onPress={() => handleMarkerPress(item.group.id)} activeOpacity={0.8}>
                <PulseMarker
                  color={colors.strong.secondary}
                  isSelected={selectedGroupId === item.group.id}
                  isMember
                />
              </TouchableOpacity>
            </MapboxGL.MarkerView>
          );
        })}

        {/* Discovery — Primary terracotta markers */}
        {discoveryGroups.map((item) => {
          if (!item.location.latitude || !item.location.longitude) return null;
          return (
            <MapboxGL.MarkerView
              key={`disc-${item.group.id}`}
              coordinate={[item.location.longitude, item.location.latitude]}
            >
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={item.group.name}
                onPress={() => handleMarkerPress(item.group.id)} activeOpacity={0.8}>
                <PulseMarker
                  color={colors.strong.primary}
                  isSelected={selectedGroupId === item.group.id}
                  isMember={false}
                />
              </TouchableOpacity>
            </MapboxGL.MarkerView>
          );
        })}
      </MapboxGL.MapView>

      {/* Top controls — notification bell + filter */}
      <View
        style={{
          position: "absolute",
          top: Platform.OS === "ios" ? 60 : 40,
          right: 16,
          left: 16,
          zIndex: 10,
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={unreadCount > 0 ? `${t("notifications.title")}, ${t("notifications.unread", { count: unreadCount })}` : t("notifications.title")}
          onPress={() => router.push("/(tabs)/notifications")}
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            backgroundColor: colors.surface,
            alignItems: "center",
            justifyContent: "center",
            ...shadows.card,
          }}
        >
          <Bell size={20} color={colors.text.primary} strokeWidth={2} />
          {unreadCount > 0 && (
            <View
              style={{
                position: "absolute",
                top: 6,
                right: 6,
                width: 10,
                height: 10,
                borderRadius: 5,
                backgroundColor: colors.strong.danger,
                borderWidth: 2,
                borderColor: colors.surface,
              }}
            />
          )}
        </TouchableOpacity>

        <TouchableOpacity
          accessibilityRole="button"
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            setShowFilters(true);
          }}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            paddingHorizontal: 16,
            paddingVertical: 10,
            borderRadius: 22,
            backgroundColor: activeFilterCount > 0 ? colors.strong.primary : colors.surface,
            ...shadows.card,
          }}
        >
          <SlidersHorizontal size={18} color={activeFilterCount > 0 ? colors.onStrong : colors.text.primary} />
          <Text
            style={{
              fontSize: 14,
              fontFamily: Fonts.semiBold,
              color: activeFilterCount > 0 ? colors.onStrong : colors.text.primary,
            }}
          >
            {t("discover.filters")}{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Search this area */}
      {hasMoved && (
        <View style={{ position: "absolute", top: Platform.OS === "ios" ? 115 : 95, alignSelf: "center", zIndex: 10 }}>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              searchThisArea();
            }}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              paddingHorizontal: 18,
              paddingVertical: 10,
              borderRadius: 24,
              backgroundColor: colors.strong.primary,
              ...shadows.button,
            }}
          >
            <Search size={16} color={colors.onStrong} />
            <Text style={{ fontSize: 14, fontFamily: Fonts.bold, color: colors.onStrong }}>
              {t("discover.searchArea")}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* My location button */}
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={t("discover.myLocation")}
        onPress={goToUserLocation}
        style={{
          position: "absolute",
          right: 16,
          bottom: 260,
          width: 48,
          height: 48,
          borderRadius: 24,
          backgroundColor: colors.surface,
          alignItems: "center",
          justifyContent: "center",
          ...shadows.card,
        }}
      >
        <Navigation size={22} color={colors.strong.primary} />
      </TouchableOpacity>

      {/* Legend */}
      <View
        style={{
          position: "absolute",
          left: 16,
          bottom: 265,
          flexDirection: "row",
          gap: 12,
          paddingHorizontal: 12,
          paddingVertical: 8,
          borderRadius: 12,
          backgroundColor: colors.surface + "E0",
        }}
      >
        <LegendItem color={colors.strong.secondary} icon={<Sprout size={12} color={colors.strong.secondary} />} label={t("groups.myGroups")} />
        <LegendItem color={colors.strong.primary} icon={<Send size={12} color={colors.strong.primary} />} label={t("groups.legendDiscover")} />
      </View>

      {/* Carousel */}
      <View style={{ position: "absolute", bottom: Platform.OS === "ios" ? 100 : 80, left: 0, right: 0 }}>
        {isLoading ? (
          <View style={{ alignItems: "center", paddingVertical: 40 }}>
            <ActivityIndicator color={colors.strong.primary} />
          </View>
        ) : filteredGroups.length === 0 ? (
          <EmptyCarousel />
        ) : (
          <FlatList
            ref={carouselRef}
            horizontal
            data={filteredGroups}
            keyExtractor={(item) => item.group.id}
            showsHorizontalScrollIndicator={false}
            snapToInterval={CARD_WIDTH + CARD_SPACING}
            decelerationRate="fast"
            contentContainerStyle={{ paddingHorizontal: (SCREEN_WIDTH - CARD_WIDTH) / 2 }}
            onMomentumScrollEnd={onMomentumScrollEnd}
            renderItem={({ item }) => (
              <CarouselCard
                item={item}
                isSelected={selectedGroupId === item.group.id}
                onPress={() => handleMarkerPress(item.group.id)}
                onDetail={() => openDetail(item.group.id)}
              />
            )}
          />
        )}
      </View>

      {/* Detail sheet */}
      {showDetail && selectedGroup && (
        <GroupDetailSheet
          item={selectedGroup}
          animValue={sheetAnim}
          onClose={closeDetail}
          onJoin={() => {
            router.push(`/join/${selectedGroup.group.invite_code}` as never);
            closeDetail();
          }}
        />
      )}

      {/* Filter drawer */}
      <FilterDrawer
        visible={showFilters}
        filters={filters}
        resultCount={filteredGroups.length}
        onApply={handleApplyFilters}
        onClose={() => setShowFilters(false)}
        onReset={handleResetFilters}
      />
    </View>
  );
}

// ─── Shared sub-components ──────────────────────────────────

function LegendItem({ color, icon, label }: { color: string; icon: React.ReactNode; label: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
      {icon}
      <Text style={{ fontSize: 11, fontFamily: Fonts.semiBold, color: colors.text.secondary }}>
        {label}
      </Text>
    </View>
  );
}

function EmptyCarousel() {
  const { colors, shadows } = useTheme();
  const { t } = useTranslation();
  return (
    <View
      style={{
        alignSelf: "center",
        paddingHorizontal: 24,
        paddingVertical: 16,
        borderRadius: 16,
        backgroundColor: colors.surface,
        ...shadows.card,
      }}
    >
      <Text style={{ fontSize: 14, fontFamily: Fonts.regular, color: colors.text.secondary, textAlign: "center" }}>
        {t("discover.none")}{"\n"}
        <Text style={{ fontFamily: Fonts.semiBold, color: colors.strong.primary }}>
          {t("discover.tryOther")}
        </Text>
      </Text>
    </View>
  );
}

function ListCard({ item, onPress }: { item: MapGroup; onPress: () => void }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const { group, location, distance, isMember } = item;
  return (
    <TouchableOpacity
      accessibilityRole="button"
      onPress={onPress} activeOpacity={0.7} style={{ marginBottom: 10 }}>
      <Card>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          <View
            style={{
              width: 48,
              height: 48,
              borderRadius: 14,
              backgroundColor: group.color || colors.strong.primary,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {isMember ? <Sprout size={22} color={readableOn(group.color)} /> : <MapPin size={22} color={readableOn(group.color)} />}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 16, fontFamily: Fonts.bold, color: colors.text.primary }} numberOfLines={1}>
              {group.name}
            </Text>
            <Text style={{ fontSize: 12, fontFamily: Fonts.regular, color: colors.text.secondary, marginTop: 2 }} numberOfLines={1}>
              {location.name} · {location.city}
            </Text>
            <View style={{ flexDirection: "row", gap: 6, marginTop: 6 }}>
              {isMember && <Badge label={t("common.joined")} variant="secondary" size="sm" />}
              {group.skill_level && group.skill_level !== "all" && (
                <Badge
                  label={t(`skill.${group.skill_level}`)}
                  variant="primary"
                  size="sm"
                />
              )}
            </View>
          </View>
          <View style={{ alignItems: "flex-end", gap: 4 }}>
            {distance != null && (
              <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, backgroundColor: colors.primary.light + "20" }}>
                <Text style={{ fontSize: 12, fontFamily: Fonts.bold, color: colors.strong.primary }}>
                  {formatDistance(distance)}
                </Text>
              </View>
            )}
            {group.price_per_month != null && (
              <Text style={{ fontSize: 12, fontFamily: Fonts.semiBold, color: colors.text.secondary }}>
                {group.currency === "EUR" ? "€" : "$"}{group.price_per_month}{t("common.perMonthShort")}
              </Text>
            )}
          </View>
        </View>
      </Card>
    </TouchableOpacity>
  );
}

interface CarouselCardProps {
  item: MapGroup;
  isSelected: boolean;
  onPress: () => void;
  onDetail: () => void;
}

function CarouselCard({ item, isSelected, onPress, onDetail }: CarouselCardProps) {
  const { colors, shadows } = useTheme();
  const { t } = useTranslation();
  const { group, location, distance, isMember } = item;
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityState={{ selected: isSelected }}
      onPress={onPress}
      onLongPress={onDetail}
      activeOpacity={0.9}
      style={{
        width: CARD_WIDTH,
        marginRight: CARD_SPACING,
        borderRadius: 20,
        backgroundColor: colors.surface,
        padding: 16,
        borderWidth: isSelected ? 2.5 : 0,
        borderColor: isSelected
          ? isMember ? colors.secondary.DEFAULT : colors.primary.DEFAULT
          : "transparent",
        ...shadows.card,
        ...(isSelected ? { shadowOpacity: 0.15, elevation: 8 } : {}),
      }}
    >
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View style={{ width: 4, height: 32, borderRadius: 2, backgroundColor: group.color || colors.strong.primary }} />
          <View>
            <Text style={{ fontSize: 16, fontFamily: Fonts.bold, color: colors.text.primary }} numberOfLines={1}>
              {group.name}
            </Text>
            <Text style={{ fontSize: 12, fontFamily: Fonts.regular, color: colors.text.secondary, marginTop: 1 }} numberOfLines={1}>
              {location.name}
            </Text>
          </View>
        </View>
        {distance != null && (
          <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, backgroundColor: colors.primary.light + "20" }}>
            <Text style={{ fontSize: 12, fontFamily: Fonts.bold, color: colors.strong.primary }}>
              {formatDistance(distance)}
            </Text>
          </View>
        )}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        {isMember && (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: colors.secondary.DEFAULT + "15" }}>
            <Star size={12} color={colors.strong.secondary} />
            <Text style={{ fontSize: 11, fontFamily: Fonts.semiBold, color: colors.strong.secondary }}>{t("common.joined")}</Text>
          </View>
        )}
        {group.skill_level && group.skill_level !== "all" && (
          <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: colors.border + "60" }}>
            <Text style={{ fontSize: 11, fontFamily: Fonts.medium, color: colors.text.secondary }}>
              {t(`skill.${group.skill_level}`)}
            </Text>
          </View>
        )}
        {group.price_per_month != null && (
          <Text style={{ fontSize: 12, fontFamily: Fonts.semiBold, color: colors.text.secondary }}>
            {group.currency === "EUR" ? "€" : "$"}{group.price_per_month}{t("common.perMonthShort")}
          </Text>
        )}
        <View style={{ flex: 1 }} />
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={`${t("groups.details")}: ${group.name}`}
          onPress={onDetail}>
          <ChevronDown size={18} color={colors.text.secondary} />
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );
}
