/* ============================================================
   Lumark — Errors from the native side, in the user's language
   ============================================================ */
import { translate } from "./i18n";
import type { LanguageCode } from "./types";

/** How native messages begin, and what to say instead. A test checks
 *  that these beginnings still exist in the Rust sources. */
export const NATIVE_ERRORS: [start: string, key: string][] = [
  ["Not a supported image", "error.unsupported"],
  ["Decode failed", "error.unreadable"],
  ["Could not read file metadata", "error.unreadable"],
  ["Could not open source image", "error.unreadable"],
  ["Failed to write", "error.write"],
  ["Output directory", "error.folder"],
  ["Output path exists but is not a directory", "error.folder"],
  ["Cannot open overlay image", "error.logo"],
  ["This picture has no watermark.", "error.noMark"],
  ["The text is too long for this size.", "error.textTooLarge"],
  ["This file name cannot be used:", "export.badFilename"],
  ["No bundled font can draw these characters:", "export.cannotDraw"],
];

/** Explain an error. One that is not in the list is shown as it came. */
export function describeError(language: LanguageCode, error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  const known = NATIVE_ERRORS.find(([start]) => raw.startsWith(start));
  if (!known) return raw;
  const [start, key] = known;
  return translate(language, key, { characters: raw.slice(start.length).trim() });
}
