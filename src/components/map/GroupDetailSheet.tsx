import React from "react";
import { useTranslation } from "react-i18next";
import {
  View,
  Text,
  TouchableOpacity,
  Animated,
  Dimensions,
  ScrollView,
  StyleSheet,
} from "react-native";
import {
  X,
  MapPin,
  Users,
  Star,
  Clock,
  DollarSign,
  ArrowRight,
  ExternalLink,
} from "lucide-react-native";
import { Fonts } from "../../constants/fonts";
import { Badge, Button } from "../../components/ui";
import { formatDistance } from "../../lib/geo";
import type { MapGroup } from "../../hooks/useMapDiscovery";
import { readableOn } from "../../lib/contrast";
import { useTheme } from "../../hooks/useTheme";

const { height: SCREEN_HEIGHT } = Dimensions.get("window");
const SHEET_HEIGHT = SCREEN_HEIGHT * 0.48;

interface GroupDetailSheetProps {
  item: MapGroup;
  animValue: Animated.Value;
  onClose: () => void;
  onJoin: () => void;
}

/**
 * Custom bottom sheet that shows full group details when a marker/card is tapped.
 * Replaces the standard Google Maps InfoWindow with a native-feel drawer.
 */
export function GroupDetailSheet({
  item,
  animValue,
  onClose,
  onJoin,
}: GroupDetailSheetProps) {
  const { colors, shadows } = useTheme();
  const { t } = useTranslation();
  const { group, location, distance, isMember } = item;

  const translateY = animValue.interpolate({
    inputRange: [0, 1],
    outputRange: [SHEET_HEIGHT, 0],
  });

  const backdropOpacity = animValue.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 0.4],
  });

  return (
    <View
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 100,
      }}
    >
      {/* Backdrop */}
      <Animated.View
        style={{
          ...StyleSheet.absoluteFillObject,
          backgroundColor: "#000",
          opacity: backdropOpacity,
        }}
      >
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t("common.close")}
          style={{ flex: 1 }} onPress={onClose} activeOpacity={1} />
      </Animated.View>

      {/* Sheet */}
      <Animated.View
        accessibilityViewIsModal
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          height: SHEET_HEIGHT,
          backgroundColor: colors.surface,
          borderTopLeftRadius: 32,
          borderTopRightRadius: 32,
          transform: [{ translateY }],
          ...shadows.card,
          shadowOpacity: 0.15,
          elevation: 16,
        }}
      >
        {/* Handle */}
        <View style={{ alignItems: "center", paddingTop: 12, paddingBottom: 6 }}>
          <View
            style={{
              width: 40,
              height: 4,
              borderRadius: 2,
              backgroundColor: colors.border,
            }}
          />
        </View>

        {/* Close button */}
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t("common.close")}
          onPress={onClose}
          style={{
            position: "absolute",
            top: 14,
            right: 16,
            width: 32,
            height: 32,
            borderRadius: 16,
            backgroundColor: colors.border + "60",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 10,
          }}
        >
          <X size={18} color={colors.text.secondary} />
        </TouchableOpacity>

        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 40 }}
          showsVerticalScrollIndicator={false}
        >
          {/* Header */}
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              marginBottom: 16,
            }}
          >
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
              <Users size={22} color={readableOn(group.color)} />
            </View>
            <View style={{ flex: 1 }}>
              <Text
                style={{
                  fontSize: 20,
                  fontWeight: "700",
                  color: colors.text.primary,
                }}
                numberOfLines={1}
              >
                {group.name}
              </Text>
              {group.description && (
                <Text
                  style={{ fontSize: 13, color: colors.text.secondary, marginTop: 2 }}
                  numberOfLines={2}
                >
                  {group.description}
                </Text>
              )}
            </View>
          </View>

          {/* Badges row */}
          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              gap: 8,
              marginBottom: 20,
            }}
          >
            {isMember && <Badge label={t("common.member")} variant="secondary" size="md" />}
            {group.skill_level && group.skill_level !== "all" && (
              <Badge
                label={
                  t(`skill.${group.skill_level}`)
                }
                variant="primary"
                size="md"
              />
            )}
            {distance != null && (
              <Badge label={formatDistance(distance)} variant="primary" size="md" />
            )}
          </View>

          {/* Info rows */}
          <View style={{ gap: 14, marginBottom: 24 }}>
            {/* Location */}
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 10,
                  backgroundColor: colors.primary.light + "15",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <MapPin size={18} color={colors.strong.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14, fontWeight: "500", color: colors.text.primary }}>
                  {location.name}
                </Text>
                <Text style={{ fontSize: 12, color: colors.text.secondary }}>
                  {location.address}, {location.city}
                </Text>
              </View>
            </View>

            {/* Capacity */}
            {group.max_participants != null && (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <View
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 10,
                    backgroundColor: colors.secondary.DEFAULT + "15",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Users size={18} color={colors.strong.secondary} />
                </View>
                <Text style={{ fontSize: 14, color: colors.text.primary }}>
                  {t("groups.maxParticipants", { count: group.max_participants })}
                </Text>
              </View>
            )}

            {/* Price */}
            {group.price_per_month != null && (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <View
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 10,
                    backgroundColor: colors.warning.DEFAULT + "20",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <DollarSign size={18} color={colors.strong.warning} />
                </View>
                <Text style={{ fontSize: 14, color: colors.text.primary }}>
                  {group.currency === "EUR" ? "€" : "$"}
                  {group.price_per_month} {t("groups.perMonth")}
                </Text>
              </View>
            )}

            {group.age_group && (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <View
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 10,
                    backgroundColor: colors.accent.DEFAULT + "15",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Star size={18} color={colors.strong.accent} />
                </View>
                <Text style={{ fontSize: 14, color: colors.text.primary }}>
                  {t("groups.ages", { range: group.age_group })}
                </Text>
              </View>
            )}
          </View>

          {/* Action */}
          {isMember ? (
            <View
              style={{
                paddingVertical: 14,
                borderRadius: 16,
                backgroundColor: colors.secondary.DEFAULT + "10",
                alignItems: "center",
              }}
            >
              <Text
                style={{
                  fontSize: 15,
                  fontWeight: "700",
                  color: colors.strong.secondary,
                }}
              >
                {t("groups.memberOfGroup")}
              </Text>
            </View>
          ) : (
            <Button
              title={t("groups.joinThisGroup")}
              onPress={onJoin}
              icon={<ArrowRight size={18} color={colors.onStrong} />}
            />
          )}
        </ScrollView>
      </Animated.View>
    </View>
  );
}

