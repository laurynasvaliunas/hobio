/**
 * Hobio Brand Colors — New Design System
 *
 * Signature gradient: violet (#7B2CFF) → indigo (#4F4DFF) → blue (#1EA8FF) → mint (#22D69A)
 * Surfaces stay calm; gradient is the accent.
 *
 * Light:  Warm paper canvas (#F6F5F2), white surfaces, deep ink (#0E1020)
 * Dark:   Deep midnight canvas, softened gradient tones
 */

export interface ThemeColors {
  // Brand gradient stops (for per-group color coding)
  brand: {
    violet: string;
    indigo: string;
    blue: string;
    cyan: string;
    mint: string;
    amber: string;
    rose: string;
  };
  primary: { DEFAULT: string; light: string; dark: string };
  secondary: { DEFAULT: string; light: string; dark: string };
  accent: { DEFAULT: string; light: string; dark: string };
  warning: { DEFAULT: string; dark: string };
  danger: { DEFAULT: string; dark: string };
  ok: string;
  background: string;
  surface: string;
  surfaceElevated: string;
  text: { primary: string; secondary: string; tertiary: string; inverse: string };
  border: string;
  borderSubtle: string;
}

export interface ThemeShadows {
  card: {
    shadowColor: string;
    shadowOffset: { width: number; height: number };
    shadowOpacity: number;
    shadowRadius: number;
    elevation: number;
  };
  button: {
    shadowColor: string;
    shadowOffset: { width: number; height: number };
    shadowOpacity: number;
    shadowRadius: number;
    elevation: number;
  };
  tabBar: {
    shadowColor: string;
    shadowOffset: { width: number; height: number };
    shadowOpacity: number;
    shadowRadius: number;
    elevation: number;
  };
  pop: {
    shadowColor: string;
    shadowOffset: { width: number; height: number };
    shadowOpacity: number;
    shadowRadius: number;
    elevation: number;
  };
}

// ── Shared brand stops (same in light + dark) ──
const brand = {
  violet: "#7B2CFF",
  indigo: "#4F4DFF",
  blue:   "#1EA8FF",
  cyan:   "#1EBEFF",
  mint:   "#22D69A",
  amber:  "#FFB547",
  rose:   "#FF6B8A",
};

// ── Light Theme ──
export const LightColors: ThemeColors = {
  brand,
  primary: {
    DEFAULT: "#7B2CFF",   // Hobio Violet
    light: "#A06AFF",
    dark: "#5B18DD",
  },
  secondary: {
    DEFAULT: "#22D69A",   // Mint green
    light: "#5FE8BB",
    dark: "#0FAF77",
  },
  accent: {
    DEFAULT: "#1EA8FF",   // Sky blue
    light: "#5EC4FF",
    dark: "#0887D4",
  },
  warning: {
    DEFAULT: "#E0A030",
    dark: "#B87F1A",
  },
  danger: {
    DEFAULT: "#E25656",
    dark: "#C03030",
  },
  ok: "#1FAF6A",
  background: "#F6F5F2",        // Warm paper canvas
  surface: "#FFFFFF",
  surfaceElevated: "#FFFFFF",
  text: {
    primary: "#0E1020",         // Deep ink
    secondary: "#6B6E84",       // Muted
    tertiary: "#9498AD",        // More muted
    inverse: "#FFFFFF",
  },
  border: "rgba(14,16,32,0.08)",
  borderSubtle: "rgba(14,16,32,0.04)",
};

// ── Dark Theme ("Night Camp") ──
export const DarkColors: ThemeColors = {
  brand,
  primary: {
    DEFAULT: "#9B5EFF",   // Lighter violet for dark backgrounds
    light: "#B88AFF",
    dark: "#7B2CFF",
  },
  secondary: {
    DEFAULT: "#3DE8AA",   // Brighter mint
    light: "#70F0C0",
    dark: "#22D69A",
  },
  accent: {
    DEFAULT: "#40BBFF",   // Lighter blue
    light: "#70CFFF",
    dark: "#1EA8FF",
  },
  warning: {
    DEFAULT: "#F5C842",
    dark: "#E0A030",
  },
  danger: {
    DEFAULT: "#F07070",
    dark: "#E25656",
  },
  ok: "#3ED88A",
  background: "#0E1020",        // Deep ink canvas (matches design welcome dark)
  surface: "#161928",           // Elevated surface
  surfaceElevated: "#1E2235",   // Cards on dark
  text: {
    primary: "#F0F1F8",
    secondary: "#8A8EA8",
    tertiary: "#5A5D78",
    inverse: "#0E1020",
  },
  border: "rgba(240,241,248,0.08)",
  borderSubtle: "rgba(240,241,248,0.04)",
};

export const LightShadows: ThemeShadows = {
  card: {
    shadowColor: "#0E1020",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.07,
    shadowRadius: 18,
    elevation: 4,
  },
  button: {
    shadowColor: "#7B2CFF",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 12,
    elevation: 6,
  },
  tabBar: {
    shadowColor: "#0E1020",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.14,
    shadowRadius: 24,
    elevation: 10,
  },
  pop: {
    shadowColor: "#7B2CFF",
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.40,
    shadowRadius: 36,
    elevation: 14,
  },
};

export const DarkShadows: ThemeShadows = {
  card: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.40,
    shadowRadius: 18,
    elevation: 6,
  },
  button: {
    shadowColor: "#7B2CFF",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45,
    shadowRadius: 12,
    elevation: 8,
  },
  tabBar: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.50,
    shadowRadius: 24,
    elevation: 12,
  },
  pop: {
    shadowColor: "#7B2CFF",
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.55,
    shadowRadius: 36,
    elevation: 16,
  },
};

/** The full brand gradient — use with LinearGradient colors prop */
export const BRAND_GRADIENT = ["#7B2CFF", "#4F4DFF", "#1EA8FF", "#22D69A"] as const;
/** Brand gradient angle: 135deg → use start/end on LinearGradient */
export const BRAND_GRADIENT_COORDS = {
  start: { x: 0, y: 0 },
  end:   { x: 1, y: 1 },
} as const;

/**
 * Default exports for backward-compatibility.
 * Components that haven't migrated to useTheme() yet will use light colors.
 */
export const Colors = LightColors;
export const Shadows = LightShadows;
