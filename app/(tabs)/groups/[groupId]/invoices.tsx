import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  Alert,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  ArrowLeft,
  DollarSign,
  Check,
  Clock,
  TrendingUp,
  RefreshCw,
  AlertTriangle,
  Receipt,
} from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Card, Avatar, Badge, Button, EmptyState } from "../../../../src/components/ui";
import { useToast } from "../../../../src/components/ui/Toast";
import { useGroupStore } from "../../../../src/stores/groupStore";
import { useAuthStore } from "../../../../src/stores/authStore";
import { useMembers } from "../../../../src/hooks/useMembers";
import type { Organization } from "../../../../src/types/database.types";
import { useInvoices, type InvoiceWithMember } from "../../../../src/hooks/useInvoices";
import { formatCurrency, formatDate } from "../../../../src/lib/helpers";
import { useTheme } from "../../../../src/hooks/useTheme";

interface RevenueChartProps {
  stats: ReturnType<typeof useInvoices>["stats"];
}

function RevenueChart({ stats }: RevenueChartProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const paidPercent = stats.totalExpected > 0
    ? (stats.totalReceived / stats.totalExpected) * 100
    : 0;

  return (
    <Card style={{ marginBottom: 16 }}>
      <Text style={{ fontSize: 15, fontWeight: "700", color: colors.text.primary, marginBottom: 16 }}>
        {t("payments.revenueOverview")}
      </Text>

      {/* Bar chart representation */}
      <View style={{ marginBottom: 16 }}>
        <View
          style={{
            height: 28,
            borderRadius: 14,
            backgroundColor: colors.border,
            overflow: "hidden",
            flexDirection: "row",
          }}
        >
          <View
            style={{
              width: `${Math.min(paidPercent, 100)}%`,
              height: "100%",
              backgroundColor: colors.strong.secondary,
              borderRadius: 14,
            }}
          />
        </View>
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            marginTop: 8,
          }}
        >
          <Text style={{ fontSize: 12, color: colors.text.secondary }}>
            {t("payments.collected", { amount: formatCurrency(stats.totalReceived, "EUR") })}
          </Text>
          <Text style={{ fontSize: 12, color: colors.text.secondary }}>
            {t("payments.expected", { amount: formatCurrency(stats.totalExpected, "EUR") })}
          </Text>
        </View>
      </View>

      {/* Stat grid */}
      <View style={{ flexDirection: "row", gap: 10 }}>
        <View
          style={{
            flex: 1,
            backgroundColor: colors.secondary.DEFAULT + "15",
            borderRadius: 12,
            padding: 12,
            alignItems: "center",
          }}
        >
          <Text style={{ fontSize: 22, fontWeight: "800", color: colors.strong.secondary }}>
            {stats.paidCount}
          </Text>
          <Text style={{ fontSize: 11, color: colors.text.secondary, marginTop: 2 }}>{t("common.paid")}</Text>
        </View>
        <View
          style={{
            flex: 1,
            backgroundColor: colors.warning.DEFAULT + "20",
            borderRadius: 12,
            padding: 12,
            alignItems: "center",
          }}
        >
          <Text style={{ fontSize: 22, fontWeight: "800", color: colors.strong.warning }}>
            {stats.unpaidCount}
          </Text>
          <Text style={{ fontSize: 11, color: colors.text.secondary, marginTop: 2 }}>{t("common.unpaid")}</Text>
        </View>
        <View
          style={{
            flex: 1,
            backgroundColor: colors.primary.light + "15",
            borderRadius: 12,
            padding: 12,
            alignItems: "center",
          }}
        >
          <Text style={{ fontSize: 22, fontWeight: "800", color: colors.strong.primary }}>
            {stats.collectionRate}%
          </Text>
          <Text style={{ fontSize: 11, color: colors.text.secondary, marginTop: 2 }}>{t("payments.rate")}</Text>
        </View>
      </View>
    </Card>
  );
}

interface InvoiceRowProps {
  invoice: InvoiceWithMember;
  isOrganizer: boolean;
  onToggle: () => void;
}

function InvoiceRow({ invoice, isOrganizer, onToggle }: InvoiceRowProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const isPaid = invoice.status === "paid";
  const isOverdue = invoice.status === "overdue";

  return (
    <Card style={{ marginBottom: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Avatar name={invoice.memberName ?? "?"} size={40} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 16, fontWeight: "600", color: colors.text.primary }}>
            {invoice.memberName}
          </Text>
          <Text style={{ fontSize: 13, color: colors.text.secondary }}>
            {formatCurrency(invoice.amount, invoice.currency)} · {invoice.period_start} → {invoice.period_end}
          </Text>
        </View>

        {isOrganizer ? (
          <TouchableOpacity
            accessibilityRole="button"
            onPress={onToggle}
            activeOpacity={0.7}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 5,
              paddingHorizontal: 14,
              paddingVertical: 8,
              borderRadius: 10,
              backgroundColor: isPaid
                ? colors.secondary.DEFAULT + "20"
                : isOverdue
                ? colors.danger.DEFAULT + "15"
                : colors.warning.DEFAULT + "20",
              borderWidth: 1.5,
              borderColor: isPaid
                ? colors.secondary.DEFAULT
                : isOverdue
                ? colors.danger.DEFAULT + "40"
                : colors.warning.dark + "40",
            }}
          >
            {isPaid ? (
              <Check size={15} color={colors.strong.secondary} strokeWidth={2.5} />
            ) : isOverdue ? (
              <AlertTriangle size={15} color={colors.strong.danger} />
            ) : (
              <Clock size={15} color={colors.strong.warning} />
            )}
            <Text
              style={{
                fontSize: 13,
                fontWeight: "700",
                color: isPaid
                  ? colors.strong.secondary
                  : isOverdue
                  ? colors.strong.danger
                  : colors.strong.warning,
              }}
            >
              {isPaid ? t("common.paid") : isOverdue ? t("groups.overdue") : t("common.unpaid")}
            </Text>
          </TouchableOpacity>
        ) : (
          <Badge
            label={isPaid ? t("common.paid") : isOverdue ? t("groups.overdue") : t("common.unpaid")}
            variant={isPaid ? "secondary" : isOverdue ? "danger" : "warning"}
            size="md"
          />
        )}
      </View>
    </Card>
  );
}

export default function InvoicesScreen() {
  const { colors } = useTheme();
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const router = useRouter();
  const { t } = useTranslation();
  const { groups, organizations } = useGroupStore();
  const profile = useAuthStore((s) => s.profile);
  const toast = useToast();
  const group = groups.find((g) => g.id === groupId);

  // Only the group's org owner can generate invoices and see all billing data
  const isGroupOwner = !!group && organizations.some(
    (org: Organization) => org.id === group.organization_id
  );
  const isOrganizer = isGroupOwner;

  const { members } = useMembers(groupId);
  const {
    invoices,
    isLoading,
    generateInvoices,
    markPaid,
    markUnpaid,
    stats,
  } = useInvoices(groupId, members);

  const [generating, setGenerating] = useState(false);

  const handleGenerate = async () => {
    if (!group) return;
    setGenerating(true);
    try {
      const count = await generateInvoices(
        group.price_per_month ?? 0,
        group.currency,
        "monthly"
      );
      if (count > 0) {
        toast.show(t("payments.generated", { count }));
      } else {
        toast.show(t("groups.invoicesExist"), "info");
      }
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : t("groups.generationFailed");
      Alert.alert(t("common.error"), msg);
    } finally {
      setGenerating(false);
    }
  };

  const handleToggle = async (invoice: InvoiceWithMember) => {
    if (!profile) return;
    try {
      if (invoice.status === "paid") {
        await markUnpaid(invoice.id);
        toast.show(t("groups.markedUnpaid"));
      } else {
        await markPaid(invoice.id, profile.id);
        toast.show(t("groups.markedPaid"));
      }
    } catch {
      toast.show(t("groups.paymentUpdateFailed"), "error");
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={["top"]}>
      {/* Header */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: 20,
          paddingVertical: 14,
          gap: 14,
        }}
      >
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t("common.back")}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          onPress={() => router.back()}>
          <ArrowLeft size={24} color={colors.text.primary} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header" style={{ fontSize: 20, fontWeight: "700", color: colors.text.primary }}>
            {t("groups.billing")}
          </Text>
          <Text style={{ fontSize: 13, color: colors.text.secondary }}>
            {group?.name}
          </Text>
        </View>
      </View>

      <FlatList
        data={invoices}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingBottom: 32,
          ...(invoices.length === 0 && !isOrganizer ? { flex: 1 } : {}),
        }}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          isOrganizer ? (
            <View>
              <RevenueChart stats={stats} />
              <Button
                title={t("groups.generateInvoices")}
                onPress={handleGenerate}
                loading={generating}
                variant="secondary"
                icon={<RefreshCw size={16} color={colors.onStrong} />}
                size="sm"
                style={{ marginBottom: 16 }}
              />
            </View>
          ) : null
        }
        renderItem={({ item }) => (
          <InvoiceRow
            invoice={item}
            isOrganizer={isOrganizer ?? false}
            onToggle={() => handleToggle(item)}
          />
        )}
        ListEmptyComponent={
          isLoading ? null : (
            <EmptyState
              icon={<Receipt size={36} color={colors.strong.primary} strokeWidth={1.5} />}
              title={t("groups.noInvoicesTitle")}
              description={
                isOrganizer
                  ? t("payments.emptyOrganizer")
                  : t("payments.emptyParticipant")
              }
            />
          )
        }
      />
    </SafeAreaView>
  );
}
