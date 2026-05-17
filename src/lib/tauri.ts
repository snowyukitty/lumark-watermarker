/* ============================================================
   Lumark — Tauri IPC Wrappers
   Uses imagePath (not imageId) per v0.1 convention.
   Milestone A: stubs return mock data.
   Milestone B+: wired to real Rust commands.
   ============================================================ */
import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import type {
  ImageItem,
  VisibleWatermarkConfig,
  InvisibleWatermarkConfig,
  ExportConfig,
  ProcessingResult,
  HiddenMarkExtractResult,
  WatermarkPreset,
} from "./types";

const CUSTOM_PRESETS_KEY = "lumark.customPresets.v1";

/**
 * Load images from filesystem paths.
 * Returns metadata only — no image data in memory.
 */
export async function loadImages(paths: string[]): Promise<ImageItem[]> {
  return invoke<ImageItem[]>("load_images", { paths });
}

/**
 * Open file picker dialog for images.
 */
export async function openImageDialog(): Promise<string[] | null> {
  const result = await open({
    multiple: true,
    filters: [
      {
        name: "Images",
        extensions: ["png", "jpg", "jpeg", "webp"],
      },
    ],
  });
  if (result === null) return null;
  // Tauri v2 dialog returns string | string[]
  return Array.isArray(result) ? result : [result];
}

/**
 * Open folder picker dialog for output directory.
 */
export async function openFolderDialog(): Promise<string | null> {
  const result = await open({
    directory: true,
    multiple: false,
  });
  return result as string | null;
}

// --- Milestone B stubs (not yet wired) ---

/**
 * Generate preview of watermarked image (base64).
 * Milestone A: returns empty string (CSS overlay used instead).
 */
export async function generatePreview(
  _imagePath: string,
  _config: VisibleWatermarkConfig
): Promise<string> {
  // Stub — CSS overlay preview used in Milestone A
  return "";
}

/**
 * Apply visible watermark and export.
 */
export async function applyVisibleWatermark(
  imagePath: string,
  config: VisibleWatermarkConfig,
  exportConfig: ExportConfig
): Promise<ProcessingResult> {
  return invoke<ProcessingResult>("apply_visible_watermark", {
    imagePath,
    config,
    exportConfig,
  });
}

/**
 * Embed invisible watermark (PNG only).
 * v0.1: Forces PNG output. If non-PNG format selected, caller must force PNG.
 */
export async function embedInvisibleWatermark(
  imagePath: string,
  text: string,
  outputPath: string
): Promise<ProcessingResult> {
  return invoke<ProcessingResult>("embed_invisible_watermark", {
    imagePath,
    text,
    outputPath,
  });
}

/**
 * Extract invisible watermark from an image.
 */
export async function extractInvisibleWatermark(
  imagePath: string
): Promise<HiddenMarkExtractResult> {
  return invoke<HiddenMarkExtractResult>("extract_invisible_watermark", {
    imagePath,
  });
}

/**
 * Process batch of images.
 */
export async function processBatch(
  imagePaths: string[],
  visibleConfig: VisibleWatermarkConfig,
  invisibleConfig: InvisibleWatermarkConfig,
  exportConfig: ExportConfig
): Promise<ProcessingResult[]> {
  return invoke<ProcessingResult[]>("process_batch", {
    imagePaths,
    visibleConfig,
    invisibleConfig,
    exportConfig,
  });
}

/**
 * Save a custom preset.
 */
export async function savePreset(preset: WatermarkPreset): Promise<void> {
  const current = await loadPresets();
  const next = [
    ...current.filter((item) => item.id !== preset.id),
    { ...preset, isBuiltIn: false },
  ];
  localStorage.setItem(CUSTOM_PRESETS_KEY, JSON.stringify(next));
}

/**
 * Load custom presets from local app storage.
 */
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
