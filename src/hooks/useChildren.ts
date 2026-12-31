import { useEffect, useState, useCallback } from "react";
import { supabase } from "../lib/supabase";
import type { Child } from "../types/database.types";
import { createLogger } from "../lib/logger";
import {
  addChildren,
  fetchChildren as loadChildren,
  fetchMyChildrenNotes,
  setChildNotes,
  type NewChild,
} from "../lib/children";

const log = createLogger("useChildren");

// Several screens hold their own copy of the list. When one adds or removes a
// child, the others (e.g. the list behind the Add Child modal) reload.
const listeners = new Set<() => void>();
const notifyOthers = (self: () => void) =>
  listeners.forEach((listener) => listener !== self && listener());

interface UseChildrenReturn {
  children: Child[];
  selectedChild: Child | null;
  selectedChildId: string | null;
  setSelectedChildId: (id: string | null) => void;
  isLoading: boolean;
  fetchChildren: () => Promise<void>;
  addChild: (child: NewChild) => Promise<Child>;
  updateChild: (childId: string, updates: Partial<Child>) => Promise<void>;
  removeChild: (childId: string) => Promise<void>;
}

export function useChildren(parentId: string): UseChildrenReturn {
  const [children, setChildren] = useState<Child[]>([]);
  const [selectedChildId, setSelectedChildId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const fetchChildren = useCallback(async () => {
    if (!parentId) return;
    setIsLoading(true);
    try {
      const rows = await loadChildren(parentId);
      let notes: Record<string, string> = {};
      try {
        notes = await fetchMyChildrenNotes();
      } catch (error) {
        // Still show the children if only their notes fail to load.
        log.error("Fetch medical notes failed", { error });
      }
      setChildren(rows.map((c) => ({ ...c, medical_notes: notes[c.id] ?? null })));
    } catch (error) {
      log.error("Fetch children failed", { error });
    } finally {
      setIsLoading(false);
    }
  }, [parentId]);

  useEffect(() => {
    fetchChildren();
    listeners.add(fetchChildren);
    return () => {
      listeners.delete(fetchChildren);
    };
  }, [fetchChildren]);

  const addChild = async (child: NewChild) => {
    const [newChild] = await addChildren([child]);
    if (!newChild) throw new Error("Child was not saved");
    setChildren((prev) => [...prev, newChild]);
    notifyOthers(fetchChildren);
    return newChild;
  };

  const updateChild = async (childId: string, updates: Partial<Child>) => {
    const { medical_notes, ...columns } = updates;
    if (Object.keys(columns).length > 0) {
      const { error } = await supabase
        .from("children")
        .update(columns)
        .eq("id", childId);
      if (error) throw error;
    }
    if (medical_notes !== undefined) await setChildNotes(childId, medical_notes);

    setChildren((prev) =>
      prev.map((c) => (c.id === childId ? { ...c, ...updates } : c))
    );
  };

  const removeChild = async (childId: string) => {
    const { error } = await supabase
      .from("children")
      .delete()
      .eq("id", childId);
    if (error) throw error;
    setChildren((prev) => prev.filter((c) => c.id !== childId));
    notifyOthers(fetchChildren);
  };

  const selectedChild = children.find((c) => c.id === selectedChildId) ?? null;

  return {
    children,
    selectedChild,
    selectedChildId,
    setSelectedChildId,
    isLoading,
    fetchChildren,
    addChild,
    updateChild,
    removeChild,
  };
}
