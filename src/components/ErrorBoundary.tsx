import i18n from "../i18n";
import React from "react";
import { View, Text, Pressable } from "react-native";
import { createLogger } from "../lib/logger";
import { useTheme } from "../hooks/useTheme";

const log = createLogger("ErrorBoundary");

interface Props {
  children: React.ReactNode;
  fallback?: (error: Error, reset: () => void) => React.ReactNode;
  scope?: string;
}

interface State {
  error: Error | null;
}

/**
 * Top-level React error boundary. Catches render/lifecycle errors, reports to
 * Sentry if it is loaded, and shows a reload CTA.
 *
 * Does not catch: event handlers, async errors, or errors thrown inside
 * setTimeout/setInterval. Those must be wrapped manually.
 */
export class ErrorBoundary extends React.Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    log.error(`Render error in ${this.props.scope ?? "root"}`, {
      name: error.name,
      message: error.message,
      componentStack: info.componentStack,
    });
    try {
      const Sentry = require("@sentry/react-native");
      if (Sentry && typeof Sentry.captureException === "function") {
        Sentry.captureException(error, {
          tags: { boundary: this.props.scope ?? "root" },
        });
      }
    } catch {
      // Sentry not installed in this environment — safe to ignore.
    }
  }

  reset = () => this.setState({ error: null });

  render() {
    if (this.state.error) {
      if (this.props.fallback) return this.props.fallback(this.state.error, this.reset);
      return <DefaultFallback error={this.state.error} reset={this.reset} />;
    }
    return this.props.children;
  }
}

function DefaultFallback({ error, reset }: { error: Error; reset: () => void }) {
  // Safe here: the theme lives in a store, not in a provider that may have crashed.
  const { colors } = useTheme();
  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
        backgroundColor: colors.background,
      }}
    >
      <Text
        style={{
          fontSize: 20,
          fontWeight: "700",
          color: colors.text.primary,
          marginBottom: 8,
          textAlign: "center",
        }}
      >
        {i18n.t("auth.somethingWrong")}
      </Text>
      <Text
        style={{
          fontSize: 14,
          color: colors.text.secondary,
          marginBottom: 24,
          textAlign: "center",
        }}
      >
        {__DEV__ ? error.message : i18n.t("common.errorRetry")}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={i18n.t("common.tryAgain")}
        onPress={reset}
        style={{
          backgroundColor: colors.strong.primary,
          paddingHorizontal: 24,
          paddingVertical: 14,
          borderRadius: 12,
        }}
      >
        <Text style={{ color: colors.onStrong, fontWeight: "700", fontSize: 16 }}>
          {i18n.t("common.tryAgain")}
        </Text>
      </Pressable>
    </View>
  );
}
