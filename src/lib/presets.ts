/* ============================================================
   Lumark — Built-in Watermark Presets
   Ready-made wording plus a style. The words live in i18n.ts, so a
   preset reads naturally in the language the user works in.
   ============================================================ */
import { translate } from "./i18n";
import { LOOKS, legacyTileGap } from "./looks";
import type { LookId, MarkStyle } from "./looks";
import type { LanguageCode, PresetCategory, WatermarkPreset } from "./types";

const look = (id: LookId): MarkStyle => LOOKS.find((l) => l.id === id)!.style;

/** Large and slanted across the middle: hard to crop out of a document. */
const document = (color: string, fontSize: number): MarkStyle => ({
  ...look("stamp"),
  color,
  fontSize,
  opacity: 60,
  rotation: -24,
});

const BUILT_IN: {
  id: string;
  category: PresetCategory;
  hiddenTemplate: string;
  style: MarkStyle;
}[] = [
  {
    id: "id-verification",
    category: "verification",
    hiddenTemplate: "LUMARK:{purpose}:{date}",
    style: document("#D92D20", 56),
  },
  {
    id: "platform-only",
    category: "verification",
    hiddenTemplate: "LUMARK:PLATFORM:{platform}:{name}:{date}",
    style: document("#C2410C", 50),
  },
  {
    id: "contract-review",
    category: "verification",
    hiddenTemplate: "LUMARK:CONTRACT:{name}:{date}",
    style: document("#B42318", 46),
  },
  {
    id: "portfolio",
    category: "protection",
    hiddenTemplate: "LUMARK:PORTFOLIO:{name}:{handle}:{date}",
    style: look("signature"),
  },
  {
    id: "no-reuse",
    category: "protection",
    hiddenTemplate: "LUMARK:NOREUSE:{name}:{handle}:{date}",
    style: look("pattern"),
  },
  {
    id: "social-post",
    category: "social",
    hiddenTemplate: "LUMARK:SOCIAL:{handle}:{platform}:{date}",
    style: look("quiet"),
  },
  {
    id: "bank-account",
    category: "verification",
    hiddenTemplate: "LUMARK:BANK:{purpose}:{name}:{date}",
    style: document("#D92D20", 50),
  },
  {
    id: "visa-application",
    category: "verification",
    hiddenTemplate: "LUMARK:VISA:{purpose}:{name}:{date}",
    style: document("#B42318", 50),
  },
];

export function builtInPresets(language: LanguageCode): WatermarkPreset[] {
  return BUILT_IN.map(({ id, category, hiddenTemplate, style }) => ({
    id: `preset-${id}`,
    name: translate(language, `preset.${id}`),
    category,
    visibleTemplate: translate(language, `preset.${id}.text`),
    hiddenTemplate,
    isBuiltIn: true,
    configOverrides: style,
  }));
}

/** The complete style of a preset. A preset saved before automatic ink
 *  existed keeps the fixed colour it was saved with. */
export function presetStyle(preset: WatermarkPreset): MarkStyle {
  const saved = preset.configOverrides ?? {};
  const style = { ...look("signature"), ink: "fixed" as const, ...saved };
  if (saved.tile && !("ink" in saved))
    style.tile = { ...saved.tile, spacing: legacyTileGap(saved.tile.spacing) };
  return style;
}
