import React, { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  Alert,
  Linking,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  ArrowLeft,
  Upload,
  FileText,
  Download,
  Trash2,
  CheckCircle,
  Shield,
  Clock,
  File,
} from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Card, Button, Badge, EmptyState } from "../../../../src/components/ui";
import { useToast } from "../../../../src/components/ui/Toast";
import type { ThemeColors } from "../../../../src/constants/colors";
import { useGroupStore } from "../../../../src/stores/groupStore";
import { useAuthStore } from "../../../../src/stores/authStore";
import { useDocuments, type DocumentWithStatus } from "../../../../src/hooks/useDocuments";
import { pickDocument } from "../../../../src/lib/storage";
import type { DocumentCategory } from "../../../../src/types/database.types";
import { useTheme } from "../../../../src/hooks/useTheme";

const makeCategoryColors = (colors: ThemeColors): Record<DocumentCategory, string> => ({
  general: colors.primary.DEFAULT,
  waiver: colors.danger.DEFAULT,
  rules: colors.warning.dark,
  contract: colors.secondary.DEFAULT,
  medical: colors.accent.DEFAULT,
  other: colors.text.secondary,
});

function DocumentRow({
  doc,
  isOrganizer,
  onView,
  onAcknowledge,
  onDelete,
}: {
  doc: DocumentWithStatus;
  isOrganizer: boolean;
  onView: () => void;
  onAcknowledge: () => void;
  onDelete: () => void;
}) {
  const { colors } = useTheme();
  const CATEGORY_COLORS = useMemo(() => makeCategoryColors(colors), [colors]);
  const { t } = useTranslation();
  const catColor = CATEGORY_COLORS[doc.category];

  return (
    <Card style={{ marginBottom: 10 }}>
      <View style={{ gap: 10 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View
            style={{
              width: 44,
              height: 44,
              borderRadius: 12,
              backgroundColor: catColor + "15",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <FileText size={22} color={catColor} />
          </View>
          <View style={{ flex: 1 }}>
            <Text
              style={{ fontSize: 16, fontWeight: "600", color: colors.text.primary }}
            >
              {doc.title}
            </Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 }}>
              <Badge label={t(`documents.category.${doc.category}`)} variant="neutral" />
              {doc.is_required && <Badge label={t("common.required")} variant="danger" />}
            </View>
          </View>
          {doc.acknowledged && (
            <CheckCircle size={20} color={colors.strong.secondary} />
          )}
        </View>

        {doc.description && (
          <Text style={{ fontSize: 13, color: colors.text.secondary }}>
            {doc.description}
          </Text>
        )}

        <View style={{ flexDirection: "row", gap: 8 }}>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={onView}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 4,
              paddingHorizontal: 14,
              paddingVertical: 8,
              borderRadius: 8,
              backgroundColor: colors.primary.light + "20",
            }}
          >
            <Download size={14} color={colors.strong.primary} />
            <Text style={{ fontSize: 13, fontWeight: "600", color: colors.strong.primary }}>
              {t("documents.view")}
            </Text>
          </TouchableOpacity>

          {!doc.acknowledged && !isOrganizer && (
            <TouchableOpacity
              accessibilityRole="button"
              onPress={onAcknowledge}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 4,
                paddingHorizontal: 14,
                paddingVertical: 8,
                borderRadius: 8,
                backgroundColor: colors.secondary.DEFAULT + "20",
              }}
            >
              <CheckCircle size={14} color={colors.strong.secondary} />
              <Text style={{ fontSize: 13, fontWeight: "600", color: colors.strong.secondary }}>
                {t("documents.acknowledge")}
              </Text>
            </TouchableOpacity>
          )}

          {isOrganizer && (
            <TouchableOpacity
              accessibilityRole="button"
              onPress={onDelete}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 4,
                paddingHorizontal: 14,
                paddingVertical: 8,
                borderRadius: 8,
                backgroundColor: colors.danger.DEFAULT + "15",
              }}
            >
              <Trash2 size={14} color={colors.strong.danger} />
              <Text style={{ fontSize: 13, fontWeight: "600", color: colors.strong.danger }}>
                {t("common.delete")}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </Card>
  );
}

export default function DocumentsScreen() {
  const { colors, shadows } = useTheme();
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const router = useRouter();
  const { t } = useTranslation();
  const { groups } = useGroupStore();
  const profile = useAuthStore((s) => s.profile);
  const toast = useToast();
  const group = groups.find((g) => g.id === groupId);
  const isOrganizer = profile?.role === "organizer";

  const {
    documents,
    isLoading,
    uploadDocument,
    removeDocument,
    acknowledgeDocument,
    getDocumentUrl,
  } = useDocuments(groupId, profile?.id);

  const [uploading, setUploading] = useState(false);

  const handleUpload = async () => {
    if (!profile) return;

    const file = await pickDocument();
    if (!file) return;

    setUploading(true);
    try {
      await uploadDocument(
        file.name.replace(/\.[^.]+$/, ""), // title from filename
        null, // description
        "general",
        false, // is_required
        file.uri,
        file.name,
        file.size ?? null,
        file.mimeType ?? null,
        profile.id
      );
      toast.show(t("documents.uploaded"));
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : t("documents.uploadFailed");
      Alert.alert(t("common.error"), msg);
    } finally {
      setUploading(false);
    }
  };

  const handleView = async (doc: DocumentWithStatus) => {
    try {
      const url = await getDocumentUrl(doc.file_url);
      await Linking.openURL(url);
    } catch {
      Alert.alert(t("common.error"), t("documents.openFailed"));
    }
  };

  const handleDelete = (doc: DocumentWithStatus) => {
    Alert.alert(t("documents.deleteTitle"), t("documents.deleteBody", { title: doc.title }), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("common.delete"),
        style: "destructive",
        onPress: async () => {
          try {
            await removeDocument(doc.id, doc.file_url);
            toast.show(t("documents.deleted"));
          } catch {
            Alert.alert(t("common.error"), t("documents.deleteFailed"));
          }
        },
      },
    ]);
  };

  const handleAcknowledge = async (doc: DocumentWithStatus) => {
    if (!profile) return;
    try {
      await acknowledgeDocument(doc.id, profile.id);
      toast.show(t("documents.acknowledged"));
    } catch {
      Alert.alert(t("common.error"), t("documents.ackFailed"));
    }
  };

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
          <Text accessibilityRole="header" style={{ fontSize: 20, fontWeight: "700", color: colors.text.primary }}>
            {t("groups.documents")}
          </Text>
          <Text style={{ fontSize: 13, color: colors.text.secondary }}>
            {group?.name}
          </Text>
        </View>
        {isOrganizer && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t("documents.upload")}
            onPress={handleUpload}
            disabled={uploading}
            style={{
              width: 40,
              height: 40,
              borderRadius: 12,
              backgroundColor: colors.strong.primary,
              alignItems: "center",
              justifyContent: "center",
              opacity: uploading ? 0.5 : 1,
              ...shadows.button,
            }}
          >
            <Upload size={18} color={colors.onStrong} />
          </TouchableOpacity>
        )}
      </View>

      <FlatList
        data={documents}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingBottom: 32,
          ...(documents.length === 0 ? { flex: 1 } : {}),
        }}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => (
          <DocumentRow
            doc={item}
            isOrganizer={isOrganizer ?? false}
            onView={() => handleView(item)}
            onAcknowledge={() => handleAcknowledge(item)}
            onDelete={() => handleDelete(item)}
          />
        )}
        ListEmptyComponent={
          isLoading ? null : (
            <EmptyState
              icon={<File size={36} color={colors.strong.primary} strokeWidth={1.5} />}
              title={t("groups.noDocumentsTitle")}
              description={
                isOrganizer
                  ? t("documents.emptyOrganizer")
                  : t("documents.emptyParticipant")
              }
              actionLabel={isOrganizer ? t("documents.upload") : undefined}
              onAction={isOrganizer ? handleUpload : undefined}
            />
          )
        }
      />
    </SafeAreaView>
  );
}
