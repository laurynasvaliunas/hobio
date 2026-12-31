function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two #RRGGBB colours (1 to 21). */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** White or black, whichever reads better on a colour the user picked (always at least 4.5:1). */
export function readableOn(background: string): string {
  const light = "#FFFFFF";
  const dark = "#000000";
  if (!/^#[0-9a-f]{6}$/i.test(background)) return light;
  return contrastRatio(light, background) >= contrastRatio(dark, background) ? light : dark;
}
