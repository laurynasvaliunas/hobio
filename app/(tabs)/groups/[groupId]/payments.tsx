import React from "react";
import { useTranslation } from "react-i18next";
import { View, Text, TouchableOpacity, FlatList } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  ArrowLeft,
  DollarSign,
  Check,
  Clock,
  TrendingUp,
} from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Card, Avatar, Badge, EmptyState } from "../../../../src/components/ui";
import { useGroupStore } from "../../../../src/stores/groupStore";
import { useAuthStore } from "../../../../src/stores/authStore";
import { useMembers } from "../../../../src/hooks/useMembers";
import { usePayments, type PaymentRecord } from "../../../../src/hooks/usePayments";
import { formatCurrency } from "../../../../src/lib/helpers";
import { format } from "date-fns";
import { useTheme } from "../../../../src/hooks/useTheme";

function PaymentRow({
  record,
  isOrganizer,
  onToggle,
}: {
  record: PaymentRecord;
  isOrganizer: boolean;
  onToggle: () => void;
}) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const isPaid = record.status === "paid";

  return (
    <Card style={{ marginBottom: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Avatar name={record.memberName} size={40} />
        <View style={{ flex: 1 }}>
          <Text
            style={{
              fontSize: 16,
              fontWeight: "600",
              color: colors.text.primary,
            }}
          >
            {record.memberName}
          </Text>
          <Text style={{ fontSize: 13, color: colors.text.secondary }}>
            {formatCurrency(record.amount, record.currency)}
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
              gap: 6,
              paddingHorizontal: 14,
              paddingVertical: 8,
              borderRadius: 10,
              backgroundColor: isPaid
                ? colors.secondary.DEFAULT + "20"
                : colors.danger.DEFAULT + "15",
              borderWidth: 1.5,
              borderColor: isPaid
                ? colors.secondary.DEFAULT
                : colors.danger.DEFAULT + "40",
            }}
          >
            {isPaid ? (
              <Check size={16} color={colors.strong.secondary} strokeWidth={2.5} />
            ) : (
              <Clock size={16} color={colors.strong.danger} />
            )}
            <Text
              style={{
                fontSize: 13,
                fontWeight: "700",
                color: isPaid ? colors.strong.secondary : colors.strong.danger,
              }}
            >
              {isPaid ? t("common.paid") : t("common.unpaid")}
            </Text>
          </TouchableOpacity>
        ) : (
          <Badge
            label={isPaid ? t("common.paid") : t("common.unpaid")}
            variant={isPaid ? "secondary" : "danger"}
            size="md"
          />
        )}
      </View>
    </Card>
  );
}

export default function PaymentsScreen() {
  const { colors } = useTheme();
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const router = useRouter();
  const { t } = useTranslation();
  const profile = useAuthStore((s) => s.profile);
  const { groups } = useGroupStore();
  const group = groups.find((g) => g.id === groupId);
  const isOrganizer = profile?.role === "organizer";

  const { members } = useMembers(groupId);
  const { records, togglePaid, stats, currentMonth } = usePayments(
    members,
    group?.price_per_month ?? null,
    group?.currency ?? "EUR"
  );

  const monthLabel = format(new Date(currentMonth + "-01"), "LLLL yyyy");

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: colors.background }}
      edges={["top"]}
    >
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
          <Text accessibilityRole="header"
            style={{ fontSize: 20, fontWeight: "700", color: colors.text.primary }}
          >
            {t("payments.title")}
          </Text>
          <Text style={{ fontSize: 13, color: colors.text.secondary }}>
            {group?.name} - {monthLabel}
          </Text>
        </View>
      </View>

      {/* Stats cards */}
      {isOrganizer && stats.totalMembers > 0 && (
        <View
          style={{
            flexDirection: "row",
            gap: 10,
            paddingHorizontal: 20,
            marginBottom: 16,
          }}
        >
          <Card style={{ flex: 1, alignItems: "center", paddingVertical: 14 }}>
            <Text
              style={{
                fontSize: 24,
                fontWeight: "800",
                color: colors.strong.secondary,
              }}
            >
              {stats.paidCount}
            </Text>
            <Text style={{ fontSize: 12, color: colors.text.secondary, marginTop: 2 }}>
              {t("common.paid")}
            </Text>
          </Card>
          <Card style={{ flex: 1, alignItems: "center", paddingVertical: 14 }}>
            <Text
              style={{
                fontSize: 24,
                fontWeight: "800",
                color: colors.strong.danger,
              }}
            >
              {stats.unpaidCount}
            </Text>
            <Text style={{ fontSize: 12, color: colors.text.secondary, marginTop: 2 }}>
              {t("common.unpaid")}
            </Text>
          </Card>
          <Card style={{ flex: 1, alignItems: "center", paddingVertical: 14 }}>
            <TrendingUp size={20} color={colors.strong.primary} />
            <Text
              style={{
                fontSize: 14,
                fontWeight: "700",
                color: colors.text.primary,
                marginTop: 4,
              }}
            >
              {formatCurrency(stats.totalCollected, stats.currency)}
            </Text>
            <Text style={{ fontSize: 11, color: colors.text.secondary }}>
              {t("payments.ofTotal", { amount: formatCurrency(stats.totalExpected, stats.currency) })}
            </Text>
          </Card>
        </View>
      )}

      {/* Payment list */}
      <FlatList
        data={records}
        keyExtractor={(item) => item.memberId}
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingBottom: 32,
          ...(records.length === 0 ? { flex: 1 } : {}),
        }}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => (
          <PaymentRow
            record={item}
            isOrganizer={isOrganizer ?? false}
            onToggle={() => togglePaid(item.memberId)}
          />
        )}
        ListEmptyComponent={
          <EmptyState
            icon={
              <DollarSign size={36} color={colors.strong.primary} strokeWidth={1.5} />
            }
            title={t("groups.noPaymentTitle")}
            description={t("groups.noPaymentDesc")}
          />
        }
      />
    </SafeAreaView>
  );
}
