import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";
import i18n, { deviceLanguage, type AppLanguage } from "../i18n";

export type LanguageMode = AppLanguage | "system";

interface LanguageState {
  /** User's preference: lt | en | system */
  mode: LanguageMode;
  setMode: (mode: LanguageMode) => void;
}

function applyLanguage(mode: LanguageMode) {
  const next = mode === "system" ? deviceLanguage() : mode;
  if (i18n.language !== next) void i18n.changeLanguage(next);
}

export const useLanguageStore = create<LanguageState>()(
  persist(
    (set) => ({
      mode: "system",
      setMode: (mode) => {
        set({ mode });
        applyLanguage(mode);
      },
    }),
    {
      name: "hobio-language",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ mode: state.mode }),
      onRehydrateStorage: () => (state) => {
        if (state) applyLanguage(state.mode);
      },
    }
  )
);
