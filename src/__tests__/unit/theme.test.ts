import { DarkColors, LightColors, type ThemeColors } from "../../constants/colors";
import { GROUP_COLORS } from "../../constants/categories";
import { contrastRatio, readableOn } from "../../lib/contrast";

const AA = 4.5;

/** Colour you see when `color` is drawn at `alpha` over `base`. */
function blend(color: string, base: string, alpha: number): string {
  const channel = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16);
  return (
    "#" +
    [1, 3, 5]
      .map((i) => Math.round(channel(color, i) * alpha + channel(base, i) * (1 - alpha)))
      .map((v) => v.toString(16).padStart(2, "0"))
      .join("")
  );
}

describe.each<[string, ThemeColors]>([
  ["light", LightColors],
  ["dark", DarkColors],
])("%s theme contrast", (_name, colors) => {
  const surfaces = [colors.background, colors.surface, colors.surfaceElevated];
  const brand = ["primary", "secondary", "accent", "warning", "danger"] as const;

  it("keeps body text readable on every surface", () => {
    for (const s of surfaces) {
      expect(contrastRatio(colors.text.primary, s)).toBeGreaterThanOrEqual(AA);
      expect(contrastRatio(colors.text.secondary, s)).toBeGreaterThanOrEqual(AA);
    }
  });

  it.each(brand)("%s: strong works as text, on its own tint, and behind onStrong", (key) => {
    const strong = colors.strong[key];
    for (const s of surfaces) {
      expect(contrastRatio(strong, s)).toBeGreaterThanOrEqual(AA);
      expect(contrastRatio(strong, blend(colors[key].DEFAULT, s, 0x20 / 255))).toBeGreaterThanOrEqual(AA);
    }
    expect(contrastRatio(colors.onStrong, strong)).toBeGreaterThanOrEqual(AA);
  });
});

it("picks readable text for every group colour", () => {
  for (const c of GROUP_COLORS) {
    expect(contrastRatio(readableOn(c), c)).toBeGreaterThanOrEqual(AA);
  }
});
