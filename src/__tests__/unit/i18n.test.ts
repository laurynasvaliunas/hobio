import fs from "fs";
import path from "path";
import en from "../../i18n/translations/en.json";
import lt from "../../i18n/translations/lt.json";
import i18n, { deviceLanguage } from "../../i18n";
import { selectPlural } from "../../i18n/pluralRules";
import { useLanguageStore } from "../../stores/languageStore";
import { formatDate } from "../../lib/helpers";

const PLURAL = /_(one|few|many|other)$/;

function flatten(obj: Record<string, unknown>, prefix = ""): Record<string, unknown> {
  return Object.entries(obj).reduce<Record<string, unknown>>((acc, [k, v]) => {
    if (v && typeof v === "object" && !Array.isArray(v)) {
      return { ...acc, ...flatten(v as Record<string, unknown>, `${prefix}${k}.`) };
    }
    return { ...acc, [`${prefix}${k}`]: v };
  }, {});
}

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === "__tests__" ? [] : sourceFiles(full);
    return /\.tsx?$/.test(e.name) ? [full] : [];
  });
}

const flatEn = flatten(en);
const flatLt = flatten(lt);
const root = path.resolve(__dirname, "../../..");

afterAll(() => {
  useLanguageStore.getState().setMode("en");
});

describe("translations", () => {
  it("has the same keys in both languages", () => {
    const base = (o: object) => [...new Set(Object.keys(o).map((k) => k.replace(PLURAL, "")))].sort();
    expect(base(flatLt)).toEqual(base(flatEn));
  });

  it("gives Lithuanian every plural form", () => {
    const stems = Object.keys(flatLt).filter((k) => k.endsWith("_other")).map((k) => k.slice(0, -6));
    const missing = stems.flatMap((s) =>
      ["one", "few", "many"].map((c) => `${s}_${c}`).filter((k) => !(k in flatLt))
    );
    expect(missing).toEqual([]);
  });

  it("uses the same placeholders in both languages", () => {
    const vars = (v: unknown) => (String(v).match(/{{\w+}}/g) ?? []).sort().join();
    const wrong = Object.keys(flatEn).filter((k) => k in flatLt && vars(flatEn[k]) !== vars(flatLt[k]));
    expect(wrong).toEqual([]);
  });

  it("defines every key the app asks for", () => {
    const missing = new Set<string>();
    for (const file of [...sourceFiles(path.join(root, "app")), ...sourceFiles(path.join(root, "src"))]) {
      const text = fs.readFileSync(file, "utf8");
      for (const [, key] of text.matchAll(/\bt\(\s*["']([\w]+(?:\.[\w]+)+)["']/g)) {
        if (!(key in flatEn) && !(`${key}_other` in flatEn)) missing.add(key);
      }
    }
    expect([...missing]).toEqual([]);
  });
});

describe("language choice", () => {
  it("follows the device by default", () => {
    expect(deviceLanguage()).toBe("en");
  });

  it("switches language and date format, and back", () => {
    useLanguageStore.getState().setMode("lt");
    expect(i18n.t("common.settings")).toBe("Nustatymai");
    expect(formatDate("2030-01-07T10:00:00")).toMatch(/saus/);
    useLanguageStore.getState().setMode("system");
    expect(i18n.t("common.settings")).toBe("Settings");
    expect(formatDate("2030-01-07T10:00:00")).toMatch(/Jan/);
  });
});

describe("Lithuanian plurals", () => {
  it.each([
    [0, "other"], [1, "one"], [2, "few"], [9, "few"], [10, "other"],
    [11, "other"], [12, "other"], [19, "other"], [20, "other"], [21, "one"], [22, "few"], [111, "other"], [1.5, "many"],
  ])("%d is %s, matching Intl", (n, expected) => {
    expect(selectPlural("lt", n)).toBe(expected);
    expect(new Intl.PluralRules("lt").select(n)).toBe(expected);
  });
});
