import React, { useMemo, useEffect, useRef } from "react";
import { AccessibilityInfo, View, Text, Animated, TouchableOpacity } from "react-native";
import { Check, X, AlertTriangle, Info } from "lucide-react-native";
import type { ThemeColors } from "../../constants/colors";
import { Fonts } from "../../constants/fonts";
import { create } from "zustand";
import { useTheme } from "../../hooks/useTheme";

type ToastVariant = "success" | "error" | "warning" | "info";

interface ToastData {
  id: string;
  message: string;
  variant: ToastVariant;
  duration?: number;
}

interface ToastStore {
  toasts: ToastData[];
  show: (message: string, variant?: ToastVariant, duration?: number) => void;
  dismiss: (id: string) => void;
}

export const useToast = create<ToastStore>((set) => ({
  toasts: [],
  show: (message, variant = "success", duration = 3000) => {
    const id = Date.now().toString();
    set((s) => ({ toasts: [...s.toasts, { id, message, variant, duration }] }));
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, duration);
  },
  dismiss: (id) => {
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
  },
}));

const makeVariantConfig = (colors: ThemeColors) => ({
  success: { color: colors.strong.secondary, Icon: Check },
  error: { color: colors.strong.danger, Icon: X },
  warning: { color: colors.strong.warning, Icon: AlertTriangle },
  info: { color: colors.strong.primary, Icon: Info },
});

function ToastItem({ toast, onDismiss }: { toast: ToastData; onDismiss: () => void }) {
  const { colors } = useTheme();
  const VARIANT_CONFIG = useMemo(() => makeVariantConfig(colors), [colors]);
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(-20)).current;
  const config = VARIANT_CONFIG[toast.variant];

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(toast.message);
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 250,
        useNativeDriver: true,
      }),
      Animated.spring(translateY, {
        toValue: 0,
        useNativeDriver: true,
        tension: 80,
        friction: 10,
      }),
    ]).start();

    // Fade out before removal
    const timer = setTimeout(() => {
      Animated.timing(opacity, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }).start();
    }, (toast.duration ?? 3000) - 300);

    return () => clearTimeout(timer);
  }, []);

  return (
    <Animated.View
      style={{
        opacity,
        transform: [{ translateY }],
        marginBottom: 8,
      }}
    >
      <TouchableOpacity
        accessibilityRole="button"
        onPress={onDismiss}
        activeOpacity={0.9}
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          backgroundColor: colors.surfaceElevated,
          borderLeftWidth: 3,
          borderLeftColor: config.color,
          borderRadius: 20,
          paddingHorizontal: 16,
          paddingVertical: 14,
          shadowColor: "#000",
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.1,
          shadowRadius: 8,
          elevation: 4,
        }}
      >
        <config.Icon size={18} color={config.color} strokeWidth={2.5} />
        <Text
          style={{
            flex: 1,
            fontSize: 14,
            fontFamily: Fonts.semiBold,
            color: colors.text.primary,
          }}
        >
          {toast.message}
        </Text>
      </TouchableOpacity>
    </Animated.View>
  );
}

/**
 * Place this component in the root layout to show toasts globally.
 */
export function ToastContainer() {
  const { toasts, dismiss } = useToast();

  if (toasts.length === 0) return null;

  return (
    <View
      style={{
        position: "absolute",
        top: 60,
        left: 16,
        right: 16,
        zIndex: 9999,
      }}
      pointerEvents="box-none"
    >
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} onDismiss={() => dismiss(toast.id)} />
      ))}
    </View>
  );
}
