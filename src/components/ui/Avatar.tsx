import React from "react";
import { View, Text } from "react-native";
import { Image } from "expo-image";
import { Fonts } from "../../constants/fonts";
import { useTheme } from "../../hooks/useTheme";
import { getInitials } from "../../lib/helpers";

interface Props {
  name: string;
  imageUrl?: string | null;
  size?: number;
  color?: string;
}

export function Avatar({
  name,
  imageUrl,
  size = 48,
  color,
}: Props) {
  const { colors } = useTheme();
  if (imageUrl) {
    return (
      <Image
        source={{ uri: imageUrl }}
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: colors.border,
        }}
        contentFit="cover"
        transition={200}
      />
    );
  }

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: (color ?? colors.primary.DEFAULT) + "20",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text
        style={{
          fontSize: size * 0.38,
          fontFamily: Fonts.bold,
          color: color ?? colors.strong.primary,
        }}
      >
        {getInitials(name)}
      </Text>
    </View>
  );
}
