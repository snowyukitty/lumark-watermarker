/* ============================================================
   Lumark — TypeScript Type Definitions
   All core data models for the application
   ============================================================ */

// --- Watermark Position (9-grid OR free Custom anchor) ---
export type WatermarkAnchor =
  | "top-left"
  | "top-center"
  | "top-right"
  | "center-left"
  | "center"
  | "center-right"
  | "bottom-left"
  | "bottom-center"
  | "bottom-right";

/**
 * `Custom { x, y }` anchors the watermark's CENTER at the given
 * fractional coordinates of the image (0..1). Drag-to-position in
 * the preview produces this variant. Margin is ignored for
 * Custom anchors — the user has already chosen the exact spot.
 *
 * Matches the Rust `WatermarkPosition` enum's externally-tagged
 * serde representation: simple grid anchors stay as kebab-case
 * strings, Custom becomes `{ custom: { x, y } }`.
 */
export type WatermarkPosition =
  | WatermarkAnchor
  | { custom: { x: number; y: number } };

export function isCustomPosition(
  p: WatermarkPosition
): p is { custom: { x: number; y: number } } {
  return typeof p === "object" && p !== null && "custom" in p;
}

// --- Image Item ---
export interface ImageItem {
  /** Absolute filesystem path — only opened by Rust (export). Not safe
   *  to feed into convertFileSrc; use previewPath / thumbnailPath for
   *  display in the webview. */
  path: string;
  /** Display filename */
  name: string;
  /** File size in bytes */
  size: number;
  /** Image width in pixels */
  width: number;
  /** Image height in pixels */
  height: number;
  /** Processing status */
  status: "pending" | "processing" | "done" | "error";
  /** Error message if status is 'error' */
  error?: string;
  /** Absolute path to a small thumbnail JPG in the app cache.
   *  Safe to render via convertFileSrc. Undefined if generation failed. */
  thumbnailPath?: string;
  /** Absolute path to a medium preview JPG in the app cache.
   *  Safe to render via convertFileSrc. Undefined if generation failed. */
  previewPath?: string;
  /** Brightness grid of the original file, handed back to the engine so
   *  automatic ink makes the same choice as the export. */
  toneMap: Uint8Array;
}

// --- Tile/Repeat Configuration ---
export interface TileConfig {
  enabled: boolean;
  /** Clear space between marks at REFERENCE_EDGE=1000 */
  spacing: number;
}

// --- Visible Watermark Configuration ---
export interface VisibleWatermarkConfig {
  /** Text to render as visible watermark */
  visibleMarkText: string;
  /** Font size in pixels */
  fontSize: number;
  /** "auto" picks light or dark ink for each picture and ignores
   *  `color` and the stroke settings. */
  ink: "fixed" | "auto";
  /** Text color as hex string */
  color: string;
  /** Text opacity 0-100 */
  opacity: number;
  /** Rotation angle in degrees (-180 to 180) */
  rotation: number;
  /** Position on 9-grid, or free Custom anchor from preview drag */
  position: WatermarkPosition;
  /** Margin from edge in pixels (ignored for Custom anchor) */
  margin: number;
  /** Outline stroke width in px at REFERENCE_EDGE=1000 (0 = no stroke). */
  strokeWidth: number;
  /** Stroke color as hex string. Used only when strokeWidth > 0. */
  strokeColor: string;
  /** Stroke opacity 0-100. Independent from main text opacity. */
  strokeOpacity: number;
  /** Tile/repeat mode. When enabled, text is stamped in a grid across the image. */
  tile: TileConfig;
}

// --- Image Watermark (Logo/Signature Overlay) Configuration ---
export interface ImageWatermarkConfig {
  /** Whether image overlay is enabled */
  enabled: boolean;
  /** Overlay opacity 0-100 */
  opacity: number;
  /** Scale as percentage of natural size at REFERENCE_EDGE (1-200) */
  scale: number;
  /** Position on 9-grid, or free Custom anchor */
  position: WatermarkPosition;
  /** Margin from edge (ignored for Custom anchor) */
  margin: number;
}

// --- Invisible Watermark Configuration ---
export type InvisibleWatermarkMode = "embed" | "extract";

export interface InvisibleWatermarkConfig {
  /** Whether invisible watermark is enabled */
  enabled: boolean;
  /** Experimental mode. Milestone A exposes configuration only. */
  mode: InvisibleWatermarkMode;
  /** Text to embed invisibly (independent from visible text) */
  hiddenMarkText: string;
}

// --- Export Configuration ---
export type OutputFormat = "png" | "jpg" | "webp" | "pdf";
export type FilenameRule =
  | "original_lumark"
  | "original_date"
  | "prefix_original"
  | "original_suffix";

export interface ExportConfig {
  /** Output directory path */
  outputDir: string;
  /** Output image format */
  format: OutputFormat;
  /** Quality 1-100 (only for JPG; WebP is lossless-only in v0.1) */
  quality: number;
  /** EXIF preservation — Coming Soon in v0.1, always false */
  preserveExif: boolean;
  /** Filename rule template */
  filenameRule: FilenameRule;
  /** Custom prefix/suffix for filename */
  filenameCustom: string;
}

// --- Watermark Preset ---
export type PresetCategory = "verification" | "protection" | "social" | "custom";

export interface WatermarkPreset {
  /** Unique identifier */
  id: string;
  /** Display name */
  name: string;
  /** Category for organization */
  category: PresetCategory;
  /** Template for visible watermark text (supports tokens) */
  visibleTemplate: string;
  /** Template for hidden watermark text (supports tokens) */
  hiddenTemplate: string;
  /** Whether this is a built-in preset (cannot be deleted) */
  isBuiltIn: boolean;
  /** Style. Presets saved by older versions may lack newer fields. */
  configOverrides?: Partial<VisibleWatermarkConfig>;
}

// --- Token System ---
export type TokenField =
  | "purpose"
  | "platform"
  | "name"
  | "handle"
  | "date";

export interface TokenValues {
  purpose: string;
  platform: string;
  name: string;
  handle: string;
  date: string;
}

// --- Processing ---
export interface ProcessingResult {
  /** Source image path */
  sourcePath: string;
  /** Output image path */
  outputPath: string;
  /** Whether processing succeeded */
  success: boolean;
  /** Error message if failed */
  error?: string;
}

// --- Application Settings ---
export type ThemeMode = "light" | "dark" | "system";
export type LanguageCode = "en" | "ja" | "zh-TW" | "zh-CN";

export interface AppSettings {
  theme: ThemeMode;
  defaultFormat: OutputFormat;
  defaultQuality: number;
  language: LanguageCode;
}

// --- UI State ---
export type SidebarPanel =
  | "workspace"
  | "presets"
  | "output"
  | "settings";
