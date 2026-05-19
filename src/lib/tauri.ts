/* ============================================================
   Lumark — Tauri IPC Wrappers
   Milestone B: visible export commands are real.
   Milestone C: invisible watermark commands remain stubs.
   ============================================================ */
import { invoke, Channel } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import type {
  ImageItem,
  VisibleWatermarkConfig,
  ExportConfig,
  ProcessingResult,
  HiddenMarkExtractResult,
  WatermarkPreset,
} from "./types";

const CUSTOM_PRESETS_KEY = "lumark.customPresets.v1";

/** Streamed by the Rust `process_batch` command after each image. */
export interface BatchProgress {
  current: number;
  total: number;
  lastPath: string;
  lastOk: boolean;
}

/**
 * Load images from filesystem paths.
 * Returns metadata only — no image data in memory.
 */
export async function loadImages(paths: string[]): Promise<ImageItem[]> {
  return invoke<ImageItem[]>("load_images", { paths });
}

/** Open file picker dialog for images. */
export async function openImageDialog(): Promise<string[] | null> {
  const result = await open({
    multiple: true,
    filters: [
      { name: "Images", extensions: ["png", "jpg", "jpeg", "webp"] },
    ],
  });
  if (result === null) return null;
  return Array.isArray(result) ? result : [result];
}

/** Open folder picker dialog for output directory. */
export async function openFolderDialog(): Promise<string | null> {
  const result = await open({ directory: true, multiple: false });
  return result as string | null;
}

/**
 * Reveal a path in the OS file manager. For files, the parent folder
 * is opened with the file highlighted (Windows / macOS) or just the
 * parent folder (Linux, which has no "reveal file" semantic).
 */
export async function revealInOs(path: string): Promise<void> {
  return invoke<void>("reveal_in_os", { path });
}

/**
 * Apply visible watermark to a single image and write the result.
 * Milestone B: real Rust call.
 */
export async function applyVisibleWatermark(
  imagePath: string,
  visibleConfig: VisibleWatermarkConfig,
  exportConfig: ExportConfig
): Promise<ProcessingResult> {
  return invoke<ProcessingResult>("apply_visible_watermark", {
    imagePath,
    visibleConfig,
    exportConfig,
  });
}

/**
 * Process a batch of images. Reports per-image progress via `onProgress`
 * (a Tauri Channel) and returns the full `ProcessingResult[]` once done.
 *
 * Hidden-mark text is intentionally not passed — invisible embed lands
 * with Milestone C. Frontend should surface that to the user.
 */
export async function processBatch(
  imagePaths: string[],
  visibleConfig: VisibleWatermarkConfig,
  exportConfig: ExportConfig,
  onProgress?: (p: BatchProgress) => void
): Promise<ProcessingResult[]> {
  const channel = new Channel<BatchProgress>();
  if (onProgress) {
    channel.onmessage = (msg) => onProgress(msg);
  }
  return invoke<ProcessingResult[]>("process_batch", {
    imagePaths,
    visibleConfig,
    exportConfig,
    onProgress: channel,
  });
}

/**
 * Render a small preview JPG for one preset onto a generic gradient
 * sample. Returns the absolute path to a cached file under
 * `$APPCACHE/<bundle-id>/preset-previews/`, ready for
 * `convertFileSrc`. Rejects with a human-readable reason when the
 * preview can't be produced — most commonly because the substituted
 * text is empty or needs a CJK font that isn't installed.
 */
export interface PresetPreviewRequest {
  presetId: string;
  visibleText: string;
  config: VisibleWatermarkConfig;
}

export async function renderPresetPreview(
  request: PresetPreviewRequest
): Promise<string> {
  return invoke<string>("render_preset_preview", { request });
}

/**
 * Legacy B.7 server-side live-preview command. The B.8 editor no
 * longer calls this for normal interaction; `PreviewCanvas.tsx`
 * renders in-process through the WASM engine. This wrapper is kept
 * registered for future tooling that may want a cached server-rendered
 * JPG.
 *
 * Takes the source image's cached preview JPG path (already inside the
 * asset-protocol scope) and the current visible watermark config.
 * Returns the path to a cached JPG under
 * `$APPCACHE/<bundle-id>/live-previews/`, ready for
 * `convertFileSrc`.
 *
 * Empty visible text short-circuits — the command returns the
 * source `previewPath` unchanged so the user sees the original
 * image without spending render time.
 *
 * Rejects with a human-readable reason when the render cannot be
 * produced — typically CJK text + missing CJK font.
 */
export interface LivePreviewRequest {
  previewPath: string;
  config: VisibleWatermarkConfig;
  /** Short-edge size (in CSS pixels) the editor canvas currently
   *  displays. Sent so the Rust engine can render at the user's
   *  actual display resolution instead of the full source size,
   *  cutting render time by 4-6× without changing visual results. */
  displayShortEdge: number;
}

export async function renderLivePreview(
  request: LivePreviewRequest
): Promise<string> {
  return invoke<string>("render_live_preview", { request });
}

/**
 * Load optional Inter Bold drop-in bytes from the native resources
 * folder. Used once by the WASM engine bootstrap so the live preview
 * and native export use the same bold font path when the user provides
 * `Inter-Bold.ttf`.
 */
export async function loadOptionalLatinBoldFont(): Promise<number[] | null> {
  return invoke<number[] | null>("load_optional_latin_bold_font");
}

// ---- Milestone C stubs (kept honest — no fake success) ----

/**
 * Embed invisible watermark (PNG only).
 * Milestone B: NOT implemented.
 */
export async function embedInvisibleWatermark(
  _imagePath: string,
  _text: string,
  _outputPath: string
): Promise<ProcessingResult> {
  throw new Error("Invisible watermark embed arrives in Milestone C.");
}

/**
 * Extract invisible watermark from an image.
 * Milestone B: NOT implemented.
 */
export async function extractInvisibleWatermark(
  _imagePath: string
): Promise<HiddenMarkExtractResult> {
  throw new Error("Invisible watermark extract arrives in Milestone C.");
}

/** Deprecated preview helper; the v0.1 editor uses Canvas2D + WASM. */
export async function generatePreview(
  _imagePath: string,
  _config: VisibleWatermarkConfig
): Promise<string> {
  return "";
}

/** Save a custom preset. */
export async function savePreset(preset: WatermarkPreset): Promise<void> {
  const current = await loadPresets();
  const next = [
    ...current.filter((item) => item.id !== preset.id),
    { ...preset, isBuiltIn: false },
  ];
  localStorage.setItem(CUSTOM_PRESETS_KEY, JSON.stringify(next));
}

/** Load custom presets from local app storage. */
export async function loadPresets(): Promise<WatermarkPreset[]> {
  const raw = localStorage.getItem(CUSTOM_PRESETS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as WatermarkPreset[]) : [];
  } catch {
    return [];
  }
}
