import { create } from "zustand";
import type { Group, Organization, GroupMember } from "../types/database.types";
import { supabase } from "../lib/supabase";
import { createLogger } from "../lib/logger";

const log = createLogger("groupStore");

interface GroupState {
  groups: Group[];
  organizations: Organization[];
  isLoading: boolean;

  // Actions
  fetchMyGroups: () => Promise<void>;
  fetchMyOrganizations: () => Promise<void>;
  createOrganization: (
    org: Omit<Organization, "id" | "created_at">
  ) => Promise<Organization>;
  createGroup: (
    group: Omit<Group, "id" | "created_at" | "invite_code">
  ) => Promise<Group>;
  updateGroup: (
    groupId: string,
    patch: Partial<Omit<Group, "id" | "created_at" | "invite_code" | "organization_id">>
  ) => Promise<Group>;
  deleteGroup: (groupId: string) => Promise<void>;
}

export const useGroupStore = create<GroupState>((set, get) => ({
  groups: [],
  organizations: [],
  isLoading: false,

  fetchMyGroups: async () => {
    set({ isLoading: true });
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { set({ isLoading: false }); return; }

      // Groups the user, or one of their children, is an active member of
      const { data: myChildren, error: childrenError } = await supabase
        .from("children")
        .select("id")
        .eq("parent_id", user.id);
      if (childrenError) throw childrenError;

      const memberFilter = [`profile_id.eq.${user.id}`];
      if (myChildren && myChildren.length > 0) {
        memberFilter.push(`child_id.in.(${myChildren.map((c) => c.id).join(",")})`);
      }
      const { data: memberGroups, error: memberError } = await supabase
        .from("group_members")
        .select("group_id")
        .or(memberFilter.join(","))
        .eq("status", "active");

      if (memberError) throw memberError;

      const groupIds = [...new Set(memberGroups?.map((m) => m.group_id) ?? [])];

      // Also fetch groups from user's organizations
      // Read here, not from the store: screens load both at once, so on a cold
      // start the store is still empty and the organizer's groups would be missing.
      const { data: orgs, error: orgsError } = await supabase
        .from("organizations")
        .select("id")
        .eq("owner_id", user.id);
      if (orgsError) throw orgsError;
      const orgIds = (orgs ?? []).map((o) => o.id);

      let allGroups: Group[] = [];

      if (orgIds.length > 0) {
        const { data: orgGroups, error: orgError } = await supabase
          .from("groups")
          .select("*")
          .in("organization_id", orgIds);

        if (orgError) throw orgError;
        allGroups = (orgGroups as Group[]) ?? [];
      }

      if (groupIds.length > 0) {
        const { data: joinedGroups, error: joinedError } = await supabase
          .from("groups")
          .select("*")
          .in("id", groupIds);

        if (joinedError) throw joinedError;

        // Merge and deduplicate
        const existingIds = new Set(allGroups.map((g) => g.id));
        for (const g of joinedGroups ?? []) {
          if (!existingIds.has(g.id)) {
            allGroups.push(g);
          }
        }
      }

      set({ groups: allGroups as Group[] });
    } catch (error) {
      log.error("Fetch groups failed", { error });
    } finally {
      set({ isLoading: false });
    }
  },

  fetchMyOrganizations: async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data, error } = await supabase
        .from("organizations")
        .select("*")
        .eq("owner_id", user.id)
        .order("created_at", { ascending: false });

      if (error) throw error;
      set({ organizations: (data as Organization[]) ?? [] });
    } catch (error) {
      log.error("Fetch organizations failed", { error });
    }
  },

  createOrganization: async (org) => {
    const { data, error } = await supabase
      .from("organizations")
      .insert(org)
      .select()
      .single();

    if (error) throw error;
    const newOrg = data as Organization;
    set({ organizations: [newOrg, ...get().organizations] });
    return newOrg;
  },

  createGroup: async (group) => {
    const { data, error } = await supabase
      .from("groups")
      // The database assigns invite_code and registers it for joining.
      .insert(group)
      .select()
      .single();

    if (error) throw error;
    const newGroup = data as Group;
    set({ groups: [newGroup, ...get().groups] });
    return newGroup;
  },

  updateGroup: async (groupId, patch) => {
    const { data, error } = await supabase
      .from("groups")
      .update(patch)
      .eq("id", groupId)
      .select()
      .single();

    if (error) throw error;
    const updated = data as Group;
    set({
      groups: get().groups.map((g) => (g.id === groupId ? updated : g)),
    });
    return updated;
  },

  deleteGroup: async (groupId) => {
    const { error } = await supabase.from("groups").delete().eq("id", groupId);
    if (error) throw error;
    set({ groups: get().groups.filter((g) => g.id !== groupId) });
  },
}));
