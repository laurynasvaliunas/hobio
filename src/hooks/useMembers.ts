import { useEffect, useState, useCallback } from "react";
import { supabase } from "../lib/supabase";
import type { GroupMember, Profile, Child, MemberStatus } from "../types/database.types";
import { createLogger } from "../lib/logger";

const log = createLogger("useMembers");

/** Contact details are only present when the viewer may read them. */
export type MemberProfile = Pick<Profile, "id" | "full_name" | "avatar_url"> & Partial<Profile>;

interface DirectoryEntry {
  profile_id: string;
  full_name: string;
  avatar_url: string | null;
}

export interface MemberWithDetails extends GroupMember {
  profile?: MemberProfile;
  child?: Child;
}

interface UseMembersReturn {
  members: MemberWithDetails[];
  pendingMembers: MemberWithDetails[];
  isLoading: boolean;
  error: string | null;
  fetchMembers: () => Promise<void>;
  approveMember: (memberId: string) => Promise<void>;
  rejectMember: (memberId: string) => Promise<void>;
  removeMember: (memberId: string) => Promise<void>;
  totalActive: number;
}

export function useMembers(groupId: string): UseMembersReturn {
  const [members, setMembers] = useState<MemberWithDetails[]>([]);
  const [pendingMembers, setPendingMembers] = useState<MemberWithDetails[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchMembers = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const { data, error } = await supabase
        .from("group_members")
        .select("*")
        .eq("group_id", groupId);

      if (error) throw error;

      const allMembers = (data ?? []) as MemberWithDetails[];

      // Fetch profile details for each member
      const profileIds = allMembers
        .filter((m) => m.profile_id)
        .map((m) => m.profile_id!);

      const childIds = allMembers
        .filter((m) => m.child_id)
        .map((m) => m.child_id!);

      let profiles: MemberProfile[] = [];
      let children: Child[] = [];

      if (profileIds.length > 0) {
        const { data: profileData } = await supabase
          .from("profiles")
          .select("*")
          .in("id", profileIds);
        profiles = (profileData as Profile[]) ?? [];
      }

      // Members can only read their own profile row. For everyone else in the
      // group the directory returns a name and avatar, without contact details.
      if (profileIds.some((id) => !profiles.some((p) => p.id === id))) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { data: directory } = await (supabase as any).rpc("get_group_directory", {
          p_group_id: groupId,
        });
        for (const entry of (directory ?? []) as DirectoryEntry[]) {
          if (!profiles.some((p) => p.id === entry.profile_id)) {
            profiles.push({
              id: entry.profile_id,
              full_name: entry.full_name,
              avatar_url: entry.avatar_url,
            });
          }
        }
      }

      if (childIds.length > 0) {
        const { data: childData } = await supabase
          .from("children")
          .select("*")
          .in("id", childIds);
        children = (childData as Child[]) ?? [];
      }

      const enriched = allMembers.map((m) => ({
        ...m,
        profile: profiles.find((p) => p.id === m.profile_id),
        child: children.find((c) => c.id === m.child_id),
      }));

      setMembers(enriched.filter((m) => m.status === "active"));
      setPendingMembers(enriched.filter((m) => m.status === "pending"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      log.error("Fetch members failed", { err });
    } finally {
      setIsLoading(false);
    }
  }, [groupId]);

  useEffect(() => {
    fetchMembers();
  }, [fetchMembers]);

  const approveMember = async (memberId: string) => {
    const { error } = await supabase
      .from("group_members")
      .update({ status: "active" })
      .eq("id", memberId);
    if (error) throw error;

    setPendingMembers((prev) => prev.filter((m) => m.id !== memberId));
    const approved = pendingMembers.find((m) => m.id === memberId);
    if (approved) {
      setMembers((prev) => [...prev, { ...approved, status: "active" as MemberStatus }]);
    }
  };

  const rejectMember = async (memberId: string) => {
    const { error } = await supabase
      .from("group_members")
      .delete()
      .eq("id", memberId);
    if (error) throw error;
    setPendingMembers((prev) => prev.filter((m) => m.id !== memberId));
  };

  const removeMember = async (memberId: string) => {
    const { error } = await supabase
      .from("group_members")
      .update({ status: "inactive" })
      .eq("id", memberId);
    if (error) throw error;
    setMembers((prev) => prev.filter((m) => m.id !== memberId));
  };

  return {
    members,
    pendingMembers,
    isLoading,
    error,
    fetchMembers,
    approveMember,
    rejectMember,
    removeMember,
    totalActive: members.length,
  };
}
