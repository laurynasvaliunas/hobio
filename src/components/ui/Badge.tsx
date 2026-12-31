import React, { useMemo } from "react";
import { View, Text } from "react-native";
import type { ThemeColors } from "../../constants/colors";
import { Fonts } from "../../constants/fonts";
import { useTheme } from "../../hooks/useTheme";

interface Props {
  label: string;
  variant?: "primary" | "secondary" | "warning" | "danger" | "neutral";
  size?: "sm" | "md";
}

const makeVariantStyles = (colors: ThemeColors) => ({
  primary: {
    bg: colors.primary.light + "30",
    text: colors.strong.primary,
  },
  secondary: {
    bg: colors.secondary.light + "30",
    text: colors.strong.secondary,
  },
  warning: {
    bg: colors.warning.DEFAULT + "30",
    text: colors.strong.warning,
  },
  danger: {
    bg: colors.danger.DEFAULT + "20",
    text: colors.strong.danger,
  },
  neutral: {
    bg: colors.border,
    text: colors.text.secondary,
  },
});

export function Badge({ label, variant = "primary", size = "sm" }: Props) {
  const { colors } = useTheme();
  const variantStyles = useMemo(() => makeVariantStyles(colors), [colors]);
  const tone = variantStyles[variant];

  return (
    <View
      style={{
        backgroundColor: tone.bg,
        paddingHorizontal: size === "sm" ? 8 : 12,
        paddingVertical: size === "sm" ? 3 : 5,
        borderRadius: 20,
        alignSelf: "flex-start",
      }}
    >
      <Text
        style={{
          color: tone.text,
          fontSize: size === "sm" ? 11 : 13,
          fontFamily: Fonts.semiBold,
        }}
      >
        {label}
      </Text>
    </View>
  );
}
