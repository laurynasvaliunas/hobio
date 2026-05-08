import React, { useRef, useCallback } from "react";
import {
  TouchableWithoutFeedback,
  Animated,
  Text,
  ActivityIndicator,
  View,
  type ViewStyle,
  type TextStyle,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Colors, Shadows, BRAND_GRADIENT, BRAND_GRADIENT_COORDS } from "../../constants/colors";
import { Fonts } from "../../constants/fonts";

interface Props {
  title: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "outline" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
  disabled?: boolean;
  loading?: boolean;
  icon?: React.ReactNode;
  style?: ViewStyle;
  textStyle?: TextStyle;
  fullWidth?: boolean;
}

export function Button({
  title,
  onPress,
  variant = "primary",
  size = "md",
  disabled = false,
  loading = false,
  icon,
  style,
  textStyle,
  fullWidth = true,
}: Props) {
  const isDisabled = disabled || loading;
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const handlePressIn = useCallback(() => {
    Animated.spring(scaleAnim, {
      toValue: 0.96,
      tension: 300,
      friction: 10,
      useNativeDriver: true,
    }).start();
  }, [scaleAnim]);

  const handlePressOut = useCallback(() => {
    Animated.spring(scaleAnim, {
      toValue: 1,
      tension: 200,
      friction: 8,
      useNativeDriver: true,
    }).start();
  }, [scaleAnim]);

  const sizeStyles: Record<string, ViewStyle> = {
    sm: { height: 40, paddingHorizontal: 16, borderRadius: 999 },
    md: { height: 52, paddingHorizontal: 24, borderRadius: 999 },
    lg: { height: 56, paddingHorizontal: 32, borderRadius: 999 },
  };

  const variantStyles: Record<string, ViewStyle> = {
    primary: {
      // Will be overridden by LinearGradient wrapper
      backgroundColor: Colors.primary.DEFAULT,
      shadowColor: "#7B2CFF",
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.35,
      shadowRadius: 20,
      elevation: 8,
    },
    secondary: {
      backgroundColor: Colors.secondary.DEFAULT,
      shadowColor: Colors.secondary.DEFAULT,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.28,
      shadowRadius: 12,
      elevation: 6,
    },
    outline: {
      backgroundColor: "transparent",
      borderWidth: 1.5,
      borderColor: Colors.primary.DEFAULT,
    },
    ghost: {
      backgroundColor: "transparent",
    },
    danger: {
      backgroundColor: Colors.danger.DEFAULT,
      shadowColor: Colors.danger.DEFAULT,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.30,
      shadowRadius: 12,
      elevation: 6,
    },
  };

  const textVariantStyles: Record<string, TextStyle> = {
    primary:   { color: "#FFFFFF", fontFamily: Fonts.bold },
    secondary: { color: "#FFFFFF", fontFamily: Fonts.bold },
    outline:   { color: Colors.primary.DEFAULT, fontFamily: Fonts.semiBold },
    ghost:     { color: Colors.primary.DEFAULT, fontFamily: Fonts.medium },
    danger:    { color: "#FFFFFF", fontFamily: Fonts.bold },
  };

  const textSizeStyles: Record<string, TextStyle> = {
    sm: { fontSize: 14 },
    md: { fontSize: 16 },
    lg: { fontSize: 18 },
  };

  const innerContent = loading ? (
    <ActivityIndicator
      color={variant === "outline" || variant === "ghost" ? Colors.primary.DEFAULT : "#FFFFFF"}
      size="small"
    />
  ) : (
    <>
      {icon}
      <Text style={[textVariantStyles[variant], textSizeStyles[size], textStyle]}>
        {title}
      </Text>
    </>
  );

  const containerStyle: ViewStyle = {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    ...(fullWidth ? { width: "100%" } : {}),
    ...sizeStyles[size],
  };

  return (
    <TouchableWithoutFeedback
      onPress={isDisabled ? undefined : onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      accessibilityRole="button"
      accessibilityLabel={title}
    >
      <Animated.View
        style={[
          { transform: [{ scale: scaleAnim }] },
          isDisabled && { opacity: 0.5 },
          style,
        ]}
      >
        {variant === "primary" ? (
          <LinearGradient
            colors={[...BRAND_GRADIENT]}
            start={BRAND_GRADIENT_COORDS.start}
            end={BRAND_GRADIENT_COORDS.end}
            style={[containerStyle, sizeStyles[size], { borderRadius: 999 }]}
          >
            {innerContent}
          </LinearGradient>
        ) : (
          <View style={[containerStyle, variantStyles[variant]]}>
            {innerContent}
          </View>
        )}
      </Animated.View>
    </TouchableWithoutFeedback>
  );
}
