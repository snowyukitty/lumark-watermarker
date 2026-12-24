/* ============================================================
   Lumark — WASM engine bootstrap.

   Wraps the wasm-pack output so the rest of the app imports a
   single, ergonomic interface and doesn't think about
   instantiation, font init, or the wasm-bindgen `init()` dance.

   Loaded lazily on first use. Subsequent calls reuse the same
   module — no re-init.
   ============================================================ */

import { useEffect, useState } from "react";
import init, {
  init_fonts,
  render_marks,
  compute_bbox,
  undrawable_characters,
  set_latin_bold_font,
  set_watermark_image,
  clear_watermark_image,
} from "../wasm-engine/lumark_engine.js";
import { loadOptionalLatinBoldFont } from "./tauri";
import type { Pixels } from "./pixels";
import type { ImageWatermarkConfig, VisibleWatermarkConfig } from "./types";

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

/** Whether the engine is ready, as React state. Starts loading it. */
export function useEngineReady(): boolean {
  const [ready, setReady] = useState(engineReady);
  useEffect(() => {
    if (ready) return;
    let mounted = true;
    ensureEngineReady().then(
      () => mounted && setReady(true),
      (e) => console.error("[lumark] preview engine failed to load", e)
    );
    return () => {
      mounted = false;
    };
  }, [ready]);
  return ready;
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
  height: number
): void {
  if (!engineReady) return;
  set_watermark_image(rgbaBytes, width, height);
}

/** Clear the cached overlay image. No-op before engine init. */
export function clearWasmWatermarkImage(): void {
  if (!engineReady) return;
  clear_watermark_image();
}

/** Bounding box of the mark in render-buffer pixels. */
export interface WatermarkBbox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Null for repeated marks and for text that is empty or undrawable. */
export function computeWatermarkBbox(
  imageW: number,
  imageH: number,
  config: VisibleWatermarkConfig
): WatermarkBbox | null {
  if (!engineReady) return null;
  const result = compute_bbox(imageW, imageH, JSON.stringify(config));
  return result ? (JSON.parse(result as string) as WatermarkBbox) : null;
}

/** Characters no bundled font can draw. Export refuses such text. */
export function undrawableCharacters(text: string): string {
  return engineReady ? undrawable_characters(text) : "";
}

/**
 * Draw the logo and the text in one pass. Synchronous once
 * `ensureEngineReady()` has resolved. `toneMap` may be empty.
 */
export function renderMarksInWasm(
  pixels: Pixels,
  config: VisibleWatermarkConfig,
  logo: ImageWatermarkConfig | null,
  toneMap: Uint8Array
): Uint8Array {
  return render_marks(
    pixels.data,
    pixels.width,
    pixels.height,
    JSON.stringify(config),
    logo ? JSON.stringify(logo) : "",
    toneMap
  );
}
