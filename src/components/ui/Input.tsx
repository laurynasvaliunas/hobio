import React, { useState } from "react";
import {
  View,
  TextInput,
  Text,
  TouchableOpacity,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import { Eye, EyeOff, Check, AlertCircle } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { useTheme } from "../../hooks/useTheme";
import { Fonts } from "../../constants/fonts";

interface Props extends TextInputProps {
  label?: string;
  error?: string;
  success?: string;
  hint?: string;
  icon?: React.ReactNode;
  containerStyle?: ViewStyle;
}

export function Input({
  label,
  error,
  success,
  hint,
  icon,
  containerStyle,
  secureTextEntry,
  autoCorrect = false,
  ...rest
}: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [focused, setFocused] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const borderColor = error
    ? colors.danger.DEFAULT
    : success
    ? colors.secondary.DEFAULT
    : focused
    ? colors.primary.DEFAULT
    : colors.border;

  const feedbackMessage = error || success || hint;
  const feedbackColor = error
    ? colors.strong.danger
    : success
    ? colors.strong.secondary
    : colors.text.secondary;

  return (
    <View style={[{ width: "100%", gap: 6 }, containerStyle]}>
      {label && (
        <Text
          style={{
            fontSize: 14,
            fontFamily: Fonts.medium,
            color: colors.text.primary,
            marginLeft: 4,
          }}
        >
          {label}
        </Text>
      )}
      <View
        style={{
          flexDirection: "row",
          alignItems: rest.multiline ? "flex-start" : "center",
          ...(rest.multiline ? { minHeight: 96, paddingVertical: 14 } : { height: 52 }),
          borderWidth: 1.5,
          borderColor,
          borderRadius: 16,
          backgroundColor: colors.surface,
          paddingHorizontal: 16,
          gap: 12,
        }}
      >
        {icon && <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>{icon}</View>}
        <TextInput
          accessibilityLabel={label}
          accessibilityHint={error ?? hint}
          {...rest}
          autoCorrect={autoCorrect}
          secureTextEntry={secureTextEntry && !showPassword}
          onFocus={(e) => {
            setFocused(true);
            rest.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            rest.onBlur?.(e);
          }}
          placeholderTextColor={colors.text.secondary}
          style={[
            {
              flex: 1,
              // Required in row layouts so the field keeps a real width and receives taps on iOS
              minWidth: 0,
              fontSize: 16,
              fontFamily: Fonts.regular,
              color: colors.text.primary,
              ...(rest.multiline ? { minHeight: 64, textAlignVertical: "top" as const } : { height: "100%" as const }),
            },
            rest.style,
          ]}
        />
        {secureTextEntry && (
          <TouchableOpacity
            style={{ flexShrink: 0 }}
            onPress={() => setShowPassword(!showPassword)}
            accessibilityRole="button"
            accessibilityLabel={showPassword ? t("common.hidePassword") : t("common.showPassword")}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            {showPassword ? (
              <EyeOff size={20} color={colors.text.secondary} />
            ) : (
              <Eye size={20} color={colors.text.secondary} />
            )}
          </TouchableOpacity>
        )}
        {!secureTextEntry && error && (
          <AlertCircle size={18} color={colors.strong.danger} />
        )}
        {!secureTextEntry && success && !error && (
          <Check size={18} color={colors.strong.secondary} strokeWidth={2.5} />
        )}
      </View>
      {feedbackMessage && (
        <Text
          accessibilityLiveRegion="polite"
          style={{
            fontSize: 12,
            color: feedbackColor,
            marginLeft: 4,
          }}
        >
          {feedbackMessage}
        </Text>
      )}
    </View>
  );
}
