import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { dictionaries } from "../src/lib/i18n";
import { LOOKS, matchingLook } from "../src/lib/looks";
import { legibleSample } from "../src/lib/pixels";
import { builtInPresets, presetStyle } from "../src/lib/presets";
import { rovingIndex } from "../src/lib/roving";
import { replaceTokens, today, tokensIn } from "../src/lib/tokens";
import type { LanguageCode } from "../src/lib/types";
import { checkEligibility } from "../src/lib/useExport";
import type { ExportPlan } from "../src/lib/useExport";
import {
  computeWatermarkBbox,
  ensureEngineReady,
  undrawableCharacters,
} from "../src/lib/wasmEngine";

const LANGUAGES = Object.keys(dictionaries) as LanguageCode[];
const values = { purpose: "", platform: "", name: "Snow", handle: " ", date: "2026-12-24" };

beforeAll(() => ensureEngineReady());

describe("translations", () => {
  it("have the same keys and placeholders in every language", () => {
    const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
    for (const language of LANGUAGES) {
      const dictionary = dictionaries[language];
      expect(Object.keys(dictionary).sort()).toEqual(Object.keys(dictionaries.en).sort());
      for (const [key, english] of Object.entries(dictionaries.en)) {
        if (key.startsWith("preset.")) continue; // wording is free there
        expect(placeholders(dictionary[key]), `${language} ${key}`).toEqual(
          placeholders(english)
        );
      }
      expect(JSON.stringify(dictionary)).not.toContain("\uFFFD");
    }
  });

  it("exist for every key the interface asks for", () => {
    const files = readdirSync("src", { recursive: true, encoding: "utf8" }).filter((f) =>
      /\.tsx?$/.test(f)
    );
    const missing = files.flatMap((file) => {
      const source = readFileSync(join("src", file), "utf8");
      const keys = [...source.matchAll(/(?:\bt\(|translate\([^,()]+(?:\(\)[^,()]*)?,)\s*"([^"]+)"/g)];
      return keys.map((m) => m[1]).filter((key) => !(key in dictionaries.en));
    });
    expect(missing).toEqual([]);
  });
});

describe("tokens", () => {
  it("stay visible until they have a value", () => {
    expect(replaceTokens("{name} · {handle}", values)).toBe("Snow · {handle}");
    expect(replaceTokens("A:{name}:{handle}:{date}", values, "")).toBe("A:Snow::2026-12-24");
    expect(tokensIn("{handle} {other} {date} {handle}")).toEqual(["handle", "date"]);
  });

  it("use the local calendar day", () => {
    expect(today(new Date(2026, 0, 5, 0, 30))).toBe("2026-01-05");
  });
});

describe("presets", () => {
  it.each(LANGUAGES)("have words the engine can draw in %s", (language) => {
    const filled = {
      purpose: dictionaries[language]["token.purpose.example"],
      platform: dictionaries[language]["token.platform.example"],
      name: dictionaries[language]["token.name.example"],
      handle: "@snow",
      date: "2026-12-24",
    };
    for (const preset of builtInPresets(language)) {
      const text = replaceTokens(preset.visibleTemplate, filled);
      expect(tokensIn(text), preset.id).toEqual([]);
      expect(undrawableCharacters(text), preset.id).toBe("");
      expect(preset.name).not.toMatch(/^preset\./);
    }
  });

  it("saved by an older version keep their fixed color", () => {
    const [preset] = builtInPresets("en");
    const old = { ...preset, configOverrides: { color: "#112233", fontSize: 40 } };
    expect(presetStyle(old)).toMatchObject({
      ink: "fixed",
      color: "#112233",
      fontSize: 40,
      tile: { enabled: false },
    });
  });
});

describe("looks", () => {
  it("are recognised until one setting changes", () => {
    for (const { id, style } of LOOKS) {
      const config = { ...style, visibleMarkText: "x" };
      expect(matchingLook(config)).toBe(id);
      expect(matchingLook({ ...config, opacity: 1 })).toBeNull();
      expect(matchingLook({ ...config, tile: { ...config.tile, spacing: 1 } })).toBeNull();
    }
  });

  it("fit a long mark into a small sample", () => {
    const pixels = { data: new Uint8Array(), width: 240, height: 160 };
    const config = { ...LOOKS[2].style, visibleMarkText: "A rather long studio name, 2026" };
    const sample = legibleSample(config, pixels, 4);
    expect(computeWatermarkBbox(240, 160, sample)!.w).toBeLessThanOrEqual(240 * 0.93);
  });
});

describe("arrow keys", () => {
  it("move inside a grid and stop at its edges", () => {
    expect(rovingIndex("ArrowDown", 1, 5, 3)).toBe(4);
    expect(rovingIndex("ArrowDown", 2, 5, 3)).toBeNull();
    expect(rovingIndex("ArrowLeft", 0, 5, 3)).toBeNull();
    expect(rovingIndex("End", 0, 5, 3)).toBe(4);
    expect(rovingIndex("a", 0, 5, 3)).toBeNull();
  });
});

describe("export eligibility", () => {
  const plan: ExportPlan = {
    imageCount: 2,
    markTexts: ["© Snow", "© Snow"],
    logoActive: false,
    hiddenMarkActive: false,
    outputDir: "out",
    undrawable: undrawableCharacters,
  };
  const reason = (change: Partial<ExportPlan>) => {
    const result = checkEligibility({ ...plan, ...change });
    return result.ok ? "ok" : [result.reasonKey, result.reasonVars];
  };

  it("names the first thing to fix", () => {
    expect(reason({})).toBe("ok");
    expect(reason({ imageCount: 0 })).toEqual(["export.needImages", undefined]);
    expect(reason({ markTexts: ["", " "] })).toEqual(["export.needWatermark", undefined]);
    expect(reason({ outputDir: "" })).toEqual(["export.needFolder", undefined]);
  });

  it("refuses unfilled tokens and characters without a glyph, in any image", () => {
    expect(reason({ markTexts: ["© Snow", "© {name}"] })).toEqual([
      "export.fillToken",
      { token: "{name}" },
    ]);
    expect(reason({ markTexts: ["© Snow", "한글"] })).toEqual([
      "export.cannotDraw",
      { characters: "한글" },
    ]);
    expect(reason({ markTexts: ["無断転載禁止", "仅供验证"] })).toBe("ok");
  });

  it("accepts a logo or a hidden mark without text", () => {
    expect(reason({ markTexts: [""], logoActive: true })).toBe("ok");
    expect(reason({ markTexts: [""], hiddenMarkActive: true })).toBe("ok");
  });
});
