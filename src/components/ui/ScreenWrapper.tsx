import React from "react";
import { View, type ViewStyle } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "../../hooks/useTheme";

interface Props {
  children: React.ReactNode;
  style?: ViewStyle;
  noPadding?: boolean;
  edges?: ("top" | "bottom" | "left" | "right")[];
  /** Extra bottom padding to clear the floating tab bar (default 100) */
  bottomPad?: number;
}

/**
 * Wraps screen content in a safe-area container with the warm paper background.
 * No decorative texture — surfaces stay calm per the design system.
 * Adds bottom padding to account for the floating pill tab bar.
 */
export function ScreenWrapper({
  children,
  style,
  noPadding = false,
  edges = ["top"],
  bottomPad = 100,
}: Props) {
  const { colors } = useTheme();

  return (
    <SafeAreaView
      edges={edges}
      style={[{ flex: 1, backgroundColor: colors.background }, style]}
    >
      <View
        style={[
          { flex: 1 },
          !noPadding && { paddingHorizontal: 20 },
          { paddingBottom: bottomPad },
        ]}
      >
        {children}
      </View>
    </SafeAreaView>
  );
}
