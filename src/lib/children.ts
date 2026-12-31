import { supabase } from "./supabase";
import type { Child } from "../types/database.types";

/**
 * Medical notes are stored encrypted, so the `children` table never exposes
 * them. Only the parent can write them. The parent and the organizer of a group
 * the child is active in can read them. Database functions enforce this.
 */

/** Every readable column. Leaves out the encrypted notes. */
const CHILD_COLUMNS = "id, parent_id, full_name, date_of_birth, avatar_url, created_at";

export interface NewChild {
  full_name: string;
  /** YYYY-MM-DD */
  date_of_birth: string;
  medical_notes?: string | null;
}

/** Adds the signed-in parent's children with their notes: all are saved, or none. */
export async function addChildren(newChildren: NewChild[]): Promise<Child[]> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any).rpc("add_children", {
    p_children: newChildren,
  });
  if (error) throw error;
  // Rows come back in the order they were sent.
  return ((data ?? []) as Omit<Child, "medical_notes">[]).map((row, i) => ({
    ...row,
    medical_notes: newChildren[i]?.medical_notes?.trim() || null,
  }));
}

export async function fetchChildren(parentId: string): Promise<Omit<Child, "medical_notes">[]> {
  const { data, error } = await supabase
    .from("children")
    .select(CHILD_COLUMNS)
    .eq("parent_id", parentId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []) as Omit<Child, "medical_notes">[];
}

/** The signed-in parent's own children's notes, keyed by child id. */
export async function fetchMyChildrenNotes(): Promise<Record<string, string>> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any).rpc("get_my_children_notes");
  if (error) throw error;
  const rows = (data ?? []) as { child_id: string; medical_notes: string }[];
  return Object.fromEntries(rows.map((r) => [r.child_id, r.medical_notes]));
}

/** One child's notes, for the parent or the organizer of the child's group. */
export async function fetchChildNotes(childId: string): Promise<string | null> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any).rpc("get_child_medical_notes", {
    c_id: childId,
  });
  if (error) throw error;
  return (data as string | null) || null;
}

export async function setChildNotes(childId: string, notes: string | null): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase as any).rpc("set_child_medical_notes", {
    c_id: childId,
    notes,
  });
  if (error) throw error;
}
