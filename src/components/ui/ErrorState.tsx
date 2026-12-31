import React from "react";
import { useTranslation } from "react-i18next";
import { View, Text, Pressable } from "react-native";
import { AlertTriangle, RefreshCw } from "lucide-react-native";
import { useTheme } from "../../hooks/useTheme";

interface ErrorStateProps {
  title?: string;
  description?: string;
  onRetry?: () => void | Promise<void>;
  retryLabel?: string;
}

/**
 * Inline error panel used by list/detail screens when a fetch fails.
 * Keeps the screen chrome while explaining what happened and offering a retry.
 */
export function ErrorState({
  title,
  description,
  onRetry,
  retryLabel,
}: ErrorStateProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const retryText = retryLabel ?? t("common.tryAgain");
  return (
    <View
      accessibilityRole="alert"
      style={{
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
        gap: 12,
      }}
    >
      <View
        style={{
          width: 56,
          height: 56,
          borderRadius: 28,
          backgroundColor: colors.danger.DEFAULT + "20",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <AlertTriangle size={28} color={colors.strong.danger} />
      </View>
      <Text
        style={{
          fontSize: 16,
          fontWeight: "700",
          color: colors.text.primary,
          textAlign: "center",
        }}
      >
        {title ?? t("auth.somethingWrong")}
      </Text>
      {description ? (
        <Text
          style={{
            fontSize: 14,
            color: colors.text.secondary,
            textAlign: "center",
            maxWidth: 320,
          }}
        >
          {description}
        </Text>
      ) : null}
      {onRetry ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={retryText}
          onPress={onRetry}
          style={({ pressed }) => ({
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            paddingHorizontal: 16,
            paddingVertical: 10,
            borderRadius: 12,
            backgroundColor: colors.strong.primary,
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <RefreshCw size={16} color={colors.onStrong} />
          <Text style={{ color: colors.onStrong, fontWeight: "600", fontSize: 14 }}>
            {retryText}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
