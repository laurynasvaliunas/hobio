import React, { useState, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { View, Text, FlatList, TouchableOpacity, Alert, SectionList, RefreshControl } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  ArrowLeft,
  UserPlus,
  Check,
  X,
  Shield,
} from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { SafeAreaView } from "react-native-safe-area-context";
import { Card, Avatar, Badge, EmptyState } from "../../../../src/components/ui";
import { useGroupStore } from "../../../../src/stores/groupStore";
import { useAuthStore } from "../../../../src/stores/authStore";
import { useMembers, type MemberWithDetails } from "../../../../src/hooks/useMembers";
import type { Organization } from "../../../../src/types/database.types";
import { useTheme } from "../../../../src/hooks/useTheme";

interface MemberRowProps {
  member: MemberWithDetails;
  isGroupOwner: boolean;
  onApprove?: () => void;
  onReject?: () => void;
  onRemove?: () => void;
}

function MemberRow({ member, isGroupOwner, onApprove, onReject, onRemove }: MemberRowProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const name =
    member.profile?.full_name ?? member.child?.full_name ?? t("common.unknown");
  const email = member.profile?.email;
  const isPending = member.status === "pending";

  return (
    <Card style={{ marginBottom: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <Avatar
          name={name}
          imageUrl={member.profile?.avatar_url ?? member.child?.avatar_url}
          size={44}
        />
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Text
              style={{
                fontSize: 16,
                fontWeight: "600",
                color: colors.text.primary,
              }}
            >
              {name}
            </Text>
            {member.child && (
              <Badge label={t("common.child")} variant="neutral" />
            )}
          </View>
          {/* Email is sensitive — only shown to the group owner */}
          {isGroupOwner && email && (
            <Text
              style={{
                fontSize: 13,
                color: colors.text.secondary,
                marginTop: 1,
              }}
            >
              {email}
            </Text>
          )}
        </View>

        {isPending && isGroupOwner ? (
          <View style={{ flexDirection: "row", gap: 8 }}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={t("groups.approveMember", { name })}
              onPress={onApprove}
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                backgroundColor: colors.secondary.DEFAULT + "20",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Check size={18} color={colors.strong.secondary} strokeWidth={3} />
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={t("groups.rejectMember", { name })}
              onPress={onReject}
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                backgroundColor: colors.danger.DEFAULT + "15",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <X size={18} color={colors.strong.danger} strokeWidth={3} />
            </TouchableOpacity>
          </View>
        ) : isPending ? (
          <Badge label={t("common.pending")} variant="warning" />
        ) : (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            {member.role === "assistant" && (
              <Shield size={16} color={colors.strong.primary} />
            )}
            <Badge
              label={member.role === "assistant" ? t("common.assistant") : t("groups.memberBadge")}
              variant={member.role === "assistant" ? "primary" : "neutral"}
            />
          </View>
        )}
      </View>
    </Card>
  );
}

export default function MembersScreen() {
  const { colors } = useTheme();
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const router = useRouter();
  const { t } = useTranslation();
  const { groups, organizations } = useGroupStore();
  const profile = useAuthStore((s) => s.profile);
  const group = groups.find((g) => g.id === groupId);

  // Ownership check: current user must own the org that owns this group
  const isGroupOwner = !!group && organizations.some(
    (org: Organization) => org.id === group.organization_id
  );

  const {
    members,
    pendingMembers,
    isLoading,
    approveMember,
    rejectMember,
    removeMember,
    totalActive,
    fetchMembers,
  } = useMembers(groupId);

  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchMembers();
    setRefreshing(false);
  }, [fetchMembers]);

  const handleApprove = async (memberId: string, memberName: string) => {
    try {
      await approveMember(memberId);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert(t("groups.approveTitle"), t("groups.approveBody", { name: memberName }));
    } catch {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert(t("common.error"), t("groups.approveFailed"));
    }
  };

  const handleReject = (memberId: string, memberName: string) => {
    Alert.alert(t("groups.rejectTitle"), t("groups.rejectBody", { name: memberName }), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("common.reject"),
        style: "destructive",
        onPress: async () => {
          try {
            await rejectMember(memberId);
          } catch {
            Alert.alert(t("common.error"), t("groups.rejectFailed"));
          }
        },
      },
    ]);
  };

  const sections = [
    ...(pendingMembers.length > 0
      ? [{ title: t("groups.pendingApproval", { count: pendingMembers.length }), data: pendingMembers }]
      : []),
    ...(members.length > 0
      ? [{ title: t("groups.activeMembersCount", { count: totalActive }), data: members }]
      : []),
  ];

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
          onPress={() => router.back()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <ArrowLeft size={24} color={colors.text.primary} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header"
            style={{
              fontSize: 20,
              fontWeight: "700",
              color: colors.text.primary,
            }}
          >
            {t("groups.members")}
          </Text>
          <Text style={{ fontSize: 13, color: colors.text.secondary }}>
            {group?.name} {totalActive > 0 ? `(${totalActive})` : ""}
          </Text>
        </View>
      </View>

      {sections.length === 0 && !isLoading ? (
        <EmptyState
          icon={<UserPlus size={36} color={colors.strong.primary} strokeWidth={1.5} />}
          title={t("groups.noMembersTitle")}
          description={t("groups.noMembersDesc")}
        />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 32 }}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.primary.DEFAULT}
              colors={[colors.primary.DEFAULT]}
            />
          }
          renderSectionHeader={({ section }) => (
            <Text
              style={{
                fontSize: 14,
                fontWeight: "600",
                color: colors.text.secondary,
                marginTop: 16,
                marginBottom: 10,
                textTransform: "uppercase",
                letterSpacing: 0.5,
              }}
            >
              {section.title}
            </Text>
          )}
          renderItem={({ item }) => {
            const name =
              item.profile?.full_name ?? item.child?.full_name ?? t("common.unknown");
            return (
              <MemberRow
                member={item}
                isGroupOwner={isGroupOwner}
                onApprove={() => handleApprove(item.id, name)}
                onReject={() => handleReject(item.id, name)}
                onRemove={() => removeMember(item.id)}
              />
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}
