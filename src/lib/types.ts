/* ============================================================
   Lumark — TypeScript Type Definitions
   All core data models for the application
   ============================================================ */

// --- Watermark Position (9-grid) ---
export type WatermarkPosition =
  | "top-left"
  | "top-center"
  | "top-right"
  | "center-left"
  | "center"
  | "center-right"
  | "bottom-left"
  | "bottom-center"
  | "bottom-right";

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
}

// --- Visible Watermark Configuration ---
export interface VisibleWatermarkConfig {
  /** Text to render as visible watermark */
  visibleMarkText: string;
  /** Font size in pixels */
  fontSize: number;
  /** Text color as hex string */
  color: string;
  /** Text opacity 0-100 */
  opacity: number;
  /** Rotation angle in degrees (-180 to 180) — preview-only in v0.1 */
  rotation: number;
  /** Position on 9-grid */
  position: WatermarkPosition;
  /** Margin from edge in pixels */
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
export type OutputFormat = "png" | "jpg" | "webp";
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
export interface WatermarkPreset {
  /** Unique identifier */
  id: string;
  /** Display name */
  name: string;
  /** Category for organization */
  category: "verification" | "protection" | "social" | "custom";
  /** Template for visible watermark text (supports tokens) */
  visibleTemplate: string;
  /** Template for hidden watermark text (supports tokens) */
  hiddenTemplate: string;
  /** Token fields required by this preset */
  requiredTokens: TokenField[];
  /** Whether this is a built-in preset (cannot be deleted) */
  isBuiltIn: boolean;
  /** Optional visible watermark config overrides */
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

export interface HiddenMarkExtractResult {
  /** Whether extraction was successful */
  found: boolean;
  /** Extracted text, only set if found is true */
  text?: string;
  /** Version of the watermark format detected */
  version?: string;
  /** Error or status message */
  message: string;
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

export type InspectorTab =
  | "visible"
  | "invisible"
  | "export";
