/* ============================================================
   Lumark — Global State (Zustand) with persistence
   Stores paths + metadata only. No base64 image data.

   Persistence model:
   - Settings, watermark configs, token values, and recent files are
     persisted to localStorage so the user does not have to repick
     output folder / theme / language / etc on every launch.
   - The currently-loaded image LIST is *not* persisted (paths can
     move, source files can be deleted between sessions). Instead we
     persist a `recentImagePaths` list (last 20) that the empty
     workbench surfaces as quick-reopen entries.
   - Transient state (export run progress, drag flags, UI panel, etc)
     is intentionally not persisted — a fresh launch should start on
     the workbench, not mid-export.
   ============================================================ */
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type {
  ImageItem,
  VisibleWatermarkConfig,
  ImageWatermarkConfig,
  InvisibleWatermarkConfig,
  ExportConfig,
  ProcessingResult,
  WatermarkPreset,
  TokenValues,
  AppSettings,
  SidebarPanel,
  ThemeMode,
  LanguageCode,
  WatermarkPosition,
} from "./types";
import type { BatchProgress } from "./tauri";
import { BUILT_IN_PRESETS } from "./presets";
import { getDefaultTokenValues } from "./tokens";
import { validateProfile } from "./profileValidation";
import type { ExportSnapshot } from "./exportQueue";

/** localStorage key. Bump when the persisted shape changes incompatibly.
 *  Exported so the runtime error boundary can clear the same slot that
 *  Zustand reads from — keeping "Reset preferences and reload" honest
 *  even if this key is renamed. */
export const STORE_KEY = "lumark.store.v1";

/** Max number of recent file paths we keep. */
const MAX_RECENT = 20;

// --- Default Configs ---
export const defaultVisibleConfig: VisibleWatermarkConfig = {
  visibleMarkText: "",
  fontSize: 32,
  color: "#FF4444",
  opacity: 40,
  rotation: -25,
  position: "center",
  margin: 24,
  strokeWidth: 0,
  strokeColor: "#000000",
  strokeOpacity: 100,
  tile: { enabled: false, spacing: 200 },
};

const defaultImageWatermarkConfig: ImageWatermarkConfig = {
  enabled: false,
  opacity: 80,
  scale: 100,
  position: "bottom-right",
  margin: 24,
};

const defaultInvisibleConfig: InvisibleWatermarkConfig = {
  enabled: false,
  mode: "embed",
  hiddenMarkText: "",
};

const defaultExportConfig: ExportConfig = {
  outputDir: "",
  format: "png",
  quality: 90,
  preserveExif: false, // Coming Soon — always false in v0.1
  filenameRule: "original_lumark",
  filenameCustom: "lumark",
};

function detectLanguage(): LanguageCode {
  if (typeof navigator === "undefined") return "en";
  const langs = navigator.languages?.length
    ? navigator.languages
    : [navigator.language ?? "en"];
  for (const raw of langs) {
    const lang = raw.toLowerCase();
    if (lang.startsWith("ja")) return "ja";
    if (lang === "zh-tw" || lang === "zh-hk" || lang === "zh-mo" || lang.startsWith("zh-hant"))
      return "zh-TW";
    if (lang.startsWith("zh")) return "zh-CN";
    if (lang.startsWith("en")) return "en";
  }
  return "en";
}

const defaultSettings: AppSettings = {
  // First-launch default is dark — the calm-ink palette reads
  // better on dark and most desktop creator tools default to it.
  // Existing users keep whatever they previously persisted.
  theme: "dark",
  defaultFormat: "png",
  defaultQuality: 90,
  language: detectLanguage(),
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asString(value: unknown, fallback: string): string {
  return typeof value === "string" ? value : fallback;
}

function asNumber(value: unknown, fallback: number, min = 0, max = 100, integer = true): number {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max && (!integer || Number.isInteger(value)) ? value : fallback;
}

function asColor(value: unknown, fallback: string): string {
  return typeof value === "string" && /^#?(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value) ? value : fallback;
}

function asBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function sanitizePosition(value: unknown, fallback: WatermarkPosition): WatermarkPosition {
  switch (value) {
    case "top-left": case "top-center": case "top-right":
    case "center-left": case "center": case "center-right":
    case "bottom-left": case "bottom-center": case "bottom-right":
      return value;
  }
  if (isRecord(value) && isRecord(value.custom)) {
    const { x, y } = value.custom;
    if (typeof x === "number" && Number.isFinite(x) && Math.abs(x) <= 10 &&
        typeof y === "number" && Number.isFinite(y) && Math.abs(y) <= 10) {
      return { custom: { x, y } };
    }
  }
  return fallback;
}

function sanitizeVisibleConfig(value: unknown): VisibleWatermarkConfig {
  const raw = isRecord(value) ? value : {};
  const merged = {
    ...defaultVisibleConfig,
    ...raw,
  } as VisibleWatermarkConfig;

  const rawTile = isRecord(raw.tile) ? raw.tile : {};
  return {
    ...merged,
    visibleMarkText: asString(raw.visibleMarkText, defaultVisibleConfig.visibleMarkText),
    position: sanitizePosition(raw.position, defaultVisibleConfig.position),
    fontSize: asNumber(raw.fontSize, defaultVisibleConfig.fontSize, 1, 1000),
    color: asColor(raw.color, defaultVisibleConfig.color),
    opacity: asNumber(raw.opacity, defaultVisibleConfig.opacity),
    rotation: asNumber(raw.rotation, defaultVisibleConfig.rotation, -180, 180, false),
    margin: asNumber(raw.margin, defaultVisibleConfig.margin, 0, 1000),
    strokeWidth: asNumber(raw.strokeWidth, defaultVisibleConfig.strokeWidth, 0, 8),
    strokeColor: asColor(raw.strokeColor, defaultVisibleConfig.strokeColor),
    strokeOpacity: asNumber(raw.strokeOpacity, defaultVisibleConfig.strokeOpacity),
    tile: {
      enabled: asBoolean(rawTile.enabled, defaultVisibleConfig.tile.enabled),
      spacing: asNumber(rawTile.spacing, defaultVisibleConfig.tile.spacing, 10, 2000),
    },
  };
}

function sanitizeImageWatermarkConfig(value: unknown): ImageWatermarkConfig {
  const raw = isRecord(value) ? value : {};
  return {
    ...defaultImageWatermarkConfig,
    enabled: asBoolean(raw.enabled, defaultImageWatermarkConfig.enabled),
    position: sanitizePosition(raw.position, defaultImageWatermarkConfig.position),
    opacity: asNumber(raw.opacity, defaultImageWatermarkConfig.opacity),
    scale: asNumber(raw.scale, defaultImageWatermarkConfig.scale, 1, 500),
    margin: asNumber(raw.margin, defaultImageWatermarkConfig.margin, 0, 1000),
  };
}

function sanitizeInvisibleConfig(value: unknown): InvisibleWatermarkConfig {
  const raw = isRecord(value) ? value : {};
  const mode =
    raw.mode === "embed" || raw.mode === "extract"
      ? raw.mode
      : defaultInvisibleConfig.mode;
  return {
    ...defaultInvisibleConfig,
    enabled: asBoolean(raw.enabled, defaultInvisibleConfig.enabled),
    mode,
    hiddenMarkText: asString(raw.hiddenMarkText, defaultInvisibleConfig.hiddenMarkText),
  };
}

function sanitizeExportConfig(value: unknown): ExportConfig {
  const raw = isRecord(value) ? value : {};
  const format =
    raw.format === "png" || raw.format === "jpg" || raw.format === "webp" || raw.format === "pdf"
      ? raw.format
      : defaultExportConfig.format;
  const filenameRule =
    raw.filenameRule === "original_lumark" ||
    raw.filenameRule === "original_date" ||
    raw.filenameRule === "prefix_original" ||
    raw.filenameRule === "original_suffix"
      ? raw.filenameRule
      : defaultExportConfig.filenameRule;
  return {
    ...defaultExportConfig,
    outputDir: asString(raw.outputDir, defaultExportConfig.outputDir),
    format,
    quality: asNumber(raw.quality, defaultExportConfig.quality),
    preserveExif: asBoolean(raw.preserveExif, defaultExportConfig.preserveExif),
    filenameRule,
    filenameCustom: asString(raw.filenameCustom, defaultExportConfig.filenameCustom),
  };
}

function sanitizeSettings(value: unknown): AppSettings {
  const raw = isRecord(value) ? value : {};
  const theme =
    raw.theme === "light" || raw.theme === "dark" || raw.theme === "system"
      ? raw.theme
      : defaultSettings.theme;
  const defaultFormat =
    raw.defaultFormat === "png" ||
    raw.defaultFormat === "jpg" ||
    raw.defaultFormat === "webp" ||
    raw.defaultFormat === "pdf"
      ? raw.defaultFormat
      : defaultSettings.defaultFormat;
  const language =
    raw.language === "en" ||
    raw.language === "ja" ||
    raw.language === "zh-TW" ||
    raw.language === "zh-CN"
      ? raw.language
      : defaultSettings.language;
  return {
    ...defaultSettings,
    theme,
    defaultFormat,
    defaultQuality: asNumber(raw.defaultQuality, defaultSettings.defaultQuality),
    language,
  };
}

function sanitizeTokenValues(value: unknown): TokenValues {
  const raw = isRecord(value) ? value : {};
  const defaults = getDefaultTokenValues();
  return {
    purpose: asString(raw.purpose, defaults.purpose),
    platform: asString(raw.platform, defaults.platform),
    name: asString(raw.name, defaults.name),
    handle: asString(raw.handle, defaults.handle),
    date: asString(raw.date, defaults.date),
  };
}

function sanitizeRecentImagePaths(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string").slice(0, MAX_RECENT)
    : [];
}

function mergePersistedState(
  persistedState: unknown,
  currentState: LumarkStore
): LumarkStore {
  const persisted = isRecord(persistedState) ? persistedState : {};
  return {
    ...currentState,
    settings: sanitizeSettings(persisted.settings),
    exportConfig: sanitizeExportConfig(persisted.exportConfig),
    visibleConfig: sanitizeVisibleConfig(persisted.visibleConfig),
    imageWatermarkConfig: sanitizeImageWatermarkConfig(persisted.imageWatermarkConfig),
    logoPath: asString(persisted.logoPath, ""),
    invisibleConfig: sanitizeInvisibleConfig(persisted.invisibleConfig),
    tokenValues: sanitizeTokenValues(persisted.tokenValues),
    recentImagePaths: sanitizeRecentImagePaths(persisted.recentImagePaths),
    recentColors: Array.isArray(persisted.recentColors)
      ? (persisted.recentColors as unknown[]).filter((c): c is string => typeof c === "string").slice(0, 6)
      : [],
    stripCollapsed: asBoolean(persisted.stripCollapsed, currentState.stripCollapsed),
  };
}

// --- Store Interface ---
interface LumarkStore {
  exportSnapshot: ExportSnapshot | null;
  cancelRequested: boolean;
  applyProfile: (profile: unknown) => void;
  // Images
  images: ImageItem[];
  selectedImagePath: string | null;
  /** Multi-select set (Ctrl+click toggles). When non-empty, export
   *  processes only the selected subset. Empty = export all. */
  selectedPaths: Set<string>;
  addImages: (items: ImageItem[]) => void;
  removeImage: (path: string) => void;
  clearImages: () => void;
  selectImage: (path: string | null) => void;
  toggleMultiSelect: (path: string) => void;
  clearMultiSelect: () => void;
  updateImageStatus: (
    path: string,
    status: ImageItem["status"],
    error?: string
  ) => void;

  // Recent files (persisted list of last opened source paths)
  recentImagePaths: string[];
  addRecentImages: (paths: string[]) => void;
  clearRecentImages: () => void;

  // Visible watermark
  visibleConfig: VisibleWatermarkConfig;
  setVisibleConfig: (config: Partial<VisibleWatermarkConfig>) => void;

  // Image watermark (logo/signature overlay)
  imageWatermarkConfig: ImageWatermarkConfig;
  setImageWatermarkConfig: (config: Partial<ImageWatermarkConfig>) => void;

  // Path to the logo file on disk (persisted so the logo reloads on restart).
  // Transient bytes are managed by the WASM engine and PreviewCanvas.
  logoPath: string;
  setLogoPath: (path: string) => void;

  // Invisible watermark
  invisibleConfig: InvisibleWatermarkConfig;
  setInvisibleConfig: (config: Partial<InvisibleWatermarkConfig>) => void;

  // Export
  exportConfig: ExportConfig;
  setExportConfig: (config: Partial<ExportConfig>) => void;

  // Presets
  presets: WatermarkPreset[];
  tokenValues: TokenValues;
  setTokenValues: (values: Partial<TokenValues>) => void;
  addCustomPreset: (preset: WatermarkPreset) => void;

  // Settings
  settings: AppSettings;
  setSettings: (settings: Partial<AppSettings>) => void;
  setTheme: (theme: ThemeMode) => void;
  setLanguage: (language: LanguageCode) => void;

  // Reset all persisted preferences back to defaults
  resetPreferences: () => void;

  // Export run state (Milestone B real export)
  exportRun: ExportRunState;
  startExportRun: (total: number) => void;
  updateExportProgress: (progress: BatchProgress) => void;
  finishExportRun: (results: ProcessingResult[], error?: string) => void;
  clearExportRun: () => void;

  // Per-image watermark overrides (transient — not persisted).
  // When a user customizes the watermark for a specific image, the
  // partial override is stored here keyed by image path. Export and
  // preview merge: { ...globalConfig, ...override }.
  imageOverrides: Record<string, Partial<VisibleWatermarkConfig>>;
  setImageOverride: (path: string, override: Partial<VisibleWatermarkConfig>) => void;
  clearImageOverride: (path: string) => void;
  clearAllOverrides: () => void;

  // Canvas pipette — when set, next canvas click samples a pixel
  // and writes the hex to this callback, then clears itself.
  canvasPipetteTarget: ((hex: string) => void) | null;
  setCanvasPipetteTarget: (cb: ((hex: string) => void) | null) => void;

  // UI State (transient — not persisted)
  sidebarPanel: SidebarPanel;
  isDragging: boolean;
  setSidebarPanel: (panel: SidebarPanel) => void;
  setDragging: (dragging: boolean) => void;

  // Recent colors (persisted, up to 6)
  recentColors: string[];
  pushRecentColor: (hex: string) => void;

  // Persisted: whether the workspace thumbnail strip is collapsed to a rail.
  stripCollapsed: boolean;
  setStripCollapsed: (collapsed: boolean) => void;

  // Toasts (transient global status nudges)
  toasts: Toast[];
  pushToast: (toast: Omit<Toast, "id" | "createdAt">) => void;
  dismissToast: (id: string) => void;
}

export interface Toast {
  id: string;
  createdAt: number;
  kind: "info" | "success" | "error";
  message: string;
  /** Optional action button, e.g. "Show in folder". */
  action?: { label: string; onClick: () => void };
  /** Milliseconds before auto-dismiss. 0 = sticky. Default 5000
   *  for info/success, 8000 for error. */
  durationMs?: number;
}

export interface ExportRunState {
  active: boolean;
  progress: BatchProgress | null;
  results: ProcessingResult[];
  error: string | null;
}

/** State subset that gets persisted to localStorage. Everything else is
 *  transient (in-memory only) and reset every launch. */
type PersistedSlice = Pick<
  LumarkStore,
  | "settings"
  | "exportConfig"
  | "visibleConfig"
  | "imageWatermarkConfig"
  | "logoPath"
  | "invisibleConfig"
  | "tokenValues"
  | "recentImagePaths"
  | "recentColors"
  | "stripCollapsed"
>;

export const useLumarkStore = create<LumarkStore>()(
  persist(
    (set) => ({
      exportSnapshot: null,
      cancelRequested: false,
      applyProfile: (raw) => {
        const profile = validateProfile(raw);
        set({
          visibleConfig: sanitizeVisibleConfig(profile.visibleConfig),
          imageWatermarkConfig: sanitizeImageWatermarkConfig(profile.imageWatermarkConfig),
          invisibleConfig: sanitizeInvisibleConfig(profile.invisibleConfig),
          tokenValues: sanitizeTokenValues(profile.tokenValues),
          logoPath: profile.logoPath,
          imageOverrides: {},
        });
      },
      // --- Images (transient) ---
      images: [],
      selectedImagePath: null,
      selectedPaths: new Set<string>(),

      addImages: (items) =>
        set((state) => {
          const existingPaths = new Set(state.images.map((img) => img.path));
          const newItems = items.filter((item) => !existingPaths.has(item.path));
          const merged = [...state.images, ...newItems];

          // Bump newly-added paths to the head of the recent list (most
          // recent first), capped at MAX_RECENT.
          const recent = state.recentImagePaths.slice();
          for (const item of newItems) {
            const idx = recent.indexOf(item.path);
            if (idx >= 0) recent.splice(idx, 1);
            recent.unshift(item.path);
          }
          while (recent.length > MAX_RECENT) recent.pop();

          return {
            images: merged,
            selectedImagePath:
              state.selectedImagePath ?? merged[0]?.path ?? null,
            recentImagePaths: recent,
          };
        }),

      removeImage: (path) =>
        set((state) => {
          const images = state.images.filter((img) => img.path !== path);
          const selectedPaths = new Set(state.selectedPaths);
          selectedPaths.delete(path);
          const imageOverrides = { ...state.imageOverrides };
          delete imageOverrides[path];
          return {
            images,
            selectedPaths,
            imageOverrides,
            selectedImagePath:
              state.selectedImagePath === path
                ? images[0]?.path ?? null
                : state.selectedImagePath,
          };
        }),

      clearImages: () => set({
        images: [], selectedImagePath: null, selectedPaths: new Set(), imageOverrides: {},
      }),

      selectImage: (path) => set({ selectedImagePath: path }),

      toggleMultiSelect: (path) =>
        set((state) => {
          const next = new Set(state.selectedPaths);
          if (next.has(path)) {
            next.delete(path);
          } else {
            next.add(path);
          }
          return { selectedPaths: next };
        }),

      clearMultiSelect: () => set({ selectedPaths: new Set<string>() }),

      updateImageStatus: (path, status, error) =>
        set((state) => ({
          images: state.images.map((img) =>
            img.path === path ? { ...img, status, error } : img
          ),
        })),

      // --- Recent files (persisted) ---
      recentImagePaths: [],
      addRecentImages: (paths) =>
        set((state) => {
          const recent = state.recentImagePaths.slice();
          for (const p of paths) {
            const idx = recent.indexOf(p);
            if (idx >= 0) recent.splice(idx, 1);
            recent.unshift(p);
          }
          while (recent.length > MAX_RECENT) recent.pop();
          return { recentImagePaths: recent };
        }),
      clearRecentImages: () => set({ recentImagePaths: [] }),

      // --- Visible Watermark (persisted) ---
      visibleConfig: defaultVisibleConfig,
      setVisibleConfig: (config) =>
        set((state) => ({
          visibleConfig: { ...state.visibleConfig, ...config },
        })),

      // --- Image Watermark (persisted) ---
      imageWatermarkConfig: defaultImageWatermarkConfig,
      setImageWatermarkConfig: (config) =>
        set((state) => ({
          imageWatermarkConfig: { ...state.imageWatermarkConfig, ...config },
        })),

      // --- Logo path (persisted) ---
      logoPath: "",
      setLogoPath: (path) => set({ logoPath: path }),

      // --- Invisible Watermark (persisted) ---
      invisibleConfig: defaultInvisibleConfig,
      setInvisibleConfig: (config) =>
        set((state) => ({
          invisibleConfig: { ...state.invisibleConfig, ...config },
        })),

      // --- Export config (persisted) ---
      exportConfig: defaultExportConfig,
      setExportConfig: (config) =>
        set((state) => ({
          exportConfig: { ...state.exportConfig, ...config },
        })),

      // --- Presets (built-ins are static; custom presets persist via
      //     localStorage separately in src/lib/tauri.ts) ---
      presets: BUILT_IN_PRESETS,
      tokenValues: getDefaultTokenValues(),
      setTokenValues: (values) =>
        set((state) => ({
          tokenValues: { ...state.tokenValues, ...values },
        })),
      addCustomPreset: (preset) =>
        set((state) => ({
          presets: [...state.presets, preset],
        })),

      // --- Settings (persisted) ---
      settings: defaultSettings,
      setSettings: (settings) =>
        set((state) => ({
          settings: { ...state.settings, ...settings },
        })),
      setTheme: (theme) =>
        set((state) => ({
          settings: { ...state.settings, theme },
        })),
      setLanguage: (language) =>
        set((state) => ({
          settings: { ...state.settings, language },
        })),

      resetPreferences: () =>
        set({
          settings: { ...defaultSettings, language: detectLanguage() },
          exportConfig: defaultExportConfig,
          visibleConfig: defaultVisibleConfig,
          imageWatermarkConfig: defaultImageWatermarkConfig,
          logoPath: "",
          invisibleConfig: defaultInvisibleConfig,
          tokenValues: getDefaultTokenValues(),
          recentImagePaths: [],
          recentColors: [],
          stripCollapsed: false,
        }),

      // --- Export run state (transient) ---
      exportRun: {
        active: false,
        progress: null,
        results: [],
        error: null,
      },
      startExportRun: (total) =>
        set({
          exportRun: {
            active: true,
            progress: {
              current: 0,
              total,
              lastPath: "",
              lastOk: true,
            },
            results: [],
            error: null,
          },
        }),
      updateExportProgress: (progress) =>
        set((state) => ({
          exportRun: { ...state.exportRun, progress },
        })),
      finishExportRun: (results, error) =>
        set((state) => ({
          exportRun: {
            active: false,
            progress: state.exportRun.progress,
            results,
            error: error ?? null,
          },
        })),
      clearExportRun: () =>
        set({
          exportSnapshot: null, cancelRequested: false,
          exportRun: { active: false, progress: null, results: [], error: null },
        }),

      // --- Per-image overrides (transient) ---
      imageOverrides: {},
      setImageOverride: (path, override) =>
        set((state) => ({
          imageOverrides: {
            ...state.imageOverrides,
            [path]: { ...(state.imageOverrides[path] ?? {}), ...override },
          },
        })),
      clearImageOverride: (path) =>
        set((state) => {
          const next = { ...state.imageOverrides };
          delete next[path];
          return { imageOverrides: next };
        }),
      clearAllOverrides: () => set({ imageOverrides: {} }),

      // --- Canvas pipette (transient) ---
      canvasPipetteTarget: null,
      setCanvasPipetteTarget: (cb) => set({ canvasPipetteTarget: cb }),

      // --- UI (transient) ---
      sidebarPanel: "workspace",
      isDragging: false,
      setSidebarPanel: (panel) => set({ sidebarPanel: panel }),
      setDragging: (dragging) => set({ isDragging: dragging }),

      // --- Recent colors (persisted) ---
      recentColors: [],
      pushRecentColor: (hex) =>
        set((state) => {
          const norm = hex.toLowerCase();
          const recent = state.recentColors.filter(
            (c) => c.toLowerCase() !== norm
          );
          recent.unshift(hex);
          while (recent.length > 6) recent.pop();
          return { recentColors: recent };
        }),

      // --- Strip collapsed (persisted across sessions) ---
      stripCollapsed: false,
      setStripCollapsed: (collapsed) => set({ stripCollapsed: collapsed }),

      // --- Toasts ---
      toasts: [],
      pushToast: (toast) =>
        set((state) => ({
          toasts: [
            ...state.toasts,
            {
              ...toast,
              id:
                typeof crypto !== "undefined" && "randomUUID" in crypto
                  ? crypto.randomUUID()
                  : `toast-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
              createdAt: Date.now(),
            },
          ],
        })),
      dismissToast: (id) =>
        set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),
    }),
    {
      name: STORE_KEY,
      storage: createJSONStorage(() => localStorage),
      version: 1,
      merge: mergePersistedState,
      partialize: (state): PersistedSlice => ({
        settings: state.settings,
        exportConfig: state.exportConfig,
        visibleConfig: state.visibleConfig,
        imageWatermarkConfig: state.imageWatermarkConfig,
        logoPath: state.logoPath,
        invisibleConfig: state.invisibleConfig,
        tokenValues: state.tokenValues,
        recentImagePaths: state.recentImagePaths,
        recentColors: state.recentColors,
        stripCollapsed: state.stripCollapsed,
      }),
    }
  )
);
