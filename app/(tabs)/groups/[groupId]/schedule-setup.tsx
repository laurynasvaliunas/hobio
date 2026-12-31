import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  View,
  Text,
  TouchableOpacity,
  Alert,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  ArrowLeft,
  Plus,
  Trash2,
  Calendar,
  Clock,
  RefreshCw,
} from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Card, Button, Input, Badge } from "../../../../src/components/ui";
import { supabase } from "../../../../src/lib/supabase";
import { useSessions } from "../../../../src/hooks/useSessions";
import type { RecurringSchedule } from "../../../../src/types/database.types";
import { useTheme } from "../../../../src/hooks/useTheme";

const DAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;

export default function ScheduleSetupScreen() {
  const { colors, shadows } = useTheme();
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const router = useRouter();
  const { t } = useTranslation();
  const { generateFromSchedule } = useSessions({ groupId });

  const [rules, setRules] = useState<RecurringSchedule[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  // New rule form
  const [showForm, setShowForm] = useState(false);
  const [selectedDay, setSelectedDay] = useState<number>(1); // Monday
  const [startTime, setStartTime] = useState("17:00");
  const [endTime, setEndTime] = useState("18:30");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchRules();
  }, [groupId]);

  const fetchRules = async () => {
    try {
      const { data, error } = await supabase
        .from("recurring_schedule")
        .select("*")
        .eq("group_id", groupId)
        .order("day_of_week", { ascending: true });

      if (error) throw error;
      setRules((data as RecurringSchedule[]) ?? []);
    } catch (error) {
      if (__DEV__) {
        // eslint-disable-next-line no-console
        console.error("Fetch rules error", error);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleAddRule = async () => {
    if (!startTime || !endTime) {
      Alert.alert(t("common.error"), t("schedule.setTimes"));
      return;
    }

    setSaving(true);
    try {
      const { data, error } = await supabase
        .from("recurring_schedule")
        .insert({
          group_id: groupId,
          day_of_week: selectedDay,
          start_time: startTime + ":00",
          end_time: endTime + ":00",
          valid_from: new Date().toISOString().split("T")[0],
          location_id: null,
        })
        .select()
        .single();

      if (error) throw error;
      setRules((prev) => [...prev, data as RecurringSchedule]);
      setShowForm(false);
      Alert.alert(t("schedule.added"), t("schedule.ruleAdded"));
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : t("schedule.ruleAddFailed");
      Alert.alert(t("common.error"), msg);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRule = (ruleId: string) => {
    Alert.alert(t("schedule.deleteRule"), t("schedule.deleteRuleBody"), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("common.delete"),
        style: "destructive",
        onPress: async () => {
          try {
            await supabase.from("recurring_schedule").delete().eq("id", ruleId);
            setRules((prev) => prev.filter((r) => r.id !== ruleId));
          } catch {
            Alert.alert(t("common.error"), t("schedule.deleteRuleFailed"));
          }
        },
      },
    ]);
  };

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const count = await generateFromSchedule(groupId);
      if (count > 0) {
        Alert.alert(t("schedule.generatedTitle"), t("schedule.generatedBody", { count }));
      } else {
        Alert.alert(t("schedule.upToDate"), t("schedule.upToDateBody"));
      }
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : t("schedule.generateFailed");
      Alert.alert(t("common.error"), msg);
    } finally {
      setGenerating(false);
    }
  };

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: colors.background }}
      edges={["top"]}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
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
              {t("schedule.recurring")}
            </Text>
            <Text style={{ fontSize: 13, color: colors.text.secondary }}>
              {t("schedule.recurringSub")}
            </Text>
          </View>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t("groups.addRule")}
            onPress={() => setShowForm(true)}
            style={{
              width: 40,
              height: 40,
              borderRadius: 12,
              backgroundColor: colors.strong.primary,
              alignItems: "center",
              justifyContent: "center",
              ...shadows.button,
            }}
          >
            <Plus size={20} color={colors.onStrong} strokeWidth={2.5} />
          </TouchableOpacity>
        </View>

        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Existing rules */}
          {rules.length === 0 && !isLoading && !showForm ? (
            <Card style={{ marginTop: 20, alignItems: "center", paddingVertical: 32 }}>
              <Calendar size={40} color={colors.primary.light} strokeWidth={1.5} />
              <Text
                style={{
                  fontSize: 16,
                  fontWeight: "600",
                  color: colors.text.primary,
                  marginTop: 12,
                }}
              >
                {t("schedule.noneTitle")}
              </Text>
              <Text
                style={{
                  fontSize: 14,
                  color: colors.text.secondary,
                  textAlign: "center",
                  marginTop: 4,
                  paddingHorizontal: 20,
                }}
              >
                {t("schedule.noneBody")}
              </Text>
            </Card>
          ) : (
            <View style={{ gap: 10, marginTop: 8 }}>
              {rules.map((rule) => (
                <Card key={rule.id}>
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                    }}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                      <View
                        style={{
                          width: 44,
                          height: 44,
                          borderRadius: 12,
                          backgroundColor: colors.primary.light + "20",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Clock size={20} color={colors.strong.primary} />
                      </View>
                      <View>
                        <Text
                          style={{
                            fontSize: 16,
                            fontWeight: "600",
                            color: colors.text.primary,
                          }}
                        >
                          {t(`days.${rule.day_of_week}`)}
                        </Text>
                        <Text
                          style={{
                            fontSize: 14,
                            color: colors.text.secondary,
                            marginTop: 2,
                          }}
                        >
                          {rule.start_time.slice(0, 5)} - {rule.end_time.slice(0, 5)}
                        </Text>
                      </View>
                    </View>
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel={`${t("schedule.deleteRule")}: ${t(`days.${rule.day_of_week}`)}`}
                      onPress={() => handleDeleteRule(rule.id)}
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: 10,
                        backgroundColor: colors.danger.DEFAULT + "15",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <Trash2 size={16} color={colors.strong.danger} />
                    </TouchableOpacity>
                  </View>
                </Card>
              ))}
            </View>
          )}

          {/* Add rule form */}
          {showForm && (
            <Card style={{ marginTop: 16 }}>
              <Text
                style={{
                  fontSize: 16,
                  fontWeight: "700",
                  color: colors.text.primary,
                  marginBottom: 16,
                }}
              >
                {t("schedule.newRule")}
              </Text>

              {/* Day selector */}
              <Text
                style={{
                  fontSize: 14,
                  fontWeight: "500",
                  color: colors.text.primary,
                  marginBottom: 8,
                }}
              >
                {t("schedule.dayOfWeek")}
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ marginBottom: 16 }}
              >
                <View style={{ flexDirection: "row", gap: 8 }}>
                  {DAY_KEYS.map((day, index) => (
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityState={{ selected: selectedDay === index }}
                      key={day}
                      onPress={() => setSelectedDay(index)}
                      style={{
                        paddingHorizontal: 14,
                        paddingVertical: 8,
                        borderRadius: 20,
                        backgroundColor:
                          selectedDay === index
                            ? colors.strong.primary
                            : colors.border,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 13,
                          fontWeight: "600",
                          color: selectedDay === index ? colors.onStrong : colors.text.primary,
                        }}
                      >
                        {t(`schedule.${day}`)}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </ScrollView>

              {/* Time inputs */}
              <View style={{ flexDirection: "row", gap: 12, marginBottom: 20 }}>
                <Input
                  label={t("groups.startTime")}
                  placeholder={t("groups.timePh")}
                  value={startTime}
                  onChangeText={setStartTime}
                  containerStyle={{ flex: 1 }}
                />
                <Input
                  label={t("groups.endTime")}
                  placeholder={t("groups.timePhEnd")}
                  value={endTime}
                  onChangeText={setEndTime}
                  containerStyle={{ flex: 1 }}
                />
              </View>

              <View style={{ flexDirection: "row", gap: 10 }}>
                <Button
                  title={t("common.cancel")}
                  onPress={() => setShowForm(false)}
                  variant="outline"
                  size="sm"
                  fullWidth={false}
                  style={{ flex: 1 }}
                />
                <Button
                  title={t("groups.addRule")}
                  onPress={handleAddRule}
                  loading={saving}
                  size="sm"
                  fullWidth={false}
                  style={{ flex: 1 }}
                />
              </View>
            </Card>
          )}

          {/* Generate sessions button */}
          {rules.length > 0 && (
            <Button
              title={t("groups.generateSessions")}
              onPress={handleGenerate}
              loading={generating}
              variant="secondary"
              icon={<RefreshCw size={18} color={colors.onStrong} />}
              style={{ marginTop: 24 }}
            />
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
