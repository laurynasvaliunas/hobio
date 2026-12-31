import AsyncStorage from "@react-native-async-storage/async-storage";
import { useThemeStore } from "../../stores/themeStore";

it("tells mounted screens when a saved dark theme is restored", async () => {
  useThemeStore.setState({ mode: "system", isDark: false });
  (AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(
    JSON.stringify({ state: { mode: "dark" }, version: 0 })
  );
  const seen: boolean[] = [];
  const stop = useThemeStore.subscribe((s) => seen.push(s.isDark));
  await useThemeStore.persist.rehydrate();
  stop();
  expect(seen[seen.length - 1]).toBe(true);
});
