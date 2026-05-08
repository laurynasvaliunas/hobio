/**
 * Hobio Typography
 *
 * Primary: Nunito (rounded, friendly — loaded via expo-google-fonts)
 *
 * Usage: import { Fonts } from '@/constants/fonts'
 *   style={{ fontFamily: Fonts.bold, fontSize: 16 }}
 */
export const Fonts = {
  regular:   "Nunito_400Regular",
  medium:    "Nunito_500Medium",
  semiBold:  "Nunito_600SemiBold",
  bold:      "Nunito_700Bold",
  extraBold: "Nunito_800ExtraBold",

  // Semantic aliases aligned with the design system
  /** Body copy */
  body:      "Nunito_400Regular",
  /** Sub-labels, captions */
  label:     "Nunito_600SemiBold",
  /** Section headings */
  heading:   "Nunito_700Bold",
  /** Hero / display numbers */
  display:   "Nunito_800ExtraBold",
} as const;
