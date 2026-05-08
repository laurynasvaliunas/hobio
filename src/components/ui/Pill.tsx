import React from "react";
import { View, Text, type ViewStyle, type TextStyle } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { BRAND_GRADIENT, BRAND_GRADIENT_COORDS } from "../../constants/colors";
import { Fonts } from "../../constants/fonts";

interface Props {
  children: React.ReactNode;
  /** Background color (solid) */
  bg?: string;
  /** Text / icon color */
  color?: string;
  /** Use the brand gradient as the background */
  gradient?: boolean;
  style?: ViewStyle;
  textStyle?: TextStyle;
}

/**
 * Small labeled chip — 999px border radius, tight padding.
 * Use gradient={true} for the signature brand look.
 */
export function Pill({ children, bg = "rgba(14,16,32,0.06)", color = "#0E1020", gradient = false, style, textStyle }: Props) {
  const inner = (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
      }}
    >
      {typeof children === "string" ? (
        <Text
          style={[
            {
              fontSize: 11,
              fontFamily: Fonts.semiBold,
              letterSpacing: 0.1,
              color: gradient ? "white" : color,
            },
            textStyle,
          ]}
        >
          {children}
        </Text>
      ) : (
        children
      )}
    </View>
  );

  if (gradient) {
    return (
      <LinearGradient
        colors={[...BRAND_GRADIENT]}
        start={BRAND_GRADIENT_COORDS.start}
        end={BRAND_GRADIENT_COORDS.end}
        style={[
          {
            paddingVertical: 5,
            paddingHorizontal: 10,
            borderRadius: 999,
          },
          style,
        ]}
      >
        {inner}
      </LinearGradient>
    );
  }

  return (
    <View
      style={[
        {
          paddingVertical: 5,
          paddingHorizontal: 10,
          borderRadius: 999,
          backgroundColor: bg,
          flexDirection: "row",
          alignItems: "center",
          gap: 4,
        },
        style,
      ]}
    >
      {typeof children === "string" ? (
        <Text
          style={[
            {
              fontSize: 11,
              fontFamily: Fonts.semiBold,
              letterSpacing: 0.1,
              color,
            },
            textStyle,
          ]}
        >
          {children}
        </Text>
      ) : (
        children
      )}
    </View>
  );
}
