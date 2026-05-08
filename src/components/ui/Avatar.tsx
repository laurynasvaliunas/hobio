import React from "react";
import { View, Text } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Colors } from "../../constants/colors";
import { Fonts } from "../../constants/fonts";
import { getInitials } from "../../lib/helpers";

interface Props {
  name: string;
  imageUrl?: string | null;
  size?: number;
  /** Solid color for the background (ignored if gradientFrom/To are set) */
  color?: string;
  /** Gradient start color for the background */
  gradientFrom?: string;
  /** Gradient end color for the background */
  gradientTo?: string;
  /** Show a gradient ring around the avatar */
  ring?: boolean;
  /** Custom ring gradient colors (defaults to brand violet→mint) */
  ringFrom?: string;
  ringTo?: string;
}

/**
 * Gradient-capable avatar with optional ring.
 * - If imageUrl: shows the photo
 * - If gradientFrom/To: gradient background with initials
 * - Otherwise: solid color + initials
 */
export function Avatar({
  name,
  imageUrl,
  size = 48,
  color = Colors.primary.DEFAULT,
  gradientFrom,
  gradientTo,
  ring = false,
  ringFrom = "#7B2CFF",
  ringTo = "#22D69A",
}: Props) {
  const initials = getInitials(name);
  const fontSize = size * 0.36;
  const ringPadding = ring ? 2 : 0;
  const innerSize = size - ringPadding * 2;

  const innerContent = imageUrl ? (
    <Image
      source={{ uri: imageUrl }}
      style={{
        width: innerSize,
        height: innerSize,
        borderRadius: innerSize / 2,
        borderWidth: ring ? 2 : 0,
        borderColor: "white",
      }}
      contentFit="cover"
      transition={200}
    />
  ) : gradientFrom && gradientTo ? (
    <LinearGradient
      colors={[gradientFrom, gradientTo]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{
        width: innerSize,
        height: innerSize,
        borderRadius: innerSize / 2,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: ring ? 2 : 0,
        borderColor: "white",
      }}
    >
      <Text
        style={{
          fontSize,
          fontFamily: Fonts.bold,
          color: "white",
          letterSpacing: -0.5,
        }}
      >
        {initials}
      </Text>
    </LinearGradient>
  ) : (
    <View
      style={{
        width: innerSize,
        height: innerSize,
        borderRadius: innerSize / 2,
        backgroundColor: color + "25",
        alignItems: "center",
        justifyContent: "center",
        borderWidth: ring ? 2 : 0,
        borderColor: "white",
      }}
    >
      <Text
        style={{
          fontSize,
          fontFamily: Fonts.bold,
          color,
        }}
      >
        {initials}
      </Text>
    </View>
  );

  if (ring) {
    return (
      <LinearGradient
        colors={[ringFrom, ringTo]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          padding: ringPadding,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {innerContent}
      </LinearGradient>
    );
  }

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {innerContent}
    </View>
  );
}
