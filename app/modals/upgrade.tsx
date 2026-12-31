import React, { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
  Linking,
} from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { X, Check, Crown, Zap, BarChart3, Users, Sparkles } from "lucide-react-native";
import { Fonts } from "../../src/constants/fonts";
import { Button } from "../../src/components/ui";
import { useIAP, type HobioProPlan } from "../../src/hooks/useIAP";
import { useSubscription } from "../../src/hooks/useSubscription";
import { useToast } from "../../src/components/ui/Toast";
import { useTranslation } from "react-i18next";
import { useTheme } from "../../src/hooks/useTheme";

/**
 * Paywall — the only entry-point for buying / restoring Hobio Pro.
 *
 * Presents both subscription plans side-by-side, with the yearly plan marked
 * as the better value. Clicking "Subscribe" hands off to expo-iap which opens
 * Apple's native sheet; success → toast + refresh subscription + dismiss.
 *
 * "Restore Purchases" is a legal requirement on iOS for any subscription
 * paywall — users who reinstalled need a way to recover their entitlement
 * without paying again.
 */
export default function UpgradeModal() {
  const { colors, shadows } = useTheme();
  const router = useRouter();
  const { t } = useTranslation();
  const toast = useToast();
  const { isLoading: iapLoading, isAvailable, products, purchase, restorePurchases } = useIAP();
  const { isPro, refresh: refreshSubscription } = useSubscription();
  const [selectedPlan, setSelectedPlan] = useState<HobioProPlan>("yearly");
  const [submitting, setSubmitting] = useState(false);

  // Find product details by id so we can render the localized price string
  // pulled directly from StoreKit (currency + format are user-locale-correct).
  const monthlyProduct = products.find((p) => p.id === "hobio_pro_monthly");
  const yearlyProduct = products.find((p) => p.id === "hobio_pro_yearly");

  const handleSubscribe = async () => {
    setSubmitting(true);
    try {
      const result = await purchase(selectedPlan);
      if (result.success) {
        await refreshSubscription();
        toast.show(t("pro.purchaseSuccess"), "success");
        router.back();
      } else if (result.error && !/cancel/i.test(result.error)) {
        Alert.alert(t("common.error"), result.error);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRestore = async () => {
    setSubmitting(true);
    try {
      await restorePurchases();
      await refreshSubscription();
      // useSubscription's live subscription channel will trigger a re-render;
      // for the case where there was nothing to restore, surface a hint.
      setTimeout(() => {
        if (!isPro) {
          toast.show(t("pro.nothingToRestore"), "info");
        } else {
          toast.show(t("pro.restored"), "success");
          router.back();
        }
      }, 800);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={["top"]}>
      {/* Close button */}
      <View
        style={{
          flexDirection: "row",
          justifyContent: "flex-end",
          paddingHorizontal: 20,
          paddingTop: 8,
        }}
      >
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t("common.close")}
          onPress={() => router.back()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <X size={24} color={colors.text.primary} />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Hero */}
        <View style={{ alignItems: "center", marginTop: 16, marginBottom: 24 }}>
          <View
            style={{
              width: 72,
              height: 72,
              borderRadius: 20,
              backgroundColor: colors.strong.primary,
              alignItems: "center",
              justifyContent: "center",
              marginBottom: 16,
              ...shadows.card,
            }}
          >
            <Crown size={36} color={colors.onStrong} strokeWidth={2.2} />
          </View>
          <Text accessibilityRole="header"
            style={{
              fontSize: 30,
              fontFamily: Fonts.extraBold,
              color: colors.text.primary,
              textAlign: "center",
              letterSpacing: -0.5,
            }}
          >
            {t("pro.title")}
          </Text>
          <Text
            style={{
              fontSize: 16,
              color: colors.text.secondary,
              textAlign: "center",
              marginTop: 8,
              lineHeight: 22,
              maxWidth: 320,
            }}
          >
            {t("pro.subtitle")}
          </Text>
        </View>

        {/* Feature list */}
        <View style={{ marginBottom: 28, gap: 14 }}>
          <FeatureRow icon={<Users size={20} color={colors.strong.primary} />} text={t("pro.featureUnlimitedGroups")} />
          <FeatureRow icon={<Sparkles size={20} color={colors.strong.primary} />} text={t("pro.featureUnlimitedMembers")} />
          <FeatureRow icon={<BarChart3 size={20} color={colors.strong.primary} />} text={t("pro.featureAdvancedAnalytics")} />
          <FeatureRow icon={<Zap size={20} color={colors.strong.primary} />} text={t("pro.featurePrioritySupport")} />
        </View>

        {/* Plan selector */}
        <View style={{ gap: 12, marginBottom: 24 }}>
          <PlanCard
            selected={selectedPlan === "yearly"}
            onSelect={() => setSelectedPlan("yearly")}
            title={t("pro.planYearly")}
            price={yearlyProduct?.displayPrice ?? "€89.99"}
            cadence={t("pro.perYear")}
            badge={t("pro.badgeBestValue")}
            secondaryNote={t("pro.savePercent", { percent: 25 })}
          />
          <PlanCard
            selected={selectedPlan === "monthly"}
            onSelect={() => setSelectedPlan("monthly")}
            title={t("pro.planMonthly")}
            price={monthlyProduct?.displayPrice ?? "€9.99"}
            cadence={t("pro.perMonth")}
          />
        </View>

        {/* CTA */}
        {iapLoading ? (
          <View style={{ alignItems: "center", padding: 20 }}>
            <ActivityIndicator color={colors.strong.primary} />
          </View>
        ) : !isAvailable ? (
          <Text style={{ textAlign: "center", color: colors.strong.danger, marginBottom: 12 }}>
            {t("pro.notAvailableOnThisDevice")}
          </Text>
        ) : (
          <Button
            title={isPro ? t("pro.alreadySubscribed") : t("pro.subscribeCta")}
            onPress={handleSubscribe}
            loading={submitting}
            disabled={isPro || !isAvailable}
          />
        )}

        {/* Restore + legal links */}
        <View style={{ marginTop: 20, alignItems: "center", gap: 12 }}>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={handleRestore} disabled={submitting}>
            <Text style={{ fontSize: 14, fontWeight: "600", color: colors.strong.primary }}>
              {t("pro.restorePurchases")}
            </Text>
          </TouchableOpacity>
          <Text style={{ fontSize: 11, color: colors.text.secondary, textAlign: "center", lineHeight: 16, paddingHorizontal: 8 }}>
            {t("pro.legalDisclaimer")}
          </Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", columnGap: 16, rowGap: 8 }}>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => router.push("/(legal)/terms" as never)}>
              <Text style={{ fontSize: 12, color: colors.text.secondary, textDecorationLine: "underline" }}>
                {t("auth.termsLink")}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => router.push("/(legal)/privacy" as never)}>
              <Text style={{ fontSize: 12, color: colors.text.secondary, textDecorationLine: "underline" }}>
                {t("auth.privacyLink")}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => Linking.openURL("https://apps.apple.com/account/subscriptions")}>
              <Text style={{ fontSize: 12, color: colors.text.secondary, textDecorationLine: "underline" }}>
                {t("pro.manageSubscription")}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function FeatureRow({ icon, text }: { icon: React.ReactNode; text: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: 10,
          backgroundColor: colors.primary.light + "20",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {icon}
      </View>
      <Text style={{ flex: 1, fontSize: 15, fontFamily: Fonts.medium, color: colors.text.primary }}>
        {text}
      </Text>
      <Check size={18} color={colors.strong.secondary} strokeWidth={2.5} />
    </View>
  );
}

interface PlanCardProps {
  selected: boolean;
  onSelect: () => void;
  title: string;
  price: string;
  cadence: string;
  badge?: string;
  secondaryNote?: string;
}

function PlanCard({ selected, onSelect, title, price, cadence, badge, secondaryNote }: PlanCardProps) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityState={{ selected: selected }}
      onPress={onSelect}
      activeOpacity={0.7}
      style={{
        borderWidth: 2,
        borderColor: selected ? colors.primary.DEFAULT : colors.border,
        borderRadius: 16,
        padding: 16,
        backgroundColor: colors.surface,
        position: "relative",
      }}
    >
      {badge && (
        <View
          style={{
            position: "absolute",
            top: -10,
            right: 16,
            backgroundColor: colors.strong.primary,
            paddingHorizontal: 10,
            paddingVertical: 4,
            borderRadius: 999,
          }}
        >
          <Text style={{ color: colors.onStrong, fontSize: 10, fontWeight: "800", letterSpacing: 0.5 }}>
            {badge.toUpperCase()}
          </Text>
        </View>
      )}
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 16, fontFamily: Fonts.bold, color: colors.text.primary }}>
            {title}
          </Text>
          {secondaryNote && (
            <Text style={{ fontSize: 13, color: colors.strong.secondary, fontWeight: "600", marginTop: 2 }}>
              {secondaryNote}
            </Text>
          )}
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <Text style={{ fontSize: 20, fontFamily: Fonts.extraBold, color: colors.text.primary }}>
            {price}
          </Text>
          <Text style={{ fontSize: 12, color: colors.text.secondary }}>{cadence}</Text>
        </View>
        <View
          style={{
            width: 22,
            height: 22,
            borderRadius: 11,
            borderWidth: 2,
            borderColor: selected ? colors.primary.DEFAULT : colors.border,
            backgroundColor: selected ? colors.strong.primary : "transparent",
            alignItems: "center",
            justifyContent: "center",
            marginLeft: 12,
          }}
        >
          {selected && <Check size={14} color={colors.onStrong} strokeWidth={3} />}
        </View>
      </View>
    </TouchableOpacity>
  );
}
