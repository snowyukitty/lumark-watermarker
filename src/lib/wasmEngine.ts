/* ============================================================
   Lumark — WASM engine bootstrap.

   Wraps the wasm-pack output so the rest of the app imports a
   single, ergonomic interface and doesn't think about
   instantiation, font init, or the wasm-bindgen `init()` dance.

   Loaded lazily on first use. Subsequent calls reuse the same
   module — no re-init.
   ============================================================ */

import init, {
  init_fonts,
  render_watermark_v2,
  compute_bbox,
  set_latin_bold_font,
  set_watermark_image_with_dimensions,
  clear_watermark_image,
} from "../wasm-engine/lumark_engine.js";
import { loadOptionalLatinBoldFont } from "./tauri";

let readyPromise: Promise<void> | null = null;
let engineReady = false;

/**
 * Resolve when the WASM module is loaded and the embedded font
 * cache is warm. Safe to call from many places — only the first
 * call actually triggers `init()`.
 */
export function ensureEngineReady(): Promise<void> {
  if (readyPromise) return readyPromise;
  readyPromise = (async () => {
    await init();
    try {
      const boldBytes = await loadOptionalLatinBoldFont();
      if (boldBytes && boldBytes.length > 0) {
        set_latin_bold_font(new Uint8Array(boldBytes));
      }
    } catch (e) {
      console.warn(
        "[lumark] optional Inter Bold was not loaded for WASM preview",
        e
      );
    }
    init_fonts();
    engineReady = true;
  })();
  return readyPromise;
}

export function isEngineReady(): boolean {
  return engineReady;
}

/**
 * Store a decoded RGBA overlay image in the WASM engine cache.
 * Called once when the user picks a logo file; reused across
 * renders until replaced or cleared.
 *
 * No-op if the engine hasn't been initialized yet — the image
 * will be loaded when the panel's effect re-runs after init.
 */
export function setWasmWatermarkImage(
  rgbaBytes: Uint8Array,
  width: number,
  height: number,
  originalWidth = width,
  originalHeight = height
): void {
  if (!engineReady) return;
  set_watermark_image_with_dimensions(rgbaBytes, width, height, originalWidth, originalHeight);
}

/** Clear the cached overlay image. No-op before engine init. */
export function clearWasmWatermarkImage(): void {
  if (!engineReady) return;
  clear_watermark_image();
}

/**
 * Render text watermark + optional image overlay in one pass.
 * Synchronous after `ensureEngineReady()` has resolved.
 *
 * `imageWmConfigJson` can be `""` to skip the image overlay
 * (backward compat with text-only usage).
 */
export interface WatermarkBbox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Compute the watermark bounding box in render-buffer coordinates.
 * Returns null for tile mode or empty text.
 */
export function computeWatermarkBbox(
  imageW: number,
  imageH: number,
  visibleConfigJson: string
): WatermarkBbox | null {
  if (!engineReady) return null;
  const result = compute_bbox(imageW, imageH, visibleConfigJson);
  if (result === null || result === undefined) return null;
  try {
    return JSON.parse(result as string) as WatermarkBbox;
  } catch {
    return null;
  }
}

export function renderWatermarkInWasm(
  sourceRgba: Uint8Array,
  width: number,
  height: number,
  visibleConfigJson: string,
  imageWmConfigJson: string = ""
): Uint8Array {
  return render_watermark_v2(
    sourceRgba,
    width,
    height,
    visibleConfigJson,
    imageWmConfigJson
  );
}
