/**
 * Hermes ships without Intl.PluralRules, and i18next then falls back to a
 * one/other rule. Lithuanian needs one/few/many/other ("1 narys, 2 nariai,
 * 10 narių"), so supply the cardinal rules for the two languages we support.
 */
type Category = "one" | "few" | "many" | "other";

export function selectPlural(language: string, n: number): Category {
  if (!language.toLowerCase().startsWith("lt")) return n === 1 ? "one" : "other";
  if (!Number.isInteger(n)) return "many";
  const abs = Math.abs(n);
  const lastTwo = abs % 100;
  const last = abs % 10;
  if (lastTwo >= 11 && lastTwo <= 19) return "other";
  if (last === 1) return "one";
  if (last >= 2 && last <= 9) return "few";
  return "other";
}

class BasicPluralRules {
  constructor(private readonly language: string = "en") {}
  select(n: number): Category {
    return selectPlural(this.language, n);
  }
  resolvedOptions() {
    return {
      locale: this.language,
      pluralCategories: this.language.toLowerCase().startsWith("lt")
        ? ["one", "few", "many", "other"]
        : ["one", "other"],
    };
  }
}

export function installPluralRules(): void {
  const g = globalThis as unknown as { Intl?: Record<string, unknown> };
  if (!g.Intl) g.Intl = {};
  if (typeof g.Intl.PluralRules !== "function") g.Intl.PluralRules = BasicPluralRules;
}
