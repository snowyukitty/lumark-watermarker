/* ============================================================
   Lumark — Tauri IPC Wrappers
   ============================================================ */
import { invoke, Channel } from "@tauri-apps/api/core";
import { open, save } from "@tauri-apps/plugin-dialog";
import type {
  ImageItem,
  VisibleWatermarkConfig,
  ImageWatermarkConfig,
  InvisibleWatermarkConfig,
  ExportConfig,
  ProcessingResult,
  TokenValues,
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

/** One file the Rust loader could not turn into an ImageItem. */
export interface SkippedFile {
  path: string;
  reason: string;
}

/** Result of `load_images`. `items` are workspace-ready;
 *  `skipped` is the list the frontend should surface as a toast. */
export interface LoadImagesResult {
  items: ImageItem[];
  skipped: SkippedFile[];
}

/** Progress of `load_images`, sent after each file. */
export interface LoadProgress {
  current: number;
  total: number;
}

/**
 * Load images from filesystem paths.
 * Returns metadata only — no image data in memory.
 * Files that couldn't be opened are returned in `skipped` so the
 * frontend can surface them instead of dropping them silently.
 */
export async function loadImages(
  paths: string[],
  onProgress: (progress: LoadProgress) => void
): Promise<LoadImagesResult> {
  const channel = new Channel<LoadProgress>();
  channel.onmessage = onProgress;
  const result = await invoke<LoadImagesResult>("load_images", {
    paths,
    onProgress: channel,
  });
  // The bytes arrive as a plain JSON array.
  const items = result.items.map((item) => ({
    ...item,
    toneMap: new Uint8Array(item.toneMap),
  }));
  return { ...result, items };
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
 * Process a batch of images through the visible + image-overlay +
 * invisible (LSB steganography) watermark pipeline.
 * `visibleOverrides` holds the mark of each image that has its own.
 */
export async function processBatch(
  imagePaths: string[],
  visibleConfig: VisibleWatermarkConfig,
  visibleOverrides: Record<string, VisibleWatermarkConfig>,
  imageWatermarkConfig: ImageWatermarkConfig,
  imageWatermarkPath: string | null,
  invisibleConfig: InvisibleWatermarkConfig,
  exportConfig: ExportConfig,
  onProgress: (p: BatchProgress) => void
): Promise<ProcessingResult[]> {
  const channel = new Channel<BatchProgress>();
  channel.onmessage = onProgress;
  return invoke<ProcessingResult[]>("process_batch", {
    imagePaths,
    visibleConfig,
    visibleOverrides,
    imageWatermarkConfig,
    imageWatermarkPath,
    invisibleConfig,
    exportConfig,
    onProgress: channel,
  });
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

/** Result of loading a watermark overlay image from disk. */
export interface WatermarkImageBytes {
  rgba: number[];
  width: number;
  height: number;
}

/**
 * Load and decode an image file to raw RGBA bytes for the WASM
 * overlay cache. Decodes on the Rust side so the frontend doesn't
 * need to handle format detection. Returns null if the path is
 * invalid or the file can't be decoded.
 */
export async function loadWatermarkImageBytes(
  path: string
): Promise<WatermarkImageBytes> {
  return invoke<WatermarkImageBytes>("load_watermark_image_bytes", { path });
}

// --- Hidden mark extraction (LSB steganography) ---

/**
 * Extract a hidden LSB watermark from an image file.
 * Returns the extracted text, or rejects with an error message.
 */
export async function extractHiddenMark(imagePath: string): Promise<string> {
  return invoke<string>("extract_hidden_mark", { imagePath });
}

// --- Cache management ---

export interface CacheInfo {
  path: string;
  sizeBytes: number;
  fileCount: number;
}

export async function getCacheInfo(): Promise<CacheInfo> {
  return invoke<CacheInfo>("cache_info");
}

export async function clearCache(): Promise<number> {
  return invoke<number>("clear_cache");
}

// --- File-size estimation ---

/**
 * Estimate the output file size by encoding one image to a memory
 * buffer at the given format and quality. Returns bytes.
 */
export async function estimateFileSize(
  imagePath: string,
  format: string,
  quality: number
): Promise<number> {
  return invoke<number>("estimate_file_size", {
    imagePath,
    format,
    quality,
  });
}

// --- Watermark profiles ---

export interface WatermarkProfile {
  name: string;
  visibleConfig: VisibleWatermarkConfig;
  imageWatermarkConfig: ImageWatermarkConfig;
  invisibleConfig: InvisibleWatermarkConfig;
  tokenValues: TokenValues;
}

export async function saveProfile(
  path: string,
  profile: WatermarkProfile
): Promise<void> {
  return invoke<void>("save_profile", { path, profile });
}

export async function loadProfile(path: string): Promise<WatermarkProfile> {
  return invoke<WatermarkProfile>("load_profile", { path });
}

/** Open file-save dialog for profiles. */
export async function saveProfileDialog(): Promise<string | null> {
  const result = await save({
    filters: [{ name: "Lumark Profile", extensions: ["lumark"] }],
    defaultPath: "watermark.lumark",
  });
  return result;
}

/** Open file picker for loading a profile. */
export async function openProfileDialog(): Promise<string | null> {
  const result = await open({
    multiple: false,
    filters: [{ name: "Lumark Profile", extensions: ["lumark"] }],
  });
  if (result === null) return null;
  return Array.isArray(result) ? result[0] : result;
}

// --- Custom presets (kept in local app storage) ---

export function loadCustomPresets(): WatermarkPreset[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(CUSTOM_PRESETS_KEY) ?? "[]");
    return Array.isArray(parsed) ? (parsed as WatermarkPreset[]) : [];
  } catch {
    return [];
  }
}

export function saveCustomPresets(presets: WatermarkPreset[]): void {
  localStorage.setItem(CUSTOM_PRESETS_KEY, JSON.stringify(presets));
}
