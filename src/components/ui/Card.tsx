import React, { useRef, useCallback } from "react";
import { Animated, TouchableWithoutFeedback, type ViewStyle } from "react-native";
import { useTheme } from "../../hooks/useTheme";

interface Props {
  children: React.ReactNode;
  style?: ViewStyle;
  noPadding?: boolean;
  /** Override the default 16px internal padding with a custom number. */
  padding?: number;
  /** Elevated card uses a stronger pop shadow (e.g. banners, featured content) */
  elevated?: boolean;
  /** If provided, card is tappable with a spring bounce */
  onPress?: () => void;
}

/**
 * Design-system card: 22px radius, white surface, very soft ink shadow.
 * Adapts to light/dark mode automatically.
 */
export function Card({ children, style, noPadding = false, padding, elevated = false, onPress }: Props) {
  const { colors, shadows } = useTheme();
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const handlePressIn = useCallback(() => {
    if (!onPress) return;
    Animated.spring(scaleAnim, {
      toValue: 0.97,
      tension: 300,
      friction: 10,
      useNativeDriver: true,
    }).start();
  }, [scaleAnim, onPress]);

  const handlePressOut = useCallback(() => {
    Animated.spring(scaleAnim, {
      toValue: 1,
      tension: 200,
      friction: 8,
      useNativeDriver: true,
    }).start();
  }, [scaleAnim]);

  const shadowStyle = elevated
    ? {
        shadowColor: shadows.pop.shadowColor,
        shadowOffset: shadows.pop.shadowOffset,
        shadowOpacity: shadows.pop.shadowOpacity,
        shadowRadius: shadows.pop.shadowRadius,
        elevation: shadows.pop.elevation,
      }
    : {
        shadowColor: shadows.card.shadowColor,
        shadowOffset: shadows.card.shadowOffset,
        shadowOpacity: shadows.card.shadowOpacity,
        shadowRadius: shadows.card.shadowRadius,
        elevation: shadows.card.elevation,
      };

  const cardContent = (
    <Animated.View
      style={[
        {
          backgroundColor: colors.surface,
          borderRadius: 22,
          borderWidth: 0.5,
          borderColor: colors.borderSubtle,
          ...shadowStyle,
          transform: [{ scale: scaleAnim }],
        },
        !noPadding && { padding: padding ?? 16 },
        style,
      ]}
    >
      {children}
    </Animated.View>
  );

  if (onPress) {
    return (
      <TouchableWithoutFeedback
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
      >
        {cardContent}
      </TouchableWithoutFeedback>
    );
  }

  return (
    <TouchableWithoutFeedback onPressIn={handlePressIn} onPressOut={handlePressOut}>
      {cardContent}
    </TouchableWithoutFeedback>
  );
}
