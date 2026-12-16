import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { english, translate } from "@/lib/i18n";
import { ar } from "@/lib/i18n-ar";

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "ui" || name === "test" ? [] : sourceFiles(path);
    return /\.tsx?$/.test(name) && !name.startsWith("i18n") ? [path] : [];
  });
}

describe("app language", () => {
  it("has Arabic wording for every text the app translates", () => {
    const missing = new Set<string>();
    for (const file of sourceFiles("src")) {
      const text = readFileSync(file, "utf8");
      for (const match of text.matchAll(/\b(?:t|tr|tNow)\(\s*"((?:[^"\\]|\\.)*)"/g)) {
        const key = JSON.parse(`"${match[1] ?? ""}"`) as string;
        if (!(key in ar)) missing.add(key);
      }
    }
    expect([...missing]).toEqual([]);
  });

  it("fills in values in both languages and falls back to English", () => {
    expect(translate("ar", "Short by {n}", { n: 2 })).toBe("ناقص 2");
    expect(translate("en", "Short by {n}", { n: 2 })).toBe("Short by 2");
    expect(translate("ar", "A text nobody translated")).toBe("A text nobody translated");
    expect(english("Missing ({n} needed)", { n: 3 })).toBe("Missing (3 needed)");
  });
});
