import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { describeError, NATIVE_ERRORS } from "../src/lib/errors";
import { dictionaries } from "../src/lib/i18n";
import { leavesMark, LOOKS, matchingLook } from "../src/lib/looks";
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

  it("saved by an older version keep their pattern dense", () => {
    const [preset] = builtInPresets("en");
    const tile = { enabled: true, spacing: 200 };
    expect(presetStyle({ ...preset, configOverrides: { tile } }).tile.spacing).toBe(110);
    expect(presetStyle({ ...preset, configOverrides: { ink: "fixed", tile } }).tile).toEqual(tile);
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

  it("know when nothing would be drawn", () => {
    const config = { ...LOOKS[0].style, visibleMarkText: "x" };
    expect(leavesMark(config)).toBe(true);
    expect(leavesMark({ ...config, visibleMarkText: " \n" })).toBe(false);
    expect(leavesMark({ ...config, opacity: 0 })).toBe(false);
    expect(leavesMark({ ...config, opacity: 0, ink: "fixed", strokeWidth: 2 })).toBe(true);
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
  const images = (...texts: string[]) =>
    texts.map((markText, i) => ({ name: `${i + 1}.jpg`, markText }));
  const output = {
    outputDir: "out",
    filenameRule: "original_lumark" as const,
    filenameCustom: "",
  };
  const plan: ExportPlan = {
    images: images("© Snow", "© Snow"),
    logoActive: false,
    hiddenMarkActive: false,
    output,
    undrawable: undrawableCharacters,
  };
  const reason = (change: Partial<ExportPlan>) => {
    const result = checkEligibility({ ...plan, ...change });
    return result.ok ? "ok" : [result.reasonKey, result.reasonVars];
  };

  it("names the first thing to fix", () => {
    expect(reason({})).toBe("ok");
    expect(reason({ images: [] })).toEqual(["export.needImages", undefined]);
    expect(reason({ images: images("", " ") })).toEqual(["export.needWatermark", undefined]);
    expect(reason({ output: { ...output, outputDir: "" } })).toEqual([
      "export.needFolder",
      undefined,
    ]);
  });

  it("never lets a single picture through without a mark", () => {
    expect(reason({ images: images("© Snow", " ") })).toEqual([
      "export.unmarkedImage",
      { name: "2.jpg" },
    ]);
  });

  it("refuses unfilled tokens and characters without a glyph, in any image", () => {
    expect(reason({ images: images("© Snow", "© {name}") })).toEqual([
      "export.fillToken",
      { token: "{name}" },
    ]);
    expect(reason({ images: images("© Snow", "한글") })).toEqual([
      "export.cannotDraw",
      { characters: "한글" },
    ]);
    expect(reason({ images: images("無断転載禁止", "仅供验证") })).toBe("ok");
  });

  it("accepts a logo or a hidden mark without text", () => {
    expect(reason({ images: images(""), logoActive: true })).toBe("ok");
    expect(reason({ images: images(""), hiddenMarkActive: true })).toBe("ok");
  });

  it("keeps a custom file name inside the output folder", () => {
    const named = (filenameCustom: string) =>
      reason({ output: { ...output, filenameRule: "prefix_original", filenameCustom } });
    expect(named("../draft")).toEqual(["export.badFilename", undefined]);
    expect(named("C:\\x")).toEqual(["export.badFilename", undefined]);
    expect(named("無断転載禁止 v1.2")).toBe("ok");
    // Another rule ignores the field.
    expect(reason({ output: { ...output, filenameCustom: "../draft" } })).toBe("ok");
  });
});

describe("native errors", () => {
  it("are explained in every language", () => {
    const native = ["crates/engine/src", "src-tauri/src"]
      .flatMap((root) =>
        readdirSync(root, { recursive: true, encoding: "utf8" }).map((file) => join(root, file))
      )
      .filter((file) => file.endsWith(".rs"))
      .map((file) => readFileSync(file, "utf8"))
      .join("\n");
    for (const [start, key] of NATIVE_ERRORS) {
      expect(native, start).toContain(`"${start}`);
      for (const language of LANGUAGES) expect(dictionaries[language], key).toHaveProperty([key]);
    }
    expect(describeError("ja", "Failed to write 'x': disk full")).toBe(
      dictionaries.ja["error.write"]
    );
    expect(describeError("en", "No bundled font can draw these characters: 한")).toContain("한");
    expect(describeError("en", new Error("Something new"))).toBe("Something new");
  });
});
