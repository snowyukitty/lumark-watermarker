/* ============================================================
   Lumark — Global State (Zustand)
   Stores paths + metadata only. No base64 image data.
   ============================================================ */
import { create } from "zustand";
import type {
  ImageItem,
  VisibleWatermarkConfig,
  InvisibleWatermarkConfig,
  ExportConfig,
  ProcessingResult,
  WatermarkPreset,
  TokenValues,
  AppSettings,
  SidebarPanel,
  InspectorTab,
  ThemeMode,
  LanguageCode,
} from "./types";
import type { BatchProgress } from "./tauri";
import { BUILT_IN_PRESETS } from "./presets";
import { getDefaultTokenValues } from "./tokens";

// --- Default Configs ---
const defaultVisibleConfig: VisibleWatermarkConfig = {
  visibleMarkText: "",
  fontSize: 32,
  color: "#FF4444",
  opacity: 40,
  rotation: -25,
  position: "center",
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
  theme: "system",
  defaultFormat: "png",
  defaultQuality: 90,
  language: detectLanguage(),
};

// --- Store Interface ---
interface LumarkStore {
  // Images
  images: ImageItem[];
  selectedImagePath: string | null;
  addImages: (items: ImageItem[]) => void;
  removeImage: (path: string) => void;
  clearImages: () => void;
  selectImage: (path: string | null) => void;
  updateImageStatus: (
    path: string,
    status: ImageItem["status"],
    error?: string
  ) => void;

  // Visible watermark
  visibleConfig: VisibleWatermarkConfig;
  setVisibleConfig: (config: Partial<VisibleWatermarkConfig>) => void;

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

  // Export run state (Milestone B real export)
  exportRun: ExportRunState;
  startExportRun: (total: number) => void;
  updateExportProgress: (progress: BatchProgress) => void;
  finishExportRun: (results: ProcessingResult[], error?: string) => void;
  clearExportRun: () => void;

  // UI State
  sidebarPanel: SidebarPanel;
  inspectorTab: InspectorTab;
  isDragging: boolean;
  setSidebarPanel: (panel: SidebarPanel) => void;
  setInspectorTab: (tab: InspectorTab) => void;
  setDragging: (dragging: boolean) => void;
}

export interface ExportRunState {
  /** True between `startExportRun` and `finishExportRun`. */
  active: boolean;
  /** Latest progress message from Rust, if any. */
  progress: BatchProgress | null;
  /** Per-image results from the most recent run. */
  results: ProcessingResult[];
  /** Top-level error (e.g. invoke threw). Per-image errors live on results. */
  error: string | null;
}

export const useLumarkStore = create<LumarkStore>((set) => ({
  // --- Images ---
  images: [],
  selectedImagePath: null,

  addImages: (items) =>
    set((state) => {
      // Deduplicate by path
      const existingPaths = new Set(state.images.map((img) => img.path));
      const newItems = items.filter((item) => !existingPaths.has(item.path));
      const merged = [...state.images, ...newItems];
      return {
        images: merged,
        // Auto-select first image if none selected
        selectedImagePath:
          state.selectedImagePath ?? merged[0]?.path ?? null,
      };
    }),

  removeImage: (path) =>
    set((state) => {
      const images = state.images.filter((img) => img.path !== path);
      return {
        images,
        selectedImagePath:
          state.selectedImagePath === path
            ? images[0]?.path ?? null
            : state.selectedImagePath,
      };
    }),

  clearImages: () =>
    set({ images: [], selectedImagePath: null }),

  selectImage: (path) =>
    set({ selectedImagePath: path }),

  updateImageStatus: (path, status, error) =>
    set((state) => ({
      images: state.images.map((img) =>
        img.path === path ? { ...img, status, error } : img
      ),
    })),

  // --- Visible Watermark ---
  visibleConfig: defaultVisibleConfig,
  setVisibleConfig: (config) =>
    set((state) => ({
      visibleConfig: { ...state.visibleConfig, ...config },
    })),

  // --- Invisible Watermark ---
  invisibleConfig: defaultInvisibleConfig,
  setInvisibleConfig: (config) =>
    set((state) => ({
      invisibleConfig: { ...state.invisibleConfig, ...config },
    })),

  // --- Export ---
  exportConfig: defaultExportConfig,
  setExportConfig: (config) =>
    set((state) => ({
      exportConfig: { ...state.exportConfig, ...config },
    })),

  // --- Presets ---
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

  // --- Settings ---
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

  // --- Export run ---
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
      exportRun: { active: false, progress: null, results: [], error: null },
    }),

  // --- UI ---
  sidebarPanel: "workspace",
  inspectorTab: "visible",
  isDragging: false,
  setSidebarPanel: (panel) => set({ sidebarPanel: panel }),
  setInspectorTab: (tab) => set({ inspectorTab: tab }),
  setDragging: (dragging) => set({ isDragging: dragging }),
}));
